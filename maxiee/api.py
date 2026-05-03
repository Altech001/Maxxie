#!/usr/bin/env python3
# type: ignore



import sys
from loguru import logger

logger.remove()
logger.add(sys.stderr, level="WARNING")

from server.main import app

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True, log_level="info")
