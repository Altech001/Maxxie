# pyrefly: ignore-file
# type: ignore

import json
import re
import time

import asyncio
from fastapi import APIRouter, Depends, BackgroundTasks
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from loguru import logger

from openai import AsyncOpenAI
from agents.agent import parse_tool_calls
from agents.config import AgentConfig
from server.database import get_db, SessionLocal
from server.manager import manager
from tools.definitions import get_tool_names

router = APIRouter(prefix="/chat", tags=["chat"])

# ── Shared async client (created once, reused for every request) ─────────
_async_client: AsyncOpenAI | None = None

def _get_async_client() -> AsyncOpenAI:
    global _async_client
    if _async_client is None:
        cfg = AgentConfig()
        _async_client = AsyncOpenAI(api_key=cfg.api_key, base_url=cfg.base_url)
    return _async_client


# ── Schemas ──────────────────────────────────────────────────────────────
class ChatStreamRequest(BaseModel):
    content: str = ""
    file_urls: list[str] = []
    session_id: str | None = None
    speed_mode: str = "fast"
    tool_prefs: dict | None = None


# ── Background post-processing ──────────────────────────────────────────
async def _background_post_processing(session_id: str, user_input: str):
    """Handle title generation and vector indexing in the background."""
    db = SessionLocal()
    try:
        from server import models
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return

        agent = manager.get(db, session_id)
        if not agent:
            return

        # 1. Generate title if needed
        if not db_sess.title or db_sess.title == "New Chat":
            try:
                title = manager._generate_chat_title(agent, user_input)
                db_sess.title = title
                db.commit()
                logger.info(f"Generated title for {session_id}: {title}")
            except Exception as e:
                logger.warning(f"Background title generation failed: {e}")

        # 2. Index for semantic search
        try:
            vs = manager.vector_store
            if vs:
                vs.index_session(db, session_id)
                logger.info(f"Indexed session {session_id}")
        except Exception as e:
            logger.warning(f"Background vector indexing failed: {e}")
    finally:
        db.close()


