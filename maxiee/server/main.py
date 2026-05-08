# type: ignore

from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from pathlib import Path

from server.database import engine, Base
from server.routers import sessions, sandbox, files, models_router, images, chat, search, tokenizer
from sqlalchemy import inspect, text

# Create tables
Base.metadata.create_all(bind=engine)

# Lightweight schema sync for existing SQLite DBs.
# Adds sessions.title if missing so AI chat names can be persisted.
with engine.begin() as conn:
    inspector = inspect(conn)
    session_cols = {col["name"] for col in inspector.get_columns("sessions")}
    if "title" not in session_cols:
        conn.execute(text("ALTER TABLE sessions ADD COLUMN title VARCHAR"))
    if "artifacts" not in session_cols:
        conn.execute(text("ALTER TABLE sessions ADD COLUMN artifacts TEXT DEFAULT '[]'"))

    try:
        message_cols = {col["name"] for col in inspector.get_columns("messages")}
        if "tokens" not in message_cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN tokens INTEGER DEFAULT 0"))
        if "meta" not in message_cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN meta TEXT"))
    except Exception:
        pass
        
    try:
        stored_files_cols = {col["name"] for col in inspector.get_columns("stored_files")}
        if "data" not in stored_files_cols:
            if engine.dialect.name == "postgresql":
                conn.execute(text("ALTER TABLE stored_files ADD COLUMN data BYTEA"))
            else:
                conn.execute(text("ALTER TABLE stored_files ADD COLUMN data BLOB"))
    except Exception as e:
        print(f"Error adding data column to stored_files: {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield

app = FastAPI(title="Maxxie API v1", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(prefix="/api/v1")

@app.get("/blob/maxxie/{filename}")
async def get_stored_blob(filename: str):
    from fastapi.responses import Response, JSONResponse
    import mimetypes
    from server.database import SessionLocal
    from server.models import StoredFile
    
    db = SessionLocal()
    try:
        file_record = db.query(StoredFile).filter(StoredFile.filename == filename).first()
        if not file_record or not file_record.data:
            return JSONResponse(status_code=404, content={"error": "File not found in storage."})
        file_data = file_record.data
    finally:
        db.close()
        
    mime, _ = mimetypes.guess_type(filename)
    mime = mime or "application/octet-stream"
    
    return Response(content=file_data, media_type=mime)

@api_router.get("/health")
async def health():
    return {"status": "ok", "service": "maxxie-api-v1"}

api_router.include_router(sessions.router)
api_router.include_router(sandbox.router)
api_router.include_router(files.router)
api_router.include_router(models_router.router)
api_router.include_router(images.router)
api_router.include_router(chat.router)
api_router.include_router(search.router)
api_router.include_router(tokenizer.router)

app.include_router(api_router)
