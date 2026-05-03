"""Skills loader for Maxxie agent.

Reads .md skill files from the skills/ directory and injects
them into the system prompt to enhance the agent's capabilities.
"""

from pathlib import Path
from loguru import logger


def load_skills(skills_dir: str | Path | None = None) -> str:
    """Load all .md skill files and return combined content.

    Args:
        skills_dir: Path to skills directory. Defaults to ./skills/

    Returns:
        Combined skill content as a string, ready for system prompt injection.
    """
    if skills_dir is None:
        skills_dir = Path(__file__).parent.parent / "skills"
    else:
        skills_dir = Path(skills_dir)

    if not skills_dir.is_dir():
        logger.debug("SKILLS: No skills directory found at {}", skills_dir)
        return ""

    skills = []
    for md_file in sorted(skills_dir.glob("*.md")):
        try:
            content = md_file.read_text(encoding="utf-8").strip()
            if content:
                skills.append(content)
                logger.debug("SKILLS: Loaded {}", md_file.name)
        except Exception as e:
            logger.warning("SKILLS: Failed to read {}: {}", md_file.name, e)

    if not skills:
        return ""

    return "\n\n---\n\n".join(skills)


def list_skills(skills_dir: str | Path | None = None) -> list[str]:
    """Return list of available skill file names."""
    if skills_dir is None:
        skills_dir = Path(__file__).parent.parent / "skills"
    else:
        skills_dir = Path(skills_dir)

    if not skills_dir.is_dir():
        return []

    return [f.stem for f in sorted(skills_dir.glob("*.md"))]