# ── Main stream endpoint ────────────────────────────────────────────────
@router.post(
    "/stream",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": "NDJSON stream of chat events",
            "content": {"application/x-ndjson": {"schema": {"type": "string"}}},
        }
    },
)
async def stream_chat(body: ChatStreamRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    content = (body.content or "").strip()
    file_urls = body.file_urls or []
    if not content and not file_urls:
        return StreamingResponse(iter([_event({"type": "error", "content": "Empty message"})]), media_type="application/x-ndjson")

    sid, agent = manager.get_or_create(db, body.session_id)
    speed_mode = (body.speed_mode or "fast").lower()
    show_internal_steps = speed_mode != "fast"
    tool_prefs = body.tool_prefs or {}
    allowed_tools = _resolve_allowed_tools(tool_prefs)
    agent.configure_tools(allowed_tools)

    async def generate():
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
            yield _event({"type": "thinking", "content": "Thinking through the best approach..."})

        async for event in _run_agent_stream_async(
            agent=agent,
            user_input=content,
            file_urls=file_urls,
            speed_mode=speed_mode,
            show_internal_steps=show_internal_steps,
            allowed_tools=allowed_tools,
        ):
            yield event

        try:
            manager.save_messages(db, sid, agent)
        except Exception as e:
            logger.warning(f"Message persistence failed for {sid}: {e}")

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

        # Add background tasks after the stream starts.
        background_tasks.add_task(_background_post_processing, sid, content)

    return StreamingResponse(generate(), media_type="application/x-ndjson")


# ── Helpers ──────────────────────────────────────────────────────────────
def _is_tool_allowed(tool_name: str, allowed_tools: set[str]) -> bool:
    return tool_name in allowed_tools


DEFAULT_SIMPLE_TOOLS = {
    "read_file",
    "list_directory",
    "search_files",
    "execute_command",
    "write_file",
    "edit_file",
}
TOOL_RESULT_PREVIEW_LIMIT = 800
RETRIEVAL_TOOLS = {"web_search", "web_fetch"}
URL_PATTERN = re.compile(r"(https?://[^\s<>'\"\\)]+)")


def _resolve_allowed_tools(tool_prefs: dict) -> set[str]:
    known_tools = set(get_tool_names())
    if not bool(tool_prefs.get("enableTools", False)):
        return set()

    allowed_map = tool_prefs.get("allowedTools") or {}
    selected = {
        name
        for name, enabled in allowed_map.items()
        if bool(enabled) and isinstance(name, str) and name in known_tools
    }
    if selected:
        return selected

    return {name for name in DEFAULT_SIMPLE_TOOLS if name in known_tools}


def _preview_tool_result(result: str, limit: int = TOOL_RESULT_PREVIEW_LIMIT) -> str:
    clean = (result or "").strip()
    if len(clean) <= limit:
        return clean
    return clean[:limit] + "\n... (truncated)"


def _is_retrieval_tool(tool_name: str) -> bool:
    return tool_name in RETRIEVAL_TOOLS


def _extract_sources_from_web_search(result: str) -> list[dict]:
    block_pattern = re.compile(
        r"\d+\.\s*(.+?)\n\s*URL:\s*(https?://[^\s]+)\n\s*Snippet:\s*([\s\S]*?)(?=\n\d+\.\s|\s*$)",
        re.IGNORECASE,
    )
    sources: list[dict] = []

    for match in block_pattern.finditer(result or ""):
        title = (match.group(1) or "").strip() or "Search result"
        url = (match.group(2) or "").strip()
        snippet = (match.group(3) or "").strip()
        if not url.startswith("http"):
            continue
        sources.append(
            {
                "title": title,
                "url": url,
                "snippet": snippet,
                "via": "web_search",
            }
        )

    if sources:
        return sources[:8]

    fallback: list[dict] = []
    seen = set()
    for url in URL_PATTERN.findall(result or ""):
        clean = url.strip().rstrip(".,;:!?")
        if clean in seen or not clean.startswith("http"):
            continue
        seen.add(clean)
        fallback.append(
            {
                "title": clean,
                "url": clean,
                "snippet": "",
                "via": "web_search",
            }
        )
        if len(fallback) >= 8:
            break
    return fallback


def _extract_sources_from_web_fetch(result: str) -> list[dict]:
    first_line = (result or "").split("\n", 1)[0]
    header_match = re.search(r"\[\d+\]\s+(https?://[^\s]+)\s+\(([^)]+)\)", first_line)
    if header_match:
        return [
            {
                "title": header_match.group(1),
                "url": header_match.group(1),
                "snippet": f"Fetched content ({header_match.group(2)})",
                "via": "web_fetch",
            }
        ]

    url_match = URL_PATTERN.search(result or "")
    if not url_match:
        return []
    url = url_match.group(1).rstrip(".,;:!?")
    return [
        {
            "title": url,
            "url": url,
            "snippet": "",
            "via": "web_fetch",
        }
    ]


def _extract_sources_from_tool_result(tool_name: str, result: str) -> list[dict]:
    if tool_name == "web_search":
        return _extract_sources_from_web_search(result)
    if tool_name == "web_fetch":
        return _extract_sources_from_web_fetch(result)
    return []


# ── Core streaming loop (fully async, no threads) ───────────────────────
FLUSH_INTERVAL = 0.05  # seconds — batch deltas into ~50 ms chunks
FAST_CONTEXT_MESSAGES = 18
REASONING_CONTEXT_MESSAGES = 32
FAST_MAX_OUTPUT_TOKENS = 768
REASONING_MAX_OUTPUT_TOKENS = 2048


def _build_context_window(messages: list[dict], speed_mode: str) -> list[dict]:
    if not messages:
        return []

    max_context = FAST_CONTEXT_MESSAGES if speed_mode == "fast" else REASONING_CONTEXT_MESSAGES
    if max_context <= 0:
        return messages

    has_system = messages[0].get("role") == "system"
    if has_system:
        tail = messages[1:]
        if len(tail) <= max_context:
            return messages
        return [messages[0], *tail[-max_context:]]

    if len(messages) <= max_context:
        return messages
    return messages[-max_context:]


def _resolve_max_output_tokens(config_max_tokens: int, speed_mode: str) -> int:
    cap = FAST_MAX_OUTPUT_TOKENS if speed_mode == "fast" else REASONING_MAX_OUTPUT_TOKENS
    return max(128, min(config_max_tokens, cap))

def _extract_text_from_url(url: str) -> tuple[str, list[str]]:
    if "/blob/maxxie/" in url and url.lower().endswith(".pdf"):
        filename = url.split("/")[-1]
        try:
            from server.database import SessionLocal
            from server.models import StoredFile
            import pypdf
            import io
            import base64
            db = SessionLocal()
            try:
                file_record = db.query(StoredFile).filter(StoredFile.filename == filename).first()
                if not file_record or not file_record.data:
                    return "", []
                pdf_data = file_record.data
            finally:
                db.close()
            
            reader = pypdf.PdfReader(io.BytesIO(pdf_data))
            text = ""
            images = []
            for page in reader.pages:
                extracted = page.extract_text()
                if extracted:
                    text += extracted + "\n"
                for img in page.images:
                    if len(images) < 8:
                        ext = img.name.split(".")[-1].lower() if "." in img.name else "png"
                        if ext == "jpg": ext = "jpeg"
                        b64 = base64.b64encode(img.data).decode("utf-8")
                        images.append(f"data:image/{ext};base64,{b64}")
            return text, images
        except Exception as e:
            logger.warning(f"Error extracting PDF {url}: {e}")
    return "", []

async def _run_agent_stream_async(
    agent,
    user_input: str,
    file_urls: list[str],
    speed_mode: str,
    show_internal_steps: bool,
    allowed_tools: set[str],
):
    client = _get_async_client()
    # ── Build user message ───────────────────────────────────────
    if file_urls:
        content_list = []
        if user_input:
            content_list.append({"type": "text", "text": user_input})
        for url in file_urls:
            if any(ext in url.lower() for ext in [".jpg", ".jpeg", ".png", ".gif", ".webp"]):
                content_list.append({"type": "text", "text": f"[User uploaded image: {url}]"})
                content_list.append({"type": "image_url", "image_url": {"url": url}})
            elif url.lower().endswith(".pdf"):
                extracted_text, extracted_images = _extract_text_from_url(url)
                if extracted_text:
                    content_list.append({"type": "text", "text": f"Attached PDF ({url}) contents:\n{extracted_text}"})
                for b64_img in extracted_images:
                    content_list.append({"type": "text", "text": f"[PDF extracted image from {url}]"})
                    content_list.append({"type": "image_url", "image_url": {"url": b64_img}})
                if not extracted_text and not extracted_images:
                    content_list.append({"type": "text", "text": f"Attached file: {url} (failed to extract text)"})
            else:
                content_list.append({"type": "text", "text": f"Attached file: {url}"})
        message_obj = {"role": "user", "content": content_list, "file_urls": file_urls}
    else:
        message_obj = {"role": "user", "content": user_input}

    agent.messages.append(message_obj)

    # ── Agentic loop ─────────────────────────────────────────────
    for _ in range(agent.config.max_iterations):
        model_messages = _build_context_window(agent.messages, speed_mode)
        input_tokens = agent.tracker.count_messages(model_messages)
        try:
            # Native async streaming — no threads, no blocking
            response = await client.chat.completions.create(
                model=agent.config.model,
                messages=model_messages,
                temperature=agent.config.temperature,
                max_tokens=_resolve_max_output_tokens(agent.config.max_tokens, speed_mode),
                stream=True,
            )

            full_content = ""
            buffer = ""
            last_flush = time.monotonic()

            async for chunk in response:
                # Guard against empty choices (final SSE chunk)
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta is None or delta.content is None:
                    continue

                text_piece = delta.content
                full_content += text_piece
                buffer += text_piece

                # Flush buffer every FLUSH_INTERVAL or on newlines
                now = time.monotonic()
                if buffer and (now - last_flush >= FLUSH_INTERVAL or "\n" in buffer):
                    yield _event({"type": "text_delta", "content": buffer})
                    buffer = ""
                    last_flush = now

            # Flush any remaining buffer
            if buffer:
                yield _event({"type": "text_delta", "content": buffer})

        except Exception as e:
            error_msg = str(e)
            if "429" in error_msg or "rate" in error_msg.lower():
                yield _event({"type": "info", "content": "Rate limited, waiting 5s..."})
                await asyncio.sleep(5)
                continue
            err = f"API Error: {error_msg}"
            agent.messages.append({"role": "assistant", "content": err, "meta": {"kind": "error"}})
            yield _event({"type": "error", "content": err})
            return

        output_tokens = agent.tracker.count_text(full_content)
        agent.tracker.record_call(input_tokens, output_tokens)
        text, tool_calls = parse_tool_calls(full_content)
        visible_text = (text or "").strip()

        # ── No tool calls → final answer ─────────────────────────
        if not tool_calls:
            agent.messages.append(
                {
                    "role": "assistant",
                    "content": visible_text or full_content,
                    "meta": {"kind": "final"},
                }
            )
            return

        # ── Tool calls detected → execute ────────────────────────
        if visible_text:
            yield _event({"type": "text", "content": visible_text})

        if not allowed_tools:
            fallback = visible_text or "Tools are disabled for this chat. Please enable tools in Settings to run actions."
            agent.messages.append(
                {
                    "role": "assistant",
                    "content": fallback,
                    "meta": {"kind": "final_no_tools"},
                }
            )
            return

        agent.messages.append(
            {
                "role": "assistant",
                "content": visible_text or "[Tool call executed]",
                "meta": {"internal": True, "kind": "tool_step"},
            }
        )

        results = []
        for call in tool_calls:
            fn_name = call.get("name")
            if not fn_name and "function" in call:
                fn_name = call["function"].get("name")
                call = call["function"]
            fn_name = fn_name or "unknown_tool"
            fn_args = call.get("arguments", call.get("parameters", {}))
            if isinstance(fn_args, str):
                try:
                    fn_args = json.loads(fn_args)
                except Exception:
                    fn_args = {"raw": fn_args}
            if not isinstance(fn_args, dict):
                fn_args = {}

            if show_internal_steps and _is_retrieval_tool(fn_name):
                yield _event(
                    {
                        "type": "thinking",
                        "content": "I should retrieve reliable sources before finalizing the answer.",
                    }
                )
                if fn_name == "web_search":
                    query = str(fn_args.get("query", "")).strip()
                    retrieval_text = f"Searching the web for: {query}" if query else "Searching the web for relevant sources..."
                else:
                    url = str(fn_args.get("url", "")).strip()
                    retrieval_text = f"Reading source: {url}" if url else "Reading a source document..."
                yield _event({"type": "retrieval", "content": retrieval_text})

            tool_call_payload = {"type": "tool_call", "name": fn_name}
            if show_internal_steps:
                tool_call_payload["args"] = fn_args
            yield _event(tool_call_payload)

            if not _is_tool_allowed(fn_name, allowed_tools):
                result = (
                    f"Tool '{fn_name}' is disabled in Settings. "
                    "Enable it under Settings > Tool Access, or choose an enabled tool."
                )
            else:
                # Tool execution is blocking — run in thread
                result = await asyncio.to_thread(agent._execute_tool, fn_name, fn_args)

            tool_result_payload = {"type": "tool_result", "name": fn_name}
            tool_result_payload["result"] = result if show_internal_steps else _preview_tool_result(result)
            sources = _extract_sources_from_tool_result(fn_name, result)
            if sources:
                tool_result_payload["sources"] = sources
            yield _event(tool_result_payload)
            if show_internal_steps and _is_retrieval_tool(fn_name):
                if sources:
                    yield _event(
                        {
                            "type": "retrieval",
                            "content": f"Collected {len(sources)} source{'s' if len(sources) != 1 else ''}.",
                        }
                    )
                yield _event({"type": "thinking", "content": "Now I will synthesize the retrieved information."})

            results.append(f"[Tool: {fn_name}] Result:\n{result}")

        agent.messages.append(
            {
                "role": "user",
                "content": "Tool results:\n\n"
                + "\n\n".join(results)
                + "\n\nContinue with the task. Use more tools if needed, or give your final answer.",
                "meta": {"internal": True, "kind": "tool_results"},
            }
        )

    max_msg = f"Reached max iterations ({agent.config.max_iterations})."
    agent.messages.append({"role": "assistant", "content": max_msg, "meta": {"kind": "max_iterations"}})
    yield _event({"type": "text", "content": max_msg})


# ── NDJSON event helper ──────────────────────────────────────────────────
def _event(payload: dict) -> str:
    return json.dumps(payload) + "\n"


# ── Custom proxy endpoint ───────────────────────────────────────────────
class CustomChatMessage(BaseModel):
    role: str
    content: str | list[dict]

class CustomChatRequest(BaseModel):
    messages: list[CustomChatMessage]
    model: str = "llama-3.3-70b-versatile"
    temperature: float = 0.5
    max_tokens: int = 1024
    session_id: str | None = None

@router.post(
    "/custom",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": "NDJSON stream of chat events",
            "content": {"application/x-ndjson": {"schema": {"type": "string"}}},
        }
    },
)
async def custom_chat_endpoint(body: CustomChatRequest):
    """
    Proxy endpoint for frontend, supporting multi-provider LLM routing,
    message parsing, and tool-calling proxy as defined in Forebuilder architecture.
    """
    client = _get_async_client()

    # Message parsing: convert CustomChatMessage to OpenAI format
    messages = [{"role": m.role, "content": m.content} for m in body.messages]

    async def stream_generator():
        try:
            response = await client.chat.completions.create(
                model=body.model,
                messages=messages,
                temperature=body.temperature,
                max_tokens=body.max_tokens,
                stream=True,
            )

            buffer = ""
            last_flush = time.monotonic()

            async for chunk in response:
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta is None or delta.content is None:
                    continue
                buffer += delta.content
                now = time.monotonic()
                if buffer and (now - last_flush >= FLUSH_INTERVAL or "\n" in buffer):
                    yield _event({"type": "text_delta", "content": buffer})
                    buffer = ""
                    last_flush = now

            if buffer:
                yield _event({"type": "text_delta", "content": buffer})
            yield _event({"type": "done"})
        except Exception as e:
            yield _event({"type": "error", "content": str(e)})

    return StreamingResponse(stream_generator(), media_type="application/x-ndjson")
