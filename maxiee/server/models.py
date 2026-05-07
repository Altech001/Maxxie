from sqlalchemy import Column, String, Integer, DateTime, Text, ForeignKey, LargeBinary
from sqlalchemy.orm import relationship
from datetime import datetime
from server.database import Base

class Session(Base):
    __tablename__ = "sessions"

    id = Column(String, primary_key=True, index=True)
    title = Column(String, nullable=True)
    model = Column(String, nullable=False)
    workspace = Column(String, nullable=False)
    sandbox_dir = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    artifacts = Column(Text, default="[]")

    # Token tracking (aggregate)
    input_tokens = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    total_tokens = Column(Integer, default=0)
    total_calls = Column(Integer, default=0)

    messages = relationship("Message", back_populates="session", cascade="all, delete-orphan", order_by="Message.id")

class UserLimit(Base):
    __tablename__ = "user_limits"

    user_id = Column(String, primary_key=True, index=True)
    token_limit = Column(Integer, default=1000000)
    tokens_used = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String, ForeignKey("sessions.id"), index=True)
    role = Column(String, nullable=False)
    content = Column(String, nullable=False)
    file_urls = Column(Text, nullable=True)  # Comma-separated URLs (legacy)
    
    # New fields for better efficiency and tracking
    tokens = Column(Integer, default=0)
    meta = Column(Text, nullable=True)  # JSON-serialized metadata
    
    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("Session", back_populates="messages")


class Embedding(Base):
    """Stores vector embeddings for semantic search over chat history."""
    __tablename__ = "embeddings"

    id = Column(Integer, primary_key=True, index=True)
    message_id = Column(Integer, ForeignKey("messages.id", ondelete="CASCADE"), index=True, unique=True)
    session_id = Column(String, ForeignKey("sessions.id", ondelete="CASCADE"), index=True)
    role = Column(String, nullable=False)  # user | assistant
    content_preview = Column(String(200), nullable=False)  # first 200 chars for display
    vector = Column(LargeBinary, nullable=False)  # Binary-serialized float array (numpy.tobytes)
    created_at = Column(DateTime, default=datetime.utcnow)

    message = relationship("Message")
    session = relationship("Session")


class StoredFile(Base):
    __tablename__ = "stored_files"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, index=True, nullable=False, unique=True)
    cloudinary_url = Column(String, nullable=False)
    data = Column(LargeBinary, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
