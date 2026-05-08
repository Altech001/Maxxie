"""
DBSessionManager — fully database-backed session management.

Design principle: The SQLite database is the ONLY source of truth.
In-memory agent instances are short-lived working copies used during
active WebSocket connections. Every mutation is persisted to DB immediately.
On server restart, all state is reconstructed from the database.
"""

import json
import re
import uuid
from datetime import datetime
from sqlalchemy import func
from sqlalchemy.orm import Session
from agents import MaxxieAgent, AgentConfig
from server import models
from loguru import logger


class DBSessionManager:
    """Manages MaxxieAgent instances, backed by SQLite DB for persistence."""

    def __init__(self):
        # Short-lived cache: only holds agents during an active WebSocket connection.
        # This is NOT the source of truth — the DB is.
        self._active_agents: dict[str, MaxxieAgent] = {}
        self._vector_store = None

    @property
    def vector_store(self):
        """Lazy-init the vector store so config is read once."""
        if self._vector_store is None:
            try:
                from server.vectorstore import VectorStore
                config = AgentConfig()
                self._vector_store = VectorStore(api_key=config.api_key, base_url=config.base_url)
            except Exception as e:
                logger.warning(f"VectorStore init failed: {e}")
        return self._vector_store

    # ── Agent Loading ────────────────────────────────────────────────────

    def _load_agent_from_db(self, db: Session, session_id: str) -> MaxxieAgent | None:
        """Reconstruct an agent from the database. Returns None if session doesn't exist."""
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return None

        # Reconstruct agent with the stored config
        config = AgentConfig()
        config.model = db_sess.model
        config.workspace = db_sess.workspace
        config.sandbox_dir = db_sess.sandbox_dir

        agent = MaxxieAgent(config)

        # Restore token stats using the setters
        agent.tracker.input_tokens = db_sess.input_tokens or 0
        agent.tracker.output_tokens = db_sess.output_tokens or 0
        agent.tracker.total_calls = db_sess.total_calls or 0

        # Load message history from DB
        agent.messages = [{"role": "system", "content": agent._system_prompt}]
        for msg in db_sess.messages:
            try:
                content_val = json.loads(msg.content) if msg.content and msg.content.strip().startswith('[') else msg.content
            except Exception:
                content_val = msg.content

            m = {"role": msg.role, "content": content_val}
            if msg.meta:
                try:
                    m["meta"] = json.loads(msg.meta)
                except Exception:
                    m["meta"] = {"raw": msg.meta}
            if msg.file_urls:
                m["file_urls"] = msg.file_urls.split(",")
            agent.messages.append(m)

        # Track how many messages are already in the DB
        agent._db_last_msg_idx = len(db_sess.messages)

        self._active_agents[session_id] = agent
        return agent

    # ── CRUD ─────────────────────────────────────────────────────────────

    def get_or_create(self, db: Session, session_id: str | None = None) -> tuple[str, MaxxieAgent]:
        """Get an existing session or create a new one. Always returns (session_id, agent)."""
        if session_id:
            # Check short-lived cache first
            if session_id in self._active_agents:
                return session_id, self._active_agents[session_id]
            # Try loading from DB
            agent = self._load_agent_from_db(db, session_id)
            if agent:
                return session_id, agent

        # Create a new session
        sid = session_id or str(uuid.uuid4())[:8]
        config = AgentConfig()
        agent = MaxxieAgent(config)

        new_sess = models.Session(
            id=sid,
            model=agent.config.model,
            workspace=agent.config.workspace,
            sandbox_dir=agent.config.sandbox_dir
        )
        db.add(new_sess)
        db.commit()

        agent._db_last_msg_idx = 0
        self._active_agents[sid] = agent
        return sid, agent

    def get(self, db: Session, session_id: str) -> MaxxieAgent | None:
        """Get an agent by session ID. Loads from DB if not in cache."""
        if session_id in self._active_agents:
            return self._active_agents[session_id]
        return self._load_agent_from_db(db, session_id)

    def save_messages(self, db: Session, session_id: str, agent: MaxxieAgent):
        """Save new messages to DB incrementally and update session stats."""
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return

        # Sync aggregate token stats
        db_sess.input_tokens = agent.tracker.input_tokens
        db_sess.output_tokens = agent.tracker.output_tokens
        db_sess.total_tokens = agent.tracker.total_tokens
        db_sess.total_calls = agent.tracker.total_calls
        db_sess.updated_at = datetime.utcnow()

        # Determine which messages are new (not yet saved)
        last_saved = getattr(agent, "_db_last_msg_idx", None)
        if last_saved is None:
            last_saved = db.query(models.Message).filter(
                models.Message.session_id == session_id
            ).count()
            agent._db_last_msg_idx = last_saved

        # agent.messages[0] is system prompt — skip it
        new_messages = agent.messages[1 + last_saved:]

        if not new_messages:
            db.commit()  # Still commit stat changes
            return

        for msg in new_messages:
            file_urls = ",".join(msg["file_urls"]) if "file_urls" in msg and msg["file_urls"] else None
            msg_meta = msg.get("meta") if isinstance(msg, dict) else None
            
            content_val = msg["content"]
            if isinstance(content_val, list):
                content_val = json.dumps(content_val)

            # Internal synthetic prompts should guide the live agent loop,
            # but should not pollute persisted user-visible history/search.
            is_internal_tool_prompt = (
                msg.get("role") == "user"
                and isinstance(content_val, str)
                and content_val.startswith("Tool results:")
            )
            is_internal_tool_assistant = (
                msg.get("role") == "assistant"
                and isinstance(content_val, str)
                and (
                    content_val.strip() == "[Tool call executed]"
                    or "<tool_call>" in content_val.lower()
                )
            )
            is_internal_meta = (
                isinstance(msg_meta, dict)
                and bool(msg_meta.get("internal"))
            )
            if is_internal_tool_prompt or is_internal_tool_assistant or is_internal_meta:
                agent._db_last_msg_idx += 1
                continue
            
            msg_tokens = agent.tracker.count_text(content_val if isinstance(content_val, str) else str(content_val))
            meta_val = None
            if isinstance(msg_meta, (dict, list)):
                try:
                    meta_val = json.dumps(msg_meta)
                except Exception:
                    meta_val = None

            db_msg = models.Message(
                session_id=session_id,
                role=msg["role"],
                content=content_val,
                file_urls=file_urls,
                tokens=msg_tokens,
                meta=meta_val,
            )
            db.add(db_msg)
            agent._db_last_msg_idx += 1

        # Title generation and vector indexing are now handled by background tasks
        # to avoid blocking the main chat response stream.
        db.commit()

    def _extract_user_text(self, content) -> str:
        if isinstance(content, str):
            return content.strip()
        if isinstance(content, list):
            parts = []
            for item in content:
                if isinstance(item, dict) and item.get("type") == "text":
                    txt = str(item.get("text", "")).strip()
                    if txt:
                        parts.append(txt)
            return " ".join(parts).strip()
        return ""

    def _fallback_title(self, text: str) -> str:
        cleaned = " ".join(text.replace("\n", " ").split()).strip(" .,!?:;")
        if not cleaned:
            return "New Chat"
        words = cleaned.split(" ")
        return " ".join(words[:6])[:60] or "New Chat"

    def _generate_chat_title(self, agent: MaxxieAgent, first_message: str) -> str:
        fallback = self._fallback_title(first_message)
        try:
            prompt = (
                "Generate a short, simple chat title from the user's first message.\n"
                "Rules: 2-6 words, plain English, no quotes, no punctuation at end, no emojis.\n"
                f"User message: {first_message}"
            )
            res = agent.client.chat.completions.create(
                model=agent.config.model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                max_tokens=20,
                stream=False,
            )
            raw = (res.choices[0].message.content or "").strip().replace("\n", " ")
            title = raw.strip(" \"'`.,!?;:-")
            if not title:
                return fallback
            title_words = title.split()
            if len(title_words) > 7:
                title = " ".join(title_words[:7])
            return title[:60]
        except Exception as e:
            logger.warning(f"Title generation failed: {e}")
            return fallback

    # ── DB-Direct Read Methods (no agent needed) ─────────────────────────

    def get_history_from_db(
        self,
        db: Session,
        session_id: str,
        db_sess: models.Session | None = None,
    ) -> list[dict] | None:
        """Read message history directly from DB. Returns None if session doesn't exist."""
        if db_sess is None:
            db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return None

        history = []
        for msg in db_sess.messages:
            meta_val = {}
            if msg.meta:
                try:
                    meta_val = json.loads(msg.meta)
                except Exception:
                    meta_val = {"raw": msg.meta}
            if isinstance(meta_val, dict) and meta_val.get("internal"):
                continue

            content_val = msg.content
            if msg.role == "user" and isinstance(content_val, str) and content_val.startswith("Tool results:"):
                continue
            parsed_list = None
            if content_val and isinstance(content_val, str) and content_val.strip().startswith('['):
                try:
                    parsed_list = json.loads(content_val)
                except Exception:
                    pass
            if isinstance(parsed_list, list):
                has_rich_blocks = any(
                    isinstance(item, dict) and item.get("type") != "text"
                    for item in parsed_list
                )
                if has_rich_blocks:
                    content_val = parsed_list
                else:
                    content_val = "\n".join(
                        [
                            item.get("text", "")
                            for item in parsed_list
                            if isinstance(item, dict) and item.get("type") == "text"
                        ]
                    )
            if isinstance(content_val, str):
                # Strip internal tool tags from stored assistant text.
                content_val = re.sub(r"<tool_call>[\s\S]*?<\/tool_call>", "", content_val, flags=re.IGNORECASE).strip()
                if content_val == "[Tool call executed]":
                    continue
            m = {"role": msg.role, "content": content_val, "created_at": msg.created_at.isoformat() if msg.created_at else None}
            if msg.file_urls:
                m["file_urls"] = msg.file_urls.split(",")
            history.append(m)
        return history

    def get_session_info_from_db(self, db: Session, session_id: str) -> dict | None:
        """Read session metadata directly from DB. Returns None if session doesn't exist."""
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return None

        return {
            "session_id": db_sess.id,
            "model": db_sess.model,
            "workspace": db_sess.workspace,
            "sandbox_dir": db_sess.sandbox_dir,
            "message_count": 0,
            "input_tokens": db_sess.input_tokens or 0,
            "output_tokens": db_sess.output_tokens or 0,
            "total_tokens": db_sess.total_tokens or 0,
            "total_calls": db_sess.total_calls or 0,
            "created_at": db_sess.created_at.isoformat() if db_sess.created_at else None,
            "updated_at": db_sess.updated_at.isoformat() if db_sess.updated_at else None,
        }

    def get_tokens_from_db(self, db: Session, session_id: str) -> dict | None:
        """Read token stats directly from DB."""
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return None
        return {
            "input_tokens": db_sess.input_tokens or 0,
            "output_tokens": db_sess.output_tokens or 0,
            "total_tokens": db_sess.total_tokens or 0,
            "total_calls": db_sess.total_calls or 0,
            "summary": f"Tokens: ↑{db_sess.input_tokens or 0:,} ↓{db_sess.output_tokens or 0:,} (total: {db_sess.total_tokens or 0:,}) | API calls: {db_sess.total_calls or 0}",
        }

    def list_sessions(self, db: Session) -> list[dict]:
        """List all sessions directly from DB. No agent loading required."""
        sessions = db.query(models.Session).order_by(models.Session.updated_at.desc()).all()
        if not sessions:
            return []

        session_ids = [s.id for s in sessions]

        count_rows = (
            db.query(models.Message.session_id, func.count(models.Message.id))
            .filter(models.Message.session_id.in_(session_ids))
            .group_by(models.Message.session_id)
            .all()
        )
        msg_counts = {sid: count for sid, count in count_rows}

        first_user_ids = (
            db.query(
                models.Message.session_id.label("session_id"),
                func.min(models.Message.id).label("first_id"),
            )
            .filter(
                models.Message.session_id.in_(session_ids),
                models.Message.role == "user",
            )
            .group_by(models.Message.session_id)
            .subquery()
        )

        first_user_rows = (
            db.query(models.Message.session_id, models.Message.content)
            .join(first_user_ids, models.Message.id == first_user_ids.c.first_id)
            .all()
        )
        first_user_map = {sid: content for sid, content in first_user_rows}

        result = []
        for s in sessions:
            msg_count = int(msg_counts.get(s.id, 0))

            # Get title from first user message
            title = "New Chat"
            first_user_content = first_user_map.get(s.id)
            if first_user_content and not first_user_content.startswith("Tool results:"):
                content_val = first_user_content
                if content_val and content_val.strip().startswith('['):
                    try:
                        lst = json.loads(content_val)
                        content_val = "\n".join(
                            [
                                item.get("text", "")
                                for item in lst
                                if isinstance(item, dict) and item.get("type") == "text"
                            ]
                        )
                    except Exception:
                        pass
                title = content_val[:50] + "..." if len(content_val) > 50 else content_val

            result.append({
                "session_id": s.id,
                "model": s.model,
                "title": s.title or title,
                "message_count": msg_count,
                "tokens": f"{s.total_tokens or 0} tokens ({s.total_calls or 0} calls)",
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
            })
        return result

    # ── Delete / Reset ───────────────────────────────────────────────────

    def delete(self, db: Session, session_id: str) -> bool:
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if db_sess:
            db.delete(db_sess)
            db.commit()
            self._active_agents.pop(session_id, None)
            return True
        return False

    def reset(self, db: Session, session_id: str) -> bool:
        # Reset in DB
        db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
        if not db_sess:
            return False

        db.query(models.Message).filter(models.Message.session_id == session_id).delete()
        db_sess.input_tokens = 0
        db_sess.output_tokens = 0
        db_sess.total_tokens = 0
        db_sess.total_calls = 0
        db.commit()

        # Reset in-memory agent if it exists
        agent = self._active_agents.get(session_id)
        if agent:
            agent.reset()
            agent._db_last_msg_idx = 0

        return True


manager = DBSessionManager()
