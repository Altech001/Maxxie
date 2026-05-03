"""Agent configuration."""

import os
from dataclasses import dataclass, field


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
            "MAXXIE_MODEL", "meta/llama-3.3-70b-instruct"
        )
    )
    workspace: str = field(
        default_factory=lambda: os.environ.get("MAXXIE_WORKSPACE", os.getcwd())
    )
    max_iterations: int = 15
    temperature: float = 0.1
    max_tokens: int = 4096
    sandbox_dir: str = field(default="")

    def __post_init__(self):
        if not self.sandbox_dir:
            self.sandbox_dir = os.path.join(self.workspace, ".maxxie_sandbox")
