"""Agent configuration."""

import os
from dataclasses import dataclass, field


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        return int(raw)
    except Exception:
        return default


@dataclass
class AgentConfig:
    """Configuration for the Maxxie agent."""

    api_key: str = field(
        default_factory=lambda: os.environ.get(
            "NVIDIA_NIM_API_KEY",
            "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",
        )
    )
    base_url: str = field(
        default_factory=lambda: os.environ.get(
            "NIM_BASE_URL", "https://integrate.api.nvidia.com/v1"
        )
    )
    model: str = field(
        default_factory=lambda: os.environ.get(
            "MAXXIE_MODEL", "meta/llama-3.1-8b-instruct"
        )
    )
    workspace: str = field(
        default_factory=lambda: os.environ.get("MAXXIE_WORKSPACE", os.getcwd())
    )
    max_iterations: int = 15
    temperature: float = 0.1
    max_tokens: int = field(default_factory=lambda: _env_int("MAXXIE_MAX_TOKENS", 2048))
    sandbox_dir: str = field(default="")

    def __post_init__(self):
        if not self.sandbox_dir:
            self.sandbox_dir = os.path.join(self.workspace, ".maxxie_sandbox")
