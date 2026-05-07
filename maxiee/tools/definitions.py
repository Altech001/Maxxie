"""Tool definitions for Maxxie CLI agent.

Includes filesystem tools, command execution, search,
and sandbox (isolated venv execution) tools.
"""

TOOL_DEFINITIONS = [
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Read the contents of a file at the given path.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path to the file to read."}
                },
                "required": ["path"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "write_file",
            "description": "Write content to a file. Creates parent directories if needed. Overwrites existing content.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path to the file to write."},
                    "content": {"type": "string", "description": "Content to write."}
                },
                "required": ["path", "content"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "edit_file",
            "description": "Edit a file by replacing a specific string with new content.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path to the file."},
                    "old_text": {"type": "string", "description": "Exact text to find and replace."},
                    "new_text": {"type": "string", "description": "Replacement text."}
                },
                "required": ["path", "old_text", "new_text"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "list_directory",
            "description": "List the contents of a directory.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Directory path. Defaults to workspace."}
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "execute_command",
            "description": "Execute a shell command in the workspace. Use for running scripts, git, etc.",
            "parameters": {
                "type": "object",
                "properties": {
                    "command": {"type": "string", "description": "Shell command to execute."},
                    "cwd": {"type": "string", "description": "Working directory (optional)."}
                },
                "required": ["command"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "search_files",
            "description": "Search for a text pattern in files using grep.",
            "parameters": {
                "type": "object",
                "properties": {
                    "pattern": {"type": "string", "description": "Text pattern to search."},
                    "path": {"type": "string", "description": "Directory to search in."},
                    "include": {"type": "string", "description": "File glob filter, e.g. '*.py'"}
                },
                "required": ["pattern"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "sandbox_exec",
            "description": "Execute a command inside an isolated sandbox environment with its own Python virtualenv. Use this for installing packages, running untrusted code, or testing without affecting the workspace. The sandbox has its own pip, filesystem, and venv.",
            "parameters": {
                "type": "object",
                "properties": {
                    "command": {"type": "string", "description": "Command to run inside the sandbox venv."}
                },
                "required": ["command"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "sandbox_install",
            "description": "Install Python packages into the sandbox virtualenv using pip.",
            "parameters": {
                "type": "object",
                "properties": {
                    "packages": {"type": "string", "description": "Space-separated package names, e.g. 'requests flask pandas'"}
                },
                "required": ["packages"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "sandbox_python",
            "description": "Write and execute a Python script inside the sandbox. Use for testing code, data processing, or generating files without affecting the workspace.",
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {"type": "string", "description": "Python code to execute in the sandbox."}
                },
                "required": ["code"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "web_fetch",
            "description": "Fetch content from a URL and return the text. Use for reading documentation, APIs, or web pages.",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {"type": "string", "description": "The URL to fetch."}
                },
                "required": ["url"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": "Perform a web search using DuckDuckGo to find information, documentation, or design ideas. Returns a list of titles, links, and snippets.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "The search query."},
                    "max_results": {"type": "integer", "description": "Maximum number of results to return. Default 5."}
                },
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "tree",
            "description": "Show the full directory tree structure recursively, like the 'tree' command. Great for understanding project layouts.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Root directory. Defaults to workspace."},
                    "max_depth": {"type": "integer", "description": "Max depth to recurse. Default 3."}
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "vision_analyze",
            "description": "Analyze an image using a Vision model. Useful for visual QA of rendered PPTX slides, checking overlaps, contrast, and layout issues.",
            "parameters": {
                "type": "object",
                "properties": {
                    "image_path": {"type": "string", "description": "Absolute path to the image file (e.g., .jpg or .png)."},
                    "prompt": {"type": "string", "description": "Specific questions or QA instructions for the vision model."}
                },
                "required": ["image_path", "prompt"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "image_convex_reader",
            "description": "Extracts deep metadata, EXIF, dimensions, and exact text (via OCR) from an image. Use this to get a precise, dense text representation of an image when you need exact numbers, text, or details that standard vision models might miss.",
            "parameters": {
                "type": "object",
                "properties": {
                    "image_path": {"type": "string", "description": "Absolute path to the image file."},
                    "extract_text": {"type": "boolean", "description": "Whether to run OCR to extract exact text. Default True."}
                },
                "required": ["image_path"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "upload_to_cloudary",
            "description": "Upload a file/directory or raw content to Cloudinary. Use this to store generated output data in the cloud without saving it to the workspace.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Path to an existing file/directory to upload (optional)."},
                    "content": {"type": "string", "description": "Raw string content to upload directly (optional)."},
                    "filename": {"type": "string", "description": "Filename for the uploaded content when using 'content' (e.g., 'report.txt')."}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "generate_image",
            "description": "Generate an image using Pollinations AI. Provide a highly descriptive prompt and a filename. The tool will directly upload the generated image to the cloud and return the URL.",
            "parameters": {
                "type": "object",
                "properties": {
                    "prompt": {"type": "string", "description": "Detailed description of the image to generate."},
                    "filename": {"type": "string", "description": "Name of the file for the cloud upload (e.g., 'sunset.png')."},
                    "model": {"type": "string", "description": "Optional model to use. 'flux', 'turbo', or 'dreamshaper'. Defaults to 'flux'."}
                },
                "required": ["prompt", "filename"]
            }
        }
    },
]


def _normalize_allowed_tool_names(allowed_tool_names: list[str] | set[str] | None) -> set[str] | None:
    if allowed_tool_names is None:
        return None
    return {name.strip() for name in allowed_tool_names if isinstance(name, str) and name.strip()}


def get_tool_names() -> list[str]:
    """Return all known tool function names."""
    names = []
    for tool in TOOL_DEFINITIONS:
        fn = tool.get("function", {})
        name = fn.get("name")
        if isinstance(name, str) and name:
            names.append(name)
    return names


def build_tool_docs(allowed_tool_names: list[str] | set[str] | None = None) -> str:
    """Build human-readable tool documentation for the system prompt."""
    allowed = _normalize_allowed_tool_names(allowed_tool_names)
    docs = []
    for tool in TOOL_DEFINITIONS:
        fn = tool["function"]
        name = fn["name"]
        if allowed is not None and name not in allowed:
            continue
        desc = fn["description"]
        params = fn["parameters"].get("properties", {})
        required = fn["parameters"].get("required", [])

        param_lines = []
        for pname, pinfo in params.items():
            req = " (required)" if pname in required else " (optional)"
            param_lines.append(f'    - {pname}{req}: {pinfo.get("description", "")}')

        param_str = "\n".join(param_lines) if param_lines else "    (no parameters)"
        docs.append(f"  {name}: {desc}\n  Parameters:\n{param_str}")

    return "\n\n".join(docs)
