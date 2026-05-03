import asyncio
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from server.database import get_db
from server.manager import manager
from server.schemas import SandboxExecRequest, SandboxInstallRequest

router = APIRouter(prefix="/sessions", tags=["sandbox"])

@router.get("/{session_id}/sandbox")
async def get_sandbox_info(session_id: str, db: Session = Depends(get_db)):
    agent = manager.get(db, session_id)
    if not agent:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    return {"sandbox_info": agent.sandbox.info}

@router.get("/{session_id}/sandbox/files")
async def list_sandbox_files(session_id: str, db: Session = Depends(get_db)):
    agent = manager.get(db, session_id)
    if not agent:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    agent.sandbox.initialize()
    files = []
    for item in sorted(agent.sandbox.work_dir.rglob("*")):
        if item.is_file():
            rel = str(item.relative_to(agent.sandbox.work_dir))
            files.append({"path": rel, "size": item.stat().st_size, "ext": item.suffix})
    for item in sorted(agent.sandbox.output_dir.rglob("*")):
        if item.is_file():
            rel = "output/" + str(item.relative_to(agent.sandbox.output_dir))
            files.append({"path": rel, "size": item.stat().st_size, "ext": item.suffix})
    return {"files": files}

@router.post("/{session_id}/sandbox/exec")
async def sandbox_exec(session_id: str, body: SandboxExecRequest, db: Session = Depends(get_db)):
    agent = manager.get(db, session_id)
    if not agent:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    result = await asyncio.to_thread(agent.sandbox.execute, body.command)
    return {"result": result}

@router.post("/{session_id}/sandbox/install")
async def sandbox_install(session_id: str, body: SandboxInstallRequest, db: Session = Depends(get_db)):
    agent = manager.get(db, session_id)
    if not agent:
        return JSONResponse(status_code=404, content={"error": "Session not found"})
    result = await asyncio.to_thread(agent.sandbox.install_packages, body.packages)
    return {"result": result}
