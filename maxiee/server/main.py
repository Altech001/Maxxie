# type: ignore

from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from pathlib import Path

from server.database import engine, Base
from server.routers import sessions, sandbox, files, models_router, images, chat, search, tokenizer

# Create tables
Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield

app = FastAPI(title="Maxxie API v1", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

api_router = APIRouter(prefix="/api/v1")
ws_router = APIRouter(prefix="/ws/v1")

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
api_router.include_router(search.router)
api_router.include_router(tokenizer.router)

ws_router.include_router(chat.router)

app.include_router(api_router)
app.include_router(ws_router)

# Legacy WebSocket path — the MAXXIE SDK tries to connect to /ws/chat.
# Accept + close gracefully so it doesn't flood logs with 403s.
from fastapi import WebSocket as _WS, WebSocketDisconnect as _WSD

@app.websocket("/ws/chat")
async def _legacy_ws_chat(ws: _WS):
    await ws.accept()
    try:
        await ws.close(code=1000, reason="Use /ws/v1/chat instead")
    except _WSD:
        pass
