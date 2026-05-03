#!/usr/bin/env python3
# type: ignore


from agents import MaxxieAgent, AgentConfig, Display
from agents.display import C
from loguru import logger
import sys

# Only show warnings+ in CLI mode (suppress DEBUG noise)
logger.remove()
logger.add(sys.stderr, level="WARNING")


def main():
    config = AgentConfig()
    agent = MaxxieAgent(config)

    Display.banner(config.model, config.workspace, config.sandbox_dir)

    while True:
        try:
            user_input = input(f"\n{C.GREEN}{C.BOLD}You ❯{C.RESET} ")
        except (EOFError, KeyboardInterrupt):
            print(f"\n{C.DIM}Goodbye!{C.RESET}")
            break

        stripped = user_input.strip()
        if not stripped:
            continue
        if stripped.lower() in ("quit", "exit"):
            print(f"\n{C.DIM}Goodbye!{C.RESET}")
            break
        if stripped.lower() == "clear":
            agent.reset()
            Display.info("Conversation cleared.")
            continue
        if stripped.lower() == "tokens":
            Display.info(agent.tracker.summary())
            continue
        if stripped.lower() == "sandbox":
            Display.info(agent.sandbox.info)
            continue
        if stripped.lower() == "sync":
            Display.info("Syncing sandbox to Cloudinary...")
            try:
                from tools.executor import _upload_to_cloudary
                res = _upload_to_cloudary({"path": config.sandbox_dir}, config.workspace)
                Display.info(res)
            except Exception as e:
                Display.info(f"Failed to sync: {e}")
            continue
        print(f"\n{C.CYAN}{C.BOLD}Maxxie:{C.RESET} ", end="", flush=True)
        response = agent.run(stripped)
        if response:
            print(response)

        # Show token usage after each turn
        Display.token_usage(agent.tracker.input_tokens, agent.tracker.output_tokens)


if __name__ == "__main__":
    main()
