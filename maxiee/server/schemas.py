from pydantic import BaseModel

class ChatRequest(BaseModel):
    message: str
    session_id: str | None = None

class ModelSwitch(BaseModel):
    model_id: str

class SandboxExecRequest(BaseModel):
    command: str

class SandboxInstallRequest(BaseModel):
    packages: str

class ImageGenRequest(BaseModel):
    prompt: str
    session_id: str | None = None
    image_url: str | None = None
    model: str | None = None
    engine: str | None = "flux"
