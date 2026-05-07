# type: ignore

"""Tool executor for Maxxie CLI agent.

Executes tool calls from the LLM and returns results.
"""

import base64
import json
import os
import subprocess
from pathlib import Path

import httpx
from openai import OpenAI


def execute_tool(tool_name: str, arguments: dict, workspace: str) -> str:
    """Execute a tool call and return the result as a string."""
    try:
        if tool_name == "read_file":
            return _read_file(arguments, workspace)
        elif tool_name == "write_file":
            return _write_file(arguments, workspace)
        elif tool_name == "edit_file":
            return _edit_file(arguments, workspace)
        elif tool_name == "list_directory":
            return _list_directory(arguments, workspace)
        elif tool_name == "execute_command":
            return _execute_command(arguments, workspace)
        elif tool_name == "search_files":
            return _search_files(arguments, workspace)
        elif tool_name == "web_search":
            return _web_search(arguments)
        elif tool_name == "web_fetch":
            return _web_fetch(arguments)
        elif tool_name == "tree":
            return _tree(arguments, workspace)
        elif tool_name == "vision_analyze":
            return _vision_analyze(arguments, workspace)
        elif tool_name == "image_convex_reader":
            return _image_convex_reader(arguments, workspace)
        elif tool_name == "upload_to_cloudary":
            return _upload_to_cloudary(arguments, workspace)
        elif tool_name == "generate_image":
            return _generate_image(arguments, workspace)
        else:
            return f"Error: Unknown tool '{tool_name}'"
    except Exception as e:
        return f"Error: {type(e).__name__}: {e}"


def _resolve_path(path_str: str, workspace: str) -> Path:
    """Resolve a path relative to workspace if not absolute."""
    p = Path(path_str)
    if not p.is_absolute():
        p = Path(workspace) / p
    return p.resolve()


def _read_file(args: dict, workspace: str) -> str:
    path = _resolve_path(args["path"], workspace)
    if not path.exists():
        return f"Error: File not found: {path}"
    if not path.is_file():
        return f"Error: Not a file: {path}"
    try:
        content = path.read_text(encoding="utf-8", errors="replace")
        line_count = content.count('\n') + 1
        return f"[{path} ({line_count} lines)]\n{content}"
    except Exception as e:
        return f"Error reading file: {e}"


def _write_file(args: dict, workspace: str) -> str:
    path = _resolve_path(args["path"], workspace)
    content = args["content"]
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        line_count = content.count('\n') + 1
        return f"Successfully wrote {len(content)} bytes ({line_count} lines) to {path}"
    except Exception as e:
        return f"Error writing file: {e}"


def _edit_file(args: dict, workspace: str) -> str:
    path = _resolve_path(args["path"], workspace)
    if not path.exists():
        return f"Error: File not found: {path}"

    old_text = args["old_text"]
    new_text = args["new_text"]

    content = path.read_text(encoding="utf-8")
    count = content.count(old_text)
    if count == 0:
        return f"Error: Could not find the specified text in {path}. Make sure old_text matches exactly."
    if count > 1:
        return f"Warning: Found {count} occurrences. Replacing all of them."

    new_content = content.replace(old_text, new_text, 1)
    path.write_text(new_content, encoding="utf-8")
    return f"Successfully edited {path} ({count} replacement(s) made)"


def _list_directory(args: dict, workspace: str) -> str:
    path_str = args.get("path", workspace)
    path = _resolve_path(path_str, workspace)
    if not path.exists():
        return f"Error: Directory not found: {path}"
    if not path.is_dir():
        return f"Error: Not a directory: {path}"

    entries = []
    try:
        for item in sorted(path.iterdir()):
            if item.name.startswith('.') and item.name not in ('.env', '.gitignore'):
                continue
            if item.is_dir():
                child_count = sum(1 for _ in item.iterdir()) if item.exists() else 0
                entries.append(f"  📁 {item.name}/ ({child_count} items)")
            else:
                size = item.stat().st_size
                if size < 1024:
                    size_str = f"{size} B"
                elif size < 1024 * 1024:
                    size_str = f"{size / 1024:.1f} KB"
                else:
                    size_str = f"{size / (1024*1024):.1f} MB"
                entries.append(f"  📄 {item.name} ({size_str})")
    except PermissionError:
        return f"Error: Permission denied: {path}"

    header = f"Directory: {path}\n"
    if not entries:
        return header + "  (empty)"
    return header + "\n".join(entries)


