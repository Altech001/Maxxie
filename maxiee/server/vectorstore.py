# type: ignore
"""
Vector store for semantic search over chat history.

Uses NVIDIA NIM embeddings + numpy cosine similarity + SQLite storage.
Embeddings are stored as JSON-serialized float arrays in the Embedding table.
"""

import json
import numpy as np
from openai import OpenAI
from loguru import logger
from sqlalchemy.orm import Session as DBSession
from server import models

# NVIDIA NIM embedding model — small & fast
EMBED_MODEL = "nvidia/nv-embedqa-e5-v5"
EMBED_DIM = 1024  # nv-embedqa-e5-v5 produces 1024-d vectors


class VectorStore:
    """Lightweight vector store backed by SQLite + numpy."""

    def __init__(self, api_key: str, base_url: str):
        self._client = OpenAI(base_url=base_url, api_key=api_key)

    # ── Embedding ────────────────────────────────────────────────────────

    def _embed_texts(self, texts: list[str], input_type: str = "passage") -> list[list[float]]:
        """Get embeddings from NVIDIA NIM for a batch of texts."""
        # Truncate very long texts to avoid token limits
        truncated = [t[:2000] for t in texts]
        try:
            resp = self._client.embeddings.create(
                model=EMBED_MODEL,
                input=truncated,
                encoding_format="float",
                extra_body={"input_type": input_type},
            )
            return [d.embedding for d in resp.data]
        except Exception as e:
            logger.warning(f"Embedding failed, using zero vectors: {e}")
            return [[0.0] * EMBED_DIM for _ in texts]

    def embed_single(self, text: str, input_type: str = "passage") -> list[float]:
        return self._embed_texts([text], input_type=input_type)[0]

    # ── Store ────────────────────────────────────────────────────────────

    def index_message(self, db: DBSession, message_id: int, content: str, session_id: str, role: str):
        """Embed a single message and store the vector."""
        existing = db.query(models.Embedding).filter(models.Embedding.message_id == message_id).first()
        if existing:
            return  # already indexed

        vec = np.array(self.embed_single(content), dtype=np.float32)
        emb = models.Embedding(
            message_id=message_id,
            session_id=session_id,
            role=role,
            content_preview=content[:200],
            vector=vec.tobytes(),
        )
        db.add(emb)
        db.commit()

    def index_session(self, db: DBSession, session_id: str):
        """
        Index all un-indexed messages for a session.
        Call this after save_messages to keep the vector store in sync.
        """
        db_msgs = (
            db.query(models.Message)
            .filter(models.Message.session_id == session_id)
            .all()
        )
        if not db_msgs:
            return

        # Find which ones already have embeddings
        indexed_ids = set(
            row[0]
            for row in db.query(models.Embedding.message_id)
            .filter(models.Embedding.session_id == session_id)
            .all()
        )

        to_index = [
            m
            for m in db_msgs
            if m.id not in indexed_ids
            and m.role in ("user", "assistant")
            and self._is_indexable_message(m)
        ]
        if not to_index:
            return

        texts = [m.content[:2000] for m in to_index]
        vectors = self._embed_texts(texts)

        for msg, vec in zip(to_index, vectors):
            v_arr = np.array(vec, dtype=np.float32)
            emb = models.Embedding(
                message_id=msg.id,
                session_id=session_id,
                role=msg.role,
                content_preview=msg.content[:200],
                vector=v_arr.tobytes(),
            )
            db.add(emb)

        db.commit()
        logger.info(f"Indexed {len(to_index)} messages for session {session_id}")

    def _is_indexable_message(self, msg) -> bool:
        content = (msg.content or "").strip()
        if not content:
            return False
        if content.startswith("Tool results:"):
            return False
        if content == "[Tool call executed]":
            return False
        if "<tool_call>" in content.lower():
            return False

        if msg.meta:
            try:
                meta_val = json.loads(msg.meta)
                if isinstance(meta_val, dict) and meta_val.get("internal"):
                    return False
            except Exception:
                pass

        return True

    # ── Search ───────────────────────────────────────────────────────────

    def search(
        self,
        db: DBSession,
        query: str,
        top_k: int = 10,
        session_id: str | None = None,
        role: str | None = None,
    ) -> list[dict]:
        """
        Semantic search across all stored messages.
        Returns a list of dicts: {message_id, session_id, role, content_preview, score}
        """
        query_vec = np.array(self.embed_single(query, input_type="query"), dtype=np.float32)

        # Build filter
        q = db.query(models.Embedding)
        if session_id:
            q = q.filter(models.Embedding.session_id == session_id)
        if role:
            q = q.filter(models.Embedding.role == role)

        rows = q.all()
        if not rows:
            return []

        # Compute cosine similarities using numpy vectorization if possible
        # For now, loop but use binary decoding
        results = []
        for row in rows:
            stored_vec = np.frombuffer(row.vector, dtype=np.float32)
            
            # Cosine similarity: (A . B) / (||A|| * ||B||)
            dot = np.dot(query_vec, stored_vec)
            norm = np.linalg.norm(query_vec) * np.linalg.norm(stored_vec)
            score = float(dot / norm) if norm > 0 else 0.0
            
            results.append({
                "message_id": row.message_id,
                "session_id": row.session_id,
                "role": row.role,
                "content_preview": row.content_preview,
                "score": round(score, 4),
            })

        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:top_k]
