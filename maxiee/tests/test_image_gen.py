import asyncio
import json
import sys
import os
from unittest.mock import MagicMock

# Add current directory to path so we can import server
sys.path.append(os.getcwd())

from server.routers.images import generate_image
from server.schemas import ImageGenRequest

async def test():
    print("Testing image generation function...")
    body = ImageGenRequest(prompt="A beautiful sunset over a cyberpunk city", engine="flux")
    request = MagicMock()
    
    try:
        response = await generate_image(body, request)
        print("Response received. Iterating events...")
        async for event in response.body_iterator:
            data = json.loads(event['data'])
            print(f"[{event['event'].upper()}] {data}")
    except Exception as e:
        print(f"Test failed with error: {e}")

if __name__ == "__main__":
    asyncio.run(test())
