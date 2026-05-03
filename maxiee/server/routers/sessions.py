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
    """Get session info directly from DB — no agent loading needed."""
    info = manager.get_session_info_from_db(db, session_id)
    if not info:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    return info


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
