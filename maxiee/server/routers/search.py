from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from server.database import get_db
from server.manager import manager

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def semantic_search(
    q: str = Query(..., min_length=1, description="Search query"),
    top_k: int = Query(10, ge=1, le=50),
    session_id: str | None = None,
    role: str | None = None,
    db: Session = Depends(get_db),
):
    """
    Semantic search across all chat history using vector embeddings.
    Optionally filter by session_id or role (user/assistant).
    """
    vs = manager.vector_store
    if not vs:
        return {"results": [], "error": "Vector store not available"}

    results = vs.search(db, query=q, top_k=top_k, session_id=session_id, role=role)

    # Enrich results with full message content
    from server import models
    for r in results:
        msg = db.query(models.Message).filter(models.Message.id == r["message_id"]).first()
        if msg:
            r["content"] = msg.content
            r["created_at"] = msg.created_at.isoformat() if msg.created_at else None

    return {"results": results, "query": q, "total": len(results)}
