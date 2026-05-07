"""Maxxie Agent — core agentic loop with tool calling, token tracking, and sandbox.

This module contains the main agent that orchestrates:
- LLM inference via NVIDIA NIM
- Tool call parsing and execution
- Token usage tracking
- Sandbox-isolated code execution
"""

import json
import re
import time

from openai import OpenAI
from loguru import logger

from tools.executor import execute_tool
from .config import AgentConfig
from .display import Display, C
from .sandbox import Sandbox
from .token_tracker import TokenTracker
from .prompts import build_system_prompt


# ─── Tool call parser ──────────────────────────────────────────────────────

TOOL_CALL_PATTERN = re.compile(
    r"<tool_call>\s*(\{.*?\})\s*</tool_call>",
    re.DOTALL,
)


def parse_tool_calls(text: str) -> tuple[str, list[dict]]:
    """Parse <tool_call> blocks from model output."""
    tool_calls = []
    clean_text = text
    for match in TOOL_CALL_PATTERN.finditer(text):
        try:
            call = json.loads(match.group(1))
            if "name" in call or "function" in call:
                tool_calls.append(call)
            clean_text = clean_text.replace(match.group(0), "")
        except json.JSONDecodeError:
            pass
    return clean_text.strip(), tool_calls


# ─── Agent ──────────────────────────────────────────────────────────────────

class MaxxieAgent:
    """The core Maxxie agentic loop."""

    def __init__(self, config: AgentConfig | None = None):
        self.config = config or AgentConfig()
        self.client = OpenAI(base_url=self.config.base_url, api_key=self.config.api_key)
        self.sandbox = Sandbox(self.config.sandbox_dir)
        self.tracker = TokenTracker()
        self.messages: list[dict] = []
        self._system_prompt = build_system_prompt(
            self.config.workspace, self.config.sandbox_dir
        )
        self.messages.append({"role": "system", "content": self._system_prompt})

    def set_system_prompt(self, prompt: str):
        """Update the active system prompt for the current session."""
        self._system_prompt = prompt
        if self.messages and self.messages[0].get("role") == "system":
            self.messages[0]["content"] = prompt
        else:
            self.messages.insert(0, {"role": "system", "content": prompt})

    def configure_tools(self, allowed_tool_names: list[str] | set[str] | None = None):
        """Rebuild system prompt with the tools allowed for this turn."""
        prompt = build_system_prompt(
            self.config.workspace,
            self.config.sandbox_dir,
            allowed_tool_names=allowed_tool_names,
        )
        self.set_system_prompt(prompt)

    def reset(self):
        """Clear conversation and reset token tracker."""
        self.messages = [{"role": "system", "content": self._system_prompt}]
        self.tracker.reset()

    def _execute_tool(self, name: str, args: dict) -> str:
        """Execute a tool call, routing sandbox tools to the sandbox."""
        if name == "sandbox_exec":
            return self.sandbox.execute(args.get("command", ""))
        elif name == "sandbox_install":
            return self.sandbox.install_packages(args.get("packages", ""))
        elif name == "sandbox_python":
            return self.sandbox.run_python(args.get("code", ""))
        else:
            return execute_tool(name, args, self.config.workspace)

    def run(self, user_input: str) -> str:
        """
        Run one turn of the agentic loop:
          1. Append user message
          2. Call the LLM
          3. Parse tool calls → execute → feed results back
          4. Repeat until no more tool calls or max iterations
          5. Return final text
        """
        self.messages.append({"role": "user", "content": user_input})

        for iteration in range(self.config.max_iterations):
            # Estimate input tokens
            input_tokens = self.tracker.count_messages(self.messages)

            try:
                response = self.client.chat.completions.create(
                    model=self.config.model,
                    messages=self.messages,
                    temperature=self.config.temperature,
                    max_tokens=self.config.max_tokens,
                    stream=True,
                )
                
                content = ""
                for chunk in response:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        content += delta
                        # We can't easily yield from here without making run() a generator
                        # For now, we'll keep run() as is but it's better to refactor the whole loop
                
            except Exception as e:
                error_msg = str(e)
                if "401" in error_msg or "Unauthorized" in error_msg:
                    return f"{C.RED}Authentication failed. Check your NVIDIA_NIM_API_KEY.{C.RESET}"
                if "429" in error_msg or "rate" in error_msg.lower():
                    Display.info("⏳ Rate limited, waiting 5s...")
                    time.sleep(5)
                    continue
                return f"{C.RED}API Error: {error_msg}{C.RESET}"

            output_tokens = self.tracker.count_text(content)
            self.tracker.record_call(input_tokens, output_tokens)

            text, tool_calls = parse_tool_calls(content)

            if not tool_calls:
                self.messages.append({"role": "assistant", "content": content})
                return text

            # Print text before tool calls
            if text:
                print(text)

            self.messages.append({"role": "assistant", "content": content})

            # Execute tools
            results = []
            for call in tool_calls:
                fn_name = call.get("name")
                if not fn_name and "function" in call:
                    fn_name = call["function"].get("name")
                    call = call["function"]
                
                fn_name = fn_name or "unknown_tool"
                fn_args = call.get("arguments", call.get("parameters", {}))

                Display.tool_call(fn_name, fn_args)
                result = self._execute_tool(fn_name, fn_args)
                Display.tool_result(result)
                results.append(f"[Tool: {fn_name}] Result:\n{result}")

            combined = "\n\n".join(results)
            self.messages.append({
                "role": "user",
                "content": f"Tool results:\n\n{combined}\n\nContinue with the task. Use more tools if needed, or give your final answer."
            })

        return f"{C.YELLOW}Reached max iterations ({self.config.max_iterations}).{C.RESET}"
