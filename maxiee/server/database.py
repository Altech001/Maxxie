import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# The database file will be stored in the parent directory (maxiee folder)
SQLALCHEMY_DATABASE_URL = f"postgresql://neondb_owner:npg_QiSXVl69kdmu@ep-autumn-night-a87nhh2d-pooler.eastus2.azure.neon.tech/maxxie?sslmode=require&channel_binding=require"

# Create engine
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    pool_pre_ping=True,  # Auto-detect broken connections
    pool_size=10,        # Keep 10 connections in pool
    max_overflow=20      # Allow up to 20 extra connections if needed
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
