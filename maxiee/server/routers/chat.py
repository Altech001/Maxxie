import json
import time
from typing import Iterator

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from agents.agent import parse_tool_calls
from server.database import get_db, SessionLocal
from server.manager import manager

router = APIRouter(prefix="/chat", tags=["chat"])


class ChatStreamRequest(BaseModel):
    content: str = ""
    file_urls: list[str] = []
    session_id: str | None = None
    speed_mode: str = "fast"
    tool_prefs: dict | None = None


@router.post("/stream")
async def stream_chat(body: ChatStreamRequest, db: Session = Depends(get_db)):
    content = (body.content or "").strip()
    file_urls = body.file_urls or []
    if not content and not file_urls:
        return StreamingResponse(iter([_event({"type": "error", "content": "Empty message"})]), media_type="application/x-ndjson")

    sid, agent = manager.get_or_create(db, body.session_id)
    speed_mode = (body.speed_mode or "fast").lower()
    show_internal_steps = speed_mode != "fast"
    tool_prefs = body.tool_prefs or {}

    def generate() -> Iterator[str]:
        yield _event(
            {
                "type": "session",
                "session_id": sid,
                "model": agent.config.model,
                "workspace": agent.config.workspace,
                "sandbox_dir": agent.config.sandbox_dir,
            }
        )
        if show_internal_steps:
            yield _event({"type": "thinking", "content": "Processing..."})
        yield from _run_agent_stream(agent, content, file_urls, sid, show_internal_steps, tool_prefs)
        yield _event(
            {
                "type": "tokens",
                "input": agent.tracker.input_tokens,
                "output": agent.tracker.output_tokens,
                "total": agent.tracker.total_tokens,
                "calls": agent.tracker.total_calls,
            }
        )
        yield _event({"type": "done"})

    return StreamingResponse(generate(), media_type="application/x-ndjson")


def _is_tool_allowed(tool_name: str, tool_prefs: dict) -> bool:
    enable_tools = bool(tool_prefs.get("enableTools", False))
    allowed = tool_prefs.get("allowedTools", {})
    if not enable_tools:
        return False
    if tool_name in allowed:
        return bool(allowed.get(tool_name))
    return False


def _run_agent_stream(agent, user_input: str, file_urls: list[str], session_id: str, show_internal_steps: bool, tool_prefs: dict) -> Iterator[str]:
    db = SessionLocal()
    try:
        if file_urls:
            content_list = []
            if user_input:
                content_list.append({"type": "text", "text": user_input})
            for url in file_urls:
                if any(ext in url.lower() for ext in [".jpg", ".jpeg", ".png", ".gif", ".webp"]):
                    content_list.append({"type": "text", "text": f"[User uploaded image: {url}]"})
                    content_list.append({"type": "image_url", "image_url": {"url": url}})
                else:
                    content_list.append({"type": "text", "text": f"Attached file: {url}"})
            message_obj = {"role": "user", "content": content_list, "file_urls": file_urls}
        else:
            message_obj = {"role": "user", "content": user_input}

        agent.messages.append(message_obj)
        manager.save_messages(db, session_id, agent)

        for _ in range(agent.config.max_iterations):
            input_tokens = agent.tracker.count_messages(agent.messages)
            try:
                response = agent.client.chat.completions.create(
                    model=agent.config.model,
                    messages=agent.messages,
                    temperature=agent.config.temperature,
                    max_tokens=agent.config.max_tokens,
                    stream=True,
                )

                content = ""
                for chunk in response:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        content += delta
                        yield _event({"type": "text_delta", "content": delta})
            except Exception as e:
                error_msg = str(e)
                if "429" in error_msg or "rate" in error_msg.lower():
                    yield _event({"type": "info", "content": "Rate limited, waiting 5s..."})
                    time.sleep(5)
                    continue
                yield _event({"type": "error", "content": f"API Error: {error_msg}"})
                return

            output_tokens = agent.tracker.count_text(content)
            agent.tracker.record_call(input_tokens, output_tokens)
            text, tool_calls = parse_tool_calls(content)
            visible_text = (text or "").strip()

            if not tool_calls:
                agent.messages.append({"role": "assistant", "content": visible_text or content})
                manager.save_messages(db, session_id, agent)
                yield _event({"type": "text", "content": text})
                return

            if visible_text:
                yield _event({"type": "text", "content": text})
            agent.messages.append({"role": "assistant", "content": visible_text or "[Tool call executed]"})
            manager.save_messages(db, session_id, agent)

            results = []
            for call in tool_calls:
                fn_name = call.get("name")
                if not fn_name and "function" in call:
                    fn_name = call["function"].get("name")
                    call = call["function"]
                fn_name = fn_name or "unknown_tool"
                fn_args = call.get("arguments", call.get("parameters", {}))
                if show_internal_steps:
                    yield _event({"type": "tool_call", "name": fn_name, "args": fn_args})
                if not _is_tool_allowed(fn_name, tool_prefs):
                    result = (
                        f"Tool '{fn_name}' is disabled in Settings. "
                        "Enable it under Settings > Tool Access, or attach the file directly."
                    )
                else:
                    result = agent._execute_tool(fn_name, fn_args)
                if show_internal_steps:
                    yield _event({"type": "tool_result", "name": fn_name, "result": result})
                results.append(f"[Tool: {fn_name}] Result:\n{result}")

            agent.messages.append(
                {
                    "role": "user",
                    "content": "Tool results:\n\n"
                    + "\n\n".join(results)
                    + "\n\nContinue with the task. Use more tools if needed, or give your final answer.",
                }
            )
            manager.save_messages(db, session_id, agent)

        yield _event({"type": "text", "content": f"Reached max iterations ({agent.config.max_iterations})."})
    finally:
        db.close()


def _event(payload: dict) -> str:
    return json.dumps(payload) + "\n"
