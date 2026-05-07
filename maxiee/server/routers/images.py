# type: ignore

import json
import random
import urllib.parse
import base64
import httpx
import asyncio
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from server.schemas import ImageGenRequest
from agents import AgentConfig
from loguru import logger

router = APIRouter(tags=["images"])

@router.post("/generate/image")
async def generate_image(body: ImageGenRequest, request: Request):
    async def event_generator():
        from server.database import SessionLocal
        from server.manager import manager
        
        db = SessionLocal()
        config = AgentConfig()
        enhanced = body.prompt
        image_url = ""
        sid = body.session_id
        
        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                # Stage 1: Enhancing Prompt
                yield json.dumps({"event": "stage", "data": {"stage": "Enhancing prompt", "progress": 15}}) + "\n"
                
                # Visual context from reference image
                visual_context = ""
                if body.image_url:
                    try:
                        vision_model = "meta/llama-3.2-90b-vision-instruct"
                        vision_response = await client.post(
                            f"{config.base_url}/chat/completions",
                            headers={"Authorization": f"Bearer {config.api_key}"},
                            json={
                                "model": vision_model,
                                "messages": [
                                    {
                                        "role": "user",
                                        "content": [
                                            {"type": "text", "text": "Describe this image in detail for an AI image generator."},
                                            {"type": "image_url", "image_url": {"url": body.image_url}}
                                        ]
                                    }
                                ],
                                "max_tokens": 300,
                            }
                        )
                        if vision_response.status_code == 200:
                            visual_context = vision_response.json()["choices"][0]["message"]["content"].strip()
                            logger.info(f"Visual context acquired: {visual_context[:100]}...")
                    except Exception as vision_err:
                        logger.warning(f"Vision analysis failed: {vision_err}")

                try:
                    prompt_msg = f"User request: {body.prompt}"
                    if visual_context:
                        prompt_msg += f"\nReference image context: {visual_context}\nGenerate a prompt that blends the user request with the reference style/content."

                    llm_response = await client.post(
                        f"{config.base_url}/chat/completions",
                        headers={"Authorization": f"Bearer {config.api_key}"},
                        json={
                            "model": body.model or config.model,
                            "messages": [
                                {"role": "system", "content": "You are an expert image prompt engineer. Generate a highly detailed, vivid image description. Output ONLY the enhanced prompt, nothing else."},
                                {"role": "user", "content": prompt_msg},
                            ],
                            "temperature": 0.7,
                            "max_tokens": 500,
                        }
                    )
                    if llm_response.status_code == 200:
                        enhanced = llm_response.json()["choices"][0]["message"]["content"].strip()
                    else:
                        logger.error(f"Prompt enhancement API returned {llm_response.status_code}: {llm_response.text}")
                except Exception as llm_err:
                    logger.error(f"Prompt enhancement request failed: {type(llm_err).__name__}: {str(llm_err)}")
                
                # Stage 2: Generating Image
                yield json.dumps({"event": "stage", "data": {"stage": "Generating image", "progress": 40, "enhanced": enhanced}}) + "\n"
                
                seed = random.randint(1, 1000000)
                encoded_prompt = urllib.parse.quote(enhanced[:1000])
                
                # Fallback list of models on Pollinations
                preferred_engine = body.engine or "flux"
                models_list = [preferred_engine, "turbo", "dreamshaper"]
                if preferred_engine != "flux":
                    models_list.append("flux")
                
                success = False
                img_content = b""
                
                for model in models_list:
                    try:
                        pollinations_url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=1024&nologo=true&seed={seed}&model={model}"
                        img_resp = await client.get(pollinations_url)
                        
                        if img_resp.status_code == 200 and len(img_resp.content) > 1000:
                            img_content = img_resp.content
                            success = True
                            break
                    except Exception as e:
                        logger.warning(f"Model {model} failed: {e}")
                        continue
                
                if not success:
                    raise Exception("All image generation models failed")

                # Stage 3: Saving to Cloud
                yield json.dumps({"event": "stage", "data": {"stage": "Preparing preview", "progress": 80}}) + "\n"
                
                try:
                    from server.storage import upload_to_cloudary
                    image_url = await asyncio.to_thread(upload_to_cloudary, img_content, f"gen_{seed}.jpg")
                except Exception as cloud_err:
                    logger.warning(f"Cloudinary failed: {cloud_err}")
                    b64 = base64.b64encode(img_content).decode('utf-8')
                    image_url = f"data:image/jpeg;base64,{b64}"
                
                # Step 4: Save to DB session history (always create/attach session)
                try:
                    sid, agent = manager.get_or_create(db, body.session_id)

                    user_content: str | list[dict] = body.prompt
                    user_msg = {"role": "user", "content": user_content, "meta": {"kind": "image_prompt"}}
                    if body.image_url:
                        user_msg["content"] = [
                            {"type": "text", "text": body.prompt},
                            {"type": "image_url", "image_url": {"url": body.image_url}},
                        ]
                        user_msg["file_urls"] = [body.image_url]
                    agent.messages.append(user_msg)

                    assistant_msg = {
                        "role": "assistant",
                        "content": [
                            {"type": "text", "text": f"Generated image for: {body.prompt}"},
                            {"type": "image_url", "image_url": {"url": image_url}},
                        ],
                        "file_urls": [image_url],
                        "meta": {"kind": "image_generation"},
                    }
                    agent.messages.append(assistant_msg)

                    manager.save_messages(db, sid, agent)
                    logger.info(f"Saved generation to session {sid}")
                except Exception as db_err:
                    logger.error(f"Failed to save image generation to DB: {db_err}")

                # Final Stage: Done
                yield json.dumps({
                    "event": "done",
                    "data": {
                        "session_id": sid,
                        "image_url": image_url,
                        "enhanced_prompt": enhanced,
                        "progress": 100
                    }
                }) + "\n"
                
        except Exception as e:
            logger.error(f"Image generation failed: {e}")
            yield json.dumps({"event": "error", "data": {"error": str(e)}}) + "\n"
        finally:
            db.close()

    return StreamingResponse(event_generator(), media_type="application/x-ndjson")