def _execute_command(args: dict, workspace: str) -> str:
    command = args["command"]
    cwd = args.get("cwd", workspace)
    cwd_path = _resolve_path(cwd, workspace)

    try:
        result = subprocess.run(
            command,
            shell=True,
            cwd=str(cwd_path),
            capture_output=True,
            text=True,
            timeout=120,
            env={**os.environ, "PAGER": "cat"},
        )
        output_parts = []
        if result.stdout:
            output_parts.append(f"STDOUT:\n{result.stdout}")
        if result.stderr:
            output_parts.append(f"STDERR:\n{result.stderr}")
        output_parts.append(f"Exit code: {result.returncode}")

        full_output = "\n".join(output_parts)
        # Truncate very long outputs
        if len(full_output) > 15000:
            full_output = full_output[:7000] + "\n\n... (truncated) ...\n\n" + full_output[-7000:]
        return full_output
    except subprocess.TimeoutExpired:
        return "Error: Command timed out after 120 seconds"
    except Exception as e:
        return f"Error executing command: {e}"


def _search_files(args: dict, workspace: str) -> str:
    pattern = args["pattern"]
    path_str = args.get("path", workspace)
    include = args.get("include", "")
    path = _resolve_path(path_str, workspace)

    cmd = ["grep", "-rnI", "--color=never"]
    if include:
        cmd.extend(["--include", include])
    cmd.extend(["--", pattern, str(path)])

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=30,
        )
        if result.returncode == 1:
            return f"No matches found for '{pattern}'"
        if result.returncode != 0 and result.stderr:
            return f"Error: {result.stderr}"

        output = result.stdout
        lines = output.strip().split('\n')
        if len(lines) > 100:
            output = '\n'.join(lines[:100]) + f"\n\n... ({len(lines) - 100} more matches)"
        return output if output.strip() else f"No matches found for '{pattern}'"
    except subprocess.TimeoutExpired:
        return "Error: Search timed out after 30 seconds"
    except Exception as e:
        return f"Error searching: {e}"


def _web_fetch(args: dict) -> str:
    url = args.get("url", "")
    if not url:
        return "Error: No URL provided"
    try:
        with httpx.Client(timeout=15.0, follow_redirects=True) as client:
            resp = client.get(url, headers={"User-Agent": "Maxxie/1.0"})
            content_type = resp.headers.get("content-type", "")
            text = resp.text
            if len(text) > 15000:
                text = text[:7000] + "\n\n... (truncated) ...\n\n" + text[-7000:]
            return f"[{resp.status_code}] {url} ({content_type})\n\n{text}"
    except httpx.TimeoutException:
        return f"Error: Request to {url} timed out"
    except Exception as e:
        return f"Error fetching {url}: {e}"


def _web_search(args: dict) -> str:
    query = args.get("query", "")
    max_results = args.get("max_results", 5)
    if not query:
        return "Error: No query provided"
    
    try:
        ddgs_client = None
        import_errors = []

        # Support both old and new package names.
        try:
            from duckduckgo_search import DDGS as _DDGS  # type: ignore
            ddgs_client = _DDGS()
        except Exception as e:
            import_errors.append(f"duckduckgo_search: {e}")

        if ddgs_client is None:
            try:
                from ddgs import DDGS as _DDGS  # type: ignore
                ddgs_client = _DDGS()
            except Exception as e:
                import_errors.append(f"ddgs: {e}")

        if ddgs_client is None:
            return (
                "Error: no DuckDuckGo backend installed. "
                "Install one of: 'pip install duckduckgo-search' or 'pip install ddgs'. "
                f"Details: {'; '.join(import_errors)}"
            )

        raw_results = ddgs_client.text(query, max_results=max_results)
        results = list(raw_results) if raw_results is not None else []
        
        if not results:
            return f"No results found for '{query}'"
            
        output = [f"Search results for: '{query}':\n"]
        for i, r in enumerate(results):
            output.append(f"{i+1}. {r.get('title', 'No title')}")
            output.append(f"   URL: {r.get('href', 'No URL')}")
            output.append(f"   Snippet: {r.get('body', 'No snippet')}\n")
            
        return "\n".join(output)
    except Exception as e:
        return f"Error performing search: {e}"


def _tree(args: dict, workspace: str) -> str:
    path_str = args.get("path", workspace)
    max_depth = args.get("max_depth", 3)
    root = _resolve_path(path_str, workspace)
    if not root.is_dir():
        return f"Error: Not a directory: {root}"

    lines = [str(root)]
    _tree_recurse(root, "", max_depth, 0, lines)
    return "\n".join(lines)


def _tree_recurse(path: Path, prefix: str, max_depth: int, depth: int, lines: list):
    if depth >= max_depth:
        return
    try:
        entries = sorted(
            [e for e in path.iterdir() if not e.name.startswith(".")],
            key=lambda e: (not e.is_dir(), e.name.lower()),
        )
    except PermissionError:
        lines.append(f"{prefix}[permission denied]")
        return

    for i, entry in enumerate(entries):
        is_last = i == len(entries) - 1
        connector = "└── " if is_last else "├── "
        if entry.is_dir():
            lines.append(f"{prefix}{connector}{entry.name}/")
            extension = "    " if is_last else "│   "
            _tree_recurse(entry, prefix + extension, max_depth, depth + 1, lines)
        else:
            size = entry.stat().st_size
            if size < 1024:
                s = f"{size}B"
            elif size < 1024 * 1024:
                s = f"{size/1024:.0f}KB"
            else:
                s = f"{size/(1024*1024):.1f}MB"
            lines.append(f"{prefix}{connector}{entry.name} ({s})")


