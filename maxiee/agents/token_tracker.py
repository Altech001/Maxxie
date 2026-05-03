"""Token tracking for Maxxie agent sessions.

Uses tiktoken for accurate token estimation,
integrating with the existing core/maxxie/tokens.py infrastructure.
"""

import tiktoken
from loguru import logger

ENCODER = tiktoken.get_encoding("cl100k_base")


class TokenTracker:
    """Tracks token usage across an agent session."""

    def __init__(self):
        self._input_tokens = 0
        self._output_tokens = 0
        self._total_calls = 0

    def count_text(self, text: str) -> int:
        """Count tokens in a text string."""
        if not text:
            return 0
        return len(ENCODER.encode(text))

    def count_messages(self, messages: list[dict]) -> int:
        """Estimate tokens for a list of OpenAI-format messages."""
        total = 0
        for msg in messages:
            content = msg.get("content", "")
            if isinstance(content, str):
                total += self.count_text(content)
            total += 4  # per-message overhead
        return total

    def record_call(self, input_tokens: int, output_tokens: int):
        """Record a single API call's usage."""
        self._input_tokens += input_tokens
        self._output_tokens += output_tokens
        self._total_calls += 1
        logger.debug(
            "TOKEN_TRACK: call={} in={} out={} total_in={} total_out={}",
            self._total_calls, input_tokens, output_tokens,
            self._input_tokens, self._output_tokens,
        )

    @property
    def input_tokens(self) -> int:
        return self._input_tokens

    @input_tokens.setter
    def input_tokens(self, value: int):
        self._input_tokens = value

    @property
    def output_tokens(self) -> int:
        return self._output_tokens

    @output_tokens.setter
    def output_tokens(self, value: int):
        self._output_tokens = value

    @property
    def total_tokens(self) -> int:
        return self._input_tokens + self._output_tokens

    @property
    def total_calls(self) -> int:
        return self._total_calls

    @total_calls.setter
    def total_calls(self, value: int):
        self._total_calls = value

    def summary(self) -> str:
        return (
            f"Tokens: ↑{self._input_tokens:,} ↓{self._output_tokens:,} "
            f"(total: {self.total_tokens:,}) | API calls: {self._total_calls}"
        )

    def reset(self):
        self._input_tokens = 0
        self._output_tokens = 0
        self._total_calls = 0
