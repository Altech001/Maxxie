"""Sandbox environment for Maxxie agent.

Provides an isolated VPS-like environment with its own virtualenv,
temp directory, and resource limits for safe code execution.
"""

import os
import subprocess
import shutil
import venv
from pathlib import Path

from loguru import logger


class Sandbox:
    """Isolated execution sandbox with its own venv and filesystem."""

    def __init__(self, sandbox_dir: str):
        self.root = Path(sandbox_dir)
        self.venv_dir = self.root / "venv"
        self.work_dir = self.root / "workspace"
        self.output_dir = self.root / "output"
        self._initialized = False

    def initialize(self):
        """Create sandbox directories and virtualenv."""
        if self._initialized:
            return

        self.root.mkdir(parents=True, exist_ok=True)
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        if not self.venv_dir.exists():
            logger.info("SANDBOX: Creating virtualenv at {}", self.venv_dir)
            venv.create(str(self.venv_dir), with_pip=True, clear=False)
            # Upgrade pip silently
            self._run_in_venv("pip install --upgrade pip -q", timeout=60)

        self._initialized = True
        logger.info("SANDBOX: Initialized at {}", self.root)

    def _get_venv_env(self) -> dict:
        """Build environment variables for the sandbox venv."""
        env = os.environ.copy()
        venv_bin = self.venv_dir / "bin"
        env["VIRTUAL_ENV"] = str(self.venv_dir)
        env["PATH"] = f"{venv_bin}:{env.get('PATH', '')}"
        env.pop("PYTHONHOME", None)
        env["PAGER"] = "cat"
        return env

    def _run_in_venv(self, command: str, timeout: int = 120) -> str:
        """Execute a command inside the sandbox venv."""
        try:
            result = subprocess.run(
                command,
                shell=True,
                cwd=str(self.work_dir),
                capture_output=True,
                text=True,
                timeout=timeout,
                env=self._get_venv_env(),
            )
            output_parts = []
            if result.stdout:
                output_parts.append(result.stdout)
            if result.stderr:
                output_parts.append(f"STDERR:\n{result.stderr}")
            output_parts.append(f"Exit code: {result.returncode}")
            output = "\n".join(output_parts)

            if len(output) > 15000:
                output = output[:7000] + "\n\n... (truncated) ...\n\n" + output[-7000:]
            return output
        except subprocess.TimeoutExpired:
            return f"Error: Command timed out after {timeout} seconds"
        except Exception as e:
            return f"Error: {e}"

    def execute(self, command: str) -> str:
        """Execute a command in the sandbox environment."""
        self.initialize()
        logger.info("SANDBOX_EXEC: {}", command[:100])
        return self._run_in_venv(command)

    def install_packages(self, packages: str) -> str:
        """Install Python packages into the sandbox venv."""
        self.initialize()
        logger.info("SANDBOX_INSTALL: {}", packages)
        return self._run_in_venv(f"pip install {packages}", timeout=120)

    def run_python(self, code: str) -> str:
        """Write and execute a Python script in the sandbox."""
        self.initialize()
        script_path = self.work_dir / "_maxxie_run.py"
        script_path.write_text(code, encoding="utf-8")
        result = self._run_in_venv(f"python {script_path}")
        script_path.unlink(missing_ok=True)
        return result + f"\n[Sandbox files are saved in {self.work_dir}]"

    def write_file(self, relative_path: str, content: str) -> str:
        """Write a file into the sandbox workspace."""
        self.initialize()
        target = self.work_dir / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        return f"Written to sandbox: {target}"

    def read_file(self, relative_path: str) -> str:
        """Read a file from the sandbox workspace."""
        target = self.work_dir / relative_path
        if not target.exists():
            return f"Error: File not found in sandbox: {relative_path}"
        return target.read_text(encoding="utf-8", errors="replace")

    def list_files(self) -> str:
        """List files in the sandbox workspace."""
        self.initialize()
        entries = []
        for item in sorted(self.work_dir.rglob("*")):
            if item.is_file():
                rel = item.relative_to(self.work_dir)
                size = item.stat().st_size
                entries.append(f"  {rel} ({size} B)")
        if not entries:
            return "Sandbox workspace is empty."
        return f"Sandbox files ({self.work_dir}):\n" + "\n".join(entries)

    def cleanup(self):
        """Remove the entire sandbox."""
        if self.root.exists():
            shutil.rmtree(self.root, ignore_errors=True)
            logger.info("SANDBOX: Cleaned up {}", self.root)
        self._initialized = False

    @property
    def info(self) -> str:
        pip_list = ""
        if self._initialized:
            pip_list = self._run_in_venv("pip list --format=columns 2>/dev/null | head -20")
        return (
            f"Sandbox root: {self.root}\n"
            f"Workspace:    {self.work_dir}\n"
            f"Venv:         {self.venv_dir}\n"
            f"Initialized:  {self._initialized}\n"
            f"Packages:\n{pip_list}"
        )