def _vision_analyze(args: dict, workspace: str) -> str:
    image_path_str = args.get("image_path", "")
    prompt = args.get("prompt", "Analyze this image.")
    if not image_path_str:
        return "Error: No image_path provided"
    
    if image_path_str.startswith("http://") or image_path_str.startswith("https://"):
        image_url_obj = {"url": image_path_str}
    else:
        path = _resolve_path(image_path_str, workspace)
        if not path.exists() or not path.is_file():
            return f"Error: Image not found at {path}"
        
        try:
            with open(path, "rb") as image_file:
                base64_image = base64.b64encode(image_file.read()).decode('utf-8')
            
            # Determine mime type roughly
            ext = path.suffix.lower()
            mime_type = "image/jpeg"
            if ext == ".png":
                mime_type = "image/png"
            elif ext in [".webp"]:
                mime_type = "image/webp"
            
            image_url_obj = {"url": f"data:{mime_type};base64,{base64_image}"}
        except Exception as e:
            return f"Error reading local image: {e}"

    try:
        api_key = os.environ.get("NVIDIA_NIM_API_KEY", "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")
        base_url = os.environ.get("NIM_BASE_URL", "https://integrate.api.nvidia.com/v1")
        client = OpenAI(base_url=base_url, api_key=api_key)
        
        response = client.chat.completions.create(
            model="meta/llama-3.2-90b-vision-instruct",
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": image_url_obj
                        }
                    ]
                }
            ],
            max_tokens=1024,
            temperature=0.2,
        )
        return response.choices[0].message.content or "No analysis returned."
    except Exception as e:
        return f"Error analyzing image: {e}"

def _image_convex_reader(args: dict, workspace: str) -> str:
    path_str = args.get("image_path", "")
    extract_text = args.get("extract_text", True)
    path = _resolve_path(path_str, workspace)
    try:
        from tools.image_reader import read_image_convex
        return read_image_convex(str(path), extract_text)
    except Exception as e:
        return f"Error running image convex reader: {e}"


def _upload_to_cloudary(args: dict, workspace: str) -> str:
    path_str = args.get("path", "")
    content_str = args.get("content", "")
    filename = args.get("filename", "")
    
    if not path_str and not content_str:
        return "Error: Must provide either 'path' or 'content'."
        
    try:
        from server.storage import upload_to_cloudary
        
        if content_str:
            if not filename:
                filename = "uploaded_file.txt"
            url = upload_to_cloudary(content_str.encode("utf-8"), filename)
            return f"Successfully uploaded raw content to Cloudinary.\nURL: {url}"
            
        path = _resolve_path(path_str, workspace)
        if not path.exists():
            return f"Error: Path not found at {path}"
            
        if path.is_dir():
            import shutil
            import tempfile
            temp_dir = tempfile.mkdtemp()
            zip_path = os.path.join(temp_dir, path.name)
            shutil.make_archive(zip_path, 'zip', str(path))
            zip_file = f"{zip_path}.zip"
            content = Path(zip_file).read_bytes()
            filename = f"{path.name}.zip"
            url = upload_to_cloudary(content, filename)
            shutil.rmtree(temp_dir, ignore_errors=True)
            return f"Successfully zipped and uploaded directory {path.name} to Cloudinary.\nURL: {url}"
        else:
            content = path.read_bytes()
            url = upload_to_cloudary(content, path.name)
            return f"Successfully uploaded {path.name} to Cloudinary.\nURL: {url}"
    except ImportError:
        return "Error: Could not import upload_to_cloudary from server.storage"
    except Exception as e:
        return f"Error uploading to Cloudinary: {e}"


def _generate_image(args: dict, workspace: str) -> str:
    prompt = args.get("prompt", "")
    filename = args.get("filename", "generated_image.png")
    model = args.get("model", "flux")
    
    if not prompt:
        return "Error: No prompt provided."
    
    try:
        import urllib.parse
        import random
        from server.storage import upload_to_cloudary
        
        seed = random.randint(1, 1000000)
        encoded_prompt = urllib.parse.quote(prompt[:1000])
        pollinations_url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=1024&nologo=true&seed={seed}&model={model}"
        
        with httpx.Client(timeout=60.0, follow_redirects=True) as client:
            resp = client.get(pollinations_url)
            
            if resp.status_code == 200 and len(resp.content) > 1000:
                url = upload_to_cloudary(resp.content, filename)
                return f"Successfully generated image and uploaded directly to Cloudinary.\nURL: {url}"
            else:
                return f"Error: Failed to generate image. Status {resp.status_code}"
    except ImportError:
        return "Error: Could not import upload_to_cloudary from server.storage"
    except Exception as e:
        return f"Error generating image: {e}"
