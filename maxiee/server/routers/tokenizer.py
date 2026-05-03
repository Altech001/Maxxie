# type: ignore

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from server.database import get_db
from pipeline.token_pipeline import TokenTrackingPipeline

router = APIRouter(prefix="/tokens", tags=["tokens"])

class TokenUsageRequest(BaseModel):
    user_id: str
    tokens: int

class TokenLimitRequest(BaseModel):
    user_id: str
    limit: int

@router.get("/{user_id}/status")
def get_token_status(user_id: str, db: Session = Depends(get_db)):
    """Get the current token usage status and limit for a user."""
    pipeline = TokenTrackingPipeline(db)
    return pipeline.get_user_status(user_id)

@router.post("/track")
def track_tokens(req: TokenUsageRequest, db: Session = Depends(get_db)):
    """Track token usage for a user."""
    pipeline = TokenTrackingPipeline(db)
    user = pipeline.track_usage(req.user_id, req.tokens)
    return pipeline.get_user_status(user.user_id)

@router.get("/{user_id}/check")
def check_token_limit(user_id: str, db: Session = Depends(get_db)):
    """Check if the user has exceeded their token limit."""
    pipeline = TokenTrackingPipeline(db)
    has_tokens = pipeline.check_limit(user_id)
    return {"user_id": user_id, "has_tokens_remaining": has_tokens}

@router.post("/limit")
def set_token_limit(req: TokenLimitRequest, db: Session = Depends(get_db)):
    """Set the maximum token limit for a user."""
    pipeline = TokenTrackingPipeline(db)
    user = pipeline.set_limit(req.user_id, req.limit)
    return pipeline.get_user_status(user.user_id)
