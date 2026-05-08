# pyrefly: ignore-file
# type: ignore

"""
Sessions router — all reads go directly to the database.
No volatile in-memory state is used for any read operation.
"""

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from server.database import get_db
from server.manager import manager
from server.schemas import ModelSwitch
from server import models

from pydantic import BaseModel

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.post("")
async def create_session(db: Session = Depends(get_db)):
    """Create a new session. Persists immediately to DB."""
    sid, agent = manager.get_or_create(db)
    return {
        "session_id": sid,
        "model": agent.config.model,
        "workspace": agent.config.workspace,
        "sandbox_dir": agent.config.sandbox_dir,
    }


@router.get("")
async def list_all_sessions(db: Session = Depends(get_db)):
    """List all sessions directly from the database."""
    return manager.list_sessions(db)


@router.get("/{session_id}")
async def get_session(session_id: str, db: Session = Depends(get_db)):
    """Get full session data including messages and artifacts."""
    db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not db_sess:
        return JSONResponse(status_code=404, content={"error": "Session not found"})

    info = {
        "session_id": db_sess.id,
        "model": db_sess.model,
        "workspace": db_sess.workspace,
        "sandbox_dir": db_sess.sandbox_dir,
        "input_tokens": db_sess.input_tokens or 0,
        "output_tokens": db_sess.output_tokens or 0,
        "total_tokens": db_sess.total_tokens or 0,
        "total_calls": db_sess.total_calls or 0,
        "created_at": db_sess.created_at.isoformat() if db_sess.created_at else None,
        "updated_at": db_sess.updated_at.isoformat() if db_sess.updated_at else None,
    }

    history = manager.get_history_from_db(db, session_id, db_sess=db_sess)
    info["messages"] = history or []
    info["message_count"] = len(info["messages"])

    import json
    try:
        info["artifacts"] = json.loads(db_sess.artifacts) if db_sess.artifacts else []
    except Exception:
        info["artifacts"] = []
        
    return info

class SessionSyncRequest(BaseModel):
    messages: list[dict] | None = None
    artifacts: list[dict] | None = None

@router.put("/{session_id}")
async def update_session(session_id: str, body: SessionSyncRequest, db: Session = Depends(get_db)):
    """Sync artifacts and/or messages to the database."""
    db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not db_sess:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
        
    import json
    if body.artifacts is not None:
        db_sess.artifacts = json.dumps(body.artifacts)
        
    if body.messages is not None:
        # Full message sync
        db.query(models.Message).filter(models.Message.session_id == session_id).delete()
        for msg in body.messages:
            content_val = msg.get("content", "")
            if isinstance(content_val, list):
                import json as _json
                content_val = _json.dumps(content_val)
            db_msg = models.Message(
                session_id=session_id,
                role=msg.get("role", "user"),
                content=content_val,
                file_urls=",".join(msg.get("file_urls", [])) if msg.get("file_urls") else None
            )
            db.add(db_msg)
            
        # Also update agent memory if it's active
        agent = manager._active_agents.get(session_id)
        if agent:
            # Keep system prompt, replace the rest
            new_messages = [{"role": "system", "content": agent._system_prompt}]
            new_messages.extend(body.messages)
            agent.messages = new_messages
            agent._db_last_msg_idx = len(body.messages)

    db.commit()
    return {"status": "synced"}


@router.post("/{session_id}/reset")
async def reset_session(session_id: str, db: Session = Depends(get_db)):
    if manager.reset(db, session_id):
        return {"status": "reset", "session_id": session_id}
    return JSONResponse(status_code=404, content={"error": "Session not found"})


@router.delete("/{session_id}")
async def delete_session(session_id: str, db: Session = Depends(get_db)):
    if manager.delete(db, session_id):
        return {"status": "deleted", "session_id": session_id}
    return JSONResponse(status_code=404, content={"error": "Session not found"})


@router.get("/{session_id}/tokens")
async def get_tokens(session_id: str, db: Session = Depends(get_db)):
    """Get token stats directly from DB — survives server restarts."""
    tokens = manager.get_tokens_from_db(db, session_id)
    if not tokens:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    return tokens


@router.get("/{session_id}/history")
async def get_history(session_id: str, db: Session = Depends(get_db)):
    """Get chat history directly from DB — survives server restarts."""
    history = manager.get_history_from_db(db, session_id)
    if history is None:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    return {"history": history}


@router.post("/{session_id}/model")
async def switch_model(session_id: str, body: ModelSwitch, db: Session = Depends(get_db)):
    """Switch model — updates DB directly."""
    db_sess = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not db_sess:
        return JSONResponse(status_code=404, content={"error": "Session not found"})

    db_sess.model = body.model_id
    db.commit()

    # Also update in-memory agent if it exists
    agent = manager._active_agents.get(session_id)
    if agent:
        agent.config.model = body.model_id

    return {"status": "switched", "model": body.model_id, "session_id": session_id}
