# type: ignore

import base64
import mimetypes
from pathlib import Path
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse, FileResponse
from sqlalchemy.orm import Session
from server.database import get_db
from server.manager import manager
from agents import AgentConfig

router = APIRouter(tags=["files"])

@router.get("/files/preview")
async def preview_file(path: str):
    p = Path(path)
    if not p.is_absolute():
        config = AgentConfig()
        p = Path(config.workspace) / path
    p = p.resolve()
    if not p.exists() or not p.is_file():
        return JSONResponse(status_code=404, content={"error": f"File not found: {path}"})

    mime, _ = mimetypes.guess_type(str(p))
    mime = mime or "application/octet-stream"
    size = p.stat().st_size

    if mime.startswith("image/") or mime.startswith("application/pdf"):
        data = base64.b64encode(p.read_bytes()).decode()
        return {"path": str(p), "mime": mime, "size": size, "encoding": "base64", "content": data}

    try:
        content = p.read_text(encoding="utf-8", errors="replace")
        if len(content) > 50000:
            content = content[:25000] + "\n\n... (truncated) ...\n\n" + content[-25000:]
        return {"path": str(p), "mime": mime, "size": size, "encoding": "utf-8", "content": content}
    except Exception:
        data = base64.b64encode(p.read_bytes()).decode()
        return {"path": str(p), "mime": mime, "size": size, "encoding": "base64", "content": data}

@router.get("/files/download")
async def download_file(path: str):
    p = Path(path).resolve()
    if not p.exists() or not p.is_file():
        return JSONResponse(status_code=404, content={"error": "File not found"})
    return FileResponse(str(p), filename=p.name)

@router.get("/sessions/{session_id}/artifacts")
async def list_artifacts(session_id: str, db: Session = Depends(get_db)):
    agent = manager.get(db, session_id)
    if not agent:
        return JSONResponse(status_code=404, content={"error": "Session not found"})

    artifacts = []
    if agent.sandbox.output_dir.exists():
        for item in sorted(agent.sandbox.output_dir.rglob("*")):
            if item.is_file():
                mime, _ = mimetypes.guess_type(str(item))
                artifacts.append({
                    "name": item.name, "path": str(item), "size": item.stat().st_size,
                    "ext": item.suffix, "mime": mime or "application/octet-stream",
                    "source": "sandbox_output",
                })
    if agent.sandbox.work_dir.exists():
        for item in sorted(agent.sandbox.work_dir.rglob("*")):
            if item.is_file() and item.name != "_maxxie_run.py":
                mime, _ = mimetypes.guess_type(str(item))
                artifacts.append({
                    "name": item.name, "path": str(item), "size": item.stat().st_size,
                    "ext": item.suffix, "mime": mime or "application/octet-stream",
                    "source": "sandbox_workspace",
                })
    # Optional: We could upload them here, but doing it in a batch might be slow.
    # Let's provide an endpoint to upload a specific artifact to cloudinary.
    return {"artifacts": artifacts}

@router.post("/files/upload_cloud")
async def upload_artifact_to_cloud(path: str):
    p = Path(path).resolve()
    if not p.exists() or not p.is_file():
        return JSONResponse(status_code=404, content={"error": "File not found"})
        
    try:
        from server.storage import upload_to_cloudary
        content = p.read_bytes()
        url = upload_to_cloudary(content, p.name)
        return {"url": url}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

from fastapi import UploadFile, File as _File
@router.post("/files/upload")
async def upload_file_generic(file: UploadFile = _File(...)):
    try:
        from server.storage import upload_to_cloudary
        content = await file.read()
        url = upload_to_cloudary(content, file.filename)
        return {"url": url}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})
