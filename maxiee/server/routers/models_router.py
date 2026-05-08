from fastapi import APIRouter
from server.schemas import ModelSwitch

router = APIRouter(tags=["models"])

AVAILABLE_MODELS = [
    {"id": "meta/llama-3.1-8b-instruct", "name": "Llama 3.1 8B (Fast)", "provider": "meta", "category": "chat"},
    {"id": "meta/llama-4-maverick-17b-128e-instruct", "name": "Llama 4 Maverick", "provider": "meta", "category": "chat"},
    {"id": "meta/llama-3.3-70b-instruct", "name": "Llama 3.3 70B", "provider": "meta", "category": "chat"},
    {"id": "meta/llama-3.1-70b-instruct", "name": "Llama 3.1 70B", "provider": "meta", "category": "chat"},
    {"id": "meta/llama-3.1-405b-instruct", "name": "Llama 3.1 405B", "provider": "meta", "category": "chat"},
    {"id": "deepseek-ai/deepseek-v3.2", "name": "DeepSeek V3.2", "provider": "deepseek", "category": "chat"},
    {"id": "deepseek-ai/deepseek-v3.1-terminus", "name": "DeepSeek V3.1 Terminus", "provider": "deepseek", "category": "chat"},
    {"id": "google/gemma-4-31b-it", "name": "Gemma 4 31B", "provider": "google", "category": "chat"},
    {"id": "google/gemma-3-27b-it", "name": "Gemma 3 27B", "provider": "google", "category": "chat"},
    {"id": "mistralai/mistral-large-3-675b-instruct-2512", "name": "Mistral Large 3 675B", "provider": "mistral", "category": "chat"},
    {"id": "mistralai/mistral-medium-3-instruct", "name": "Mistral Medium 3", "provider": "mistral", "category": "chat"},
    {"id": "mistralai/mistral-small-4-119b-2603", "name": "Mistral Small 4 119B", "provider": "mistral", "category": "chat"},
    {"id": "nvidia/llama-3.1-nemotron-ultra-253b-v1", "name": "Nemotron Ultra 253B", "provider": "nvidia", "category": "chat"},
    {"id": "nvidia/llama-3.3-nemotron-super-49b-v1.5", "name": "Nemotron Super 49B", "provider": "nvidia", "category": "chat"},
    {"id": "qwen/qwen3-coder-480b-a35b-instruct", "name": "Qwen3 Coder 480B", "provider": "qwen", "category": "code"},
    {"id": "qwen/qwen3.5-397b-a17b", "name": "Qwen 3.5 397B", "provider": "qwen", "category": "chat"},
    {"id": "moonshotai/kimi-k2.5", "name": "Kimi K2.5", "provider": "moonshot", "category": "chat"},
    {"id": "openai/gpt-oss-120b", "name": "GPT-OSS 120B", "provider": "openai", "category": "chat"},
    {"id": "meta/llama-3.2-90b-vision-instruct", "name": "Llama 3.2 90B Vision", "provider": "meta", "category": "vision"},
    {"id": "meta/llama-3.2-11b-vision-instruct", "name": "Llama 3.2 11B Vision", "provider": "meta", "category": "vision"},
    {"id": "microsoft/phi-4-multimodal-instruct", "name": "Phi-4 Multimodal", "provider": "microsoft", "category": "vision"},
]

@router.get("/models")
async def list_models():
    return {"models": AVAILABLE_MODELS}
