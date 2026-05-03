from sqlalchemy.orm import Session
from server import models

class TokenTrackingPipeline:
    """Pipeline to track and manage user tokens and limits."""
    
    def __init__(self, db: Session):
        self.db = db

    def get_or_create_user(self, user_id: str, default_limit: int = 1_000_000) -> models.UserLimit:
        user = self.db.query(models.UserLimit).filter(models.UserLimit.user_id == user_id).first()
        if not user:
            user = models.UserLimit(user_id=user_id, token_limit=default_limit, tokens_used=0)
            self.db.add(user)
            self.db.commit()
            self.db.refresh(user)
        return user

    def track_usage(self, user_id: str, tokens_used: int) -> models.UserLimit:
        """Add tokens to the user's used amount."""
        user = self.get_or_create_user(user_id)
        user.tokens_used += tokens_used
        self.db.commit()
        self.db.refresh(user)
        return user

    def set_limit(self, user_id: str, new_limit: int) -> models.UserLimit:
        """Update the token limit for a user."""
        user = self.get_or_create_user(user_id)
        user.token_limit = new_limit
        self.db.commit()
        self.db.refresh(user)
        return user

    def check_limit(self, user_id: str) -> bool:
        """Return True if user has tokens remaining, False if limit exceeded."""
        user = self.get_or_create_user(user_id)
        return user.tokens_used < user.token_limit

    def get_user_status(self, user_id: str) -> dict:
        """Get the current token usage status for a user."""
        user = self.get_or_create_user(user_id)
        return {
            "user_id": user.user_id,
            "token_limit": user.token_limit,
            "tokens_used": user.tokens_used,
            "tokens_remaining": max(0, user.token_limit - user.tokens_used),
            "limit_exceeded": user.tokens_used >= user.token_limit
        }
