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
    from server.database import SessionLocal
    from server.models import StoredFile
    from fastapi.responses import JSONResponse, StreamingResponse
    import httpx
    import mimetypes

    db = SessionLocal()
    try:
        file_record = db.query(StoredFile).filter(StoredFile.filename == filename).first()
        if not file_record:
            return JSONResponse(status_code=404, content={"error": "File not found in storage."})
        cloudinary_url = file_record.cloudinary_url
    finally:
        db.close()

    async def fetch_blob():
        async with httpx.AsyncClient() as client:
            async with client.stream("GET", cloudinary_url) as response:
                async for chunk in response.aiter_bytes():
                    yield chunk

    mime, _ = mimetypes.guess_type(filename)
    mime = mime or "application/octet-stream"

    return StreamingResponse(fetch_blob(), media_type=mime)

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
