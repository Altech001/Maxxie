import asyncio
import time
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from sqlalchemy.orm import Session
from server.database import get_db, SessionLocal
from server.manager import manager
from server import models
from agents.agent import parse_tool_calls

router = APIRouter()

@router.websocket("/chat")
async def websocket_chat(websocket: WebSocket, session_id: str = None, db: Session = Depends(get_db)):
    await websocket.accept()
    current_session_id = None

    try:
        # If session_id is provided via query param (?session_id=xxx), try to load it
        sid, agent = manager.get_or_create(db, session_id)
        current_session_id = sid
        
        await websocket.send_json({
            "type": "session", "session_id": sid, "model": agent.config.model,
            "workspace": agent.config.workspace, "sandbox_dir": agent.config.sandbox_dir,
        })

        # If it's an existing session, send history
        if len(agent.messages) > 1:
            history = [{"role": msg["role"], "content": msg["content"], "file_urls": msg.get("file_urls")} for msg in agent.messages[1:]]
            await websocket.send_json({"type": "history", "messages": history})
            await websocket.send_json({"type": "info", "content": f"Resumed session {sid}"})

        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type", "message")

            if msg_type == "command":
                cmd = data.get("command", "")
                if cmd == "clear":
                    manager.reset(db, current_session_id)
                    await websocket.send_json({"type": "info", "content": "Conversation cleared."})
                elif cmd == "tokens":
                    a = manager.get(db, current_session_id)
                    if a: await websocket.send_json({"type": "info", "content": a.tracker.summary()})
                elif cmd == "sandbox":
                    a = manager.get(db, current_session_id)
                    if a: await websocket.send_json({"type": "info", "content": a.sandbox.info})
                elif cmd == "new_session":
                    sid, agent = manager.get_or_create(db)
                    current_session_id = sid
                    await websocket.send_json({"type": "session", "session_id": sid, "model": agent.config.model, "workspace": agent.config.workspace, "sandbox_dir": agent.config.sandbox_dir})
                elif cmd == "load_session":
                    req_sid = data.get("session_id")
                    if req_sid:
                        sid, agent = manager.get_or_create(db, req_sid)
                        current_session_id = sid
                        await websocket.send_json({"type": "session", "session_id": sid, "model": agent.config.model, "workspace": agent.config.workspace, "sandbox_dir": agent.config.sandbox_dir})
                        # send history
                        history = [{"role": msg["role"], "content": msg["content"]} for msg in agent.messages[1:]]
                        await websocket.send_json({"type": "history", "messages": history})
                elif cmd == "switch_model":
                    model_id = data.get("model_id", "")
                    a = manager.get(db, current_session_id)
                    if a and model_id:
                        a.config.model = model_id
                        
                        db_sess = db.query(models.Session).filter(models.Session.id == current_session_id).first()
                        if db_sess:
                            db_sess.model = model_id
                            db.commit()

                        await websocket.send_json({"type": "info", "content": f"Switched to {model_id}"})
                        await websocket.send_json({"type": "session", "session_id": current_session_id, "model": model_id, "workspace": a.config.workspace, "sandbox_dir": a.config.sandbox_dir})
                continue

            if msg_type == "message":
                content = data.get("content", "").strip()
                file_urls = data.get("file_urls", [])
                if not content and not file_urls:
                    continue

                req_sid = data.get("session_id", current_session_id)
                if req_sid != current_session_id:
                    sid, agent = manager.get_or_create(db, req_sid)
                    current_session_id = sid
                else:
                    agent = manager.get(db, current_session_id)
                    if not agent:
                        sid, agent = manager.get_or_create(db)
                        current_session_id = sid

                await websocket.send_json({"type": "thinking", "content": "Processing..."})

                try:
                    # Run in thread, but it will manage its own DB sessions
                    await asyncio.to_thread(_run_agent_with_events, agent, content, file_urls, websocket, asyncio.get_event_loop(), current_session_id)
                    # We don't need to save here anymore as it's done incrementally
                except Exception as e:
                    await websocket.send_json({"type": "error", "content": str(e)})
                    continue

                await websocket.send_json({"type": "tokens", "input": agent.tracker.input_tokens, "output": agent.tracker.output_tokens, "total": agent.tracker.total_tokens, "calls": agent.tracker.total_calls})
                await websocket.send_json({"type": "done"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try: await websocket.send_json({"type": "error", "content": str(e)})
        except: pass


def _run_agent_with_events(agent, user_input, file_urls, websocket, loop, session_id):
    db = SessionLocal()
    try:
        if file_urls:
            # Format natively for vision models
            content_list = []
            if user_input:
                content_list.append({"type": "text", "text": user_input})
            for url in file_urls:
                if any(ext in url.lower() for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']):
                    content_list.append({"type": "text", "text": f"[User uploaded image: {url}]"})
                    content_list.append({"type": "image_url", "image_url": {"url": url}})
                else:
                    # If it's a generic file, just pass the URL as text
                    content_list.append({"type": "text", "text": f"Attached file: {url}"})
            
            message_obj = {"role": "user", "content": content_list, "file_urls": file_urls}
        else:
            message_obj = {"role": "user", "content": user_input}
            
        agent.messages.append(message_obj)
        manager.save_messages(db, session_id, agent) 

        for iteration in range(agent.config.max_iterations):
            input_tokens = agent.tracker.count_messages(agent.messages)
            try:
                response = agent.client.chat.completions.create(model=agent.config.model, messages=agent.messages, temperature=agent.config.temperature, max_tokens=agent.config.max_tokens, stream=True)
                
                content = ""
                for chunk in response:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        content += delta
                        _send_sync(loop, websocket, {"type": "text_delta", "content": delta})
                        
            except Exception as e:
                error_msg = str(e)
                if "429" in error_msg or "rate" in error_msg.lower():
                    _send_sync(loop, websocket, {"type": "info", "content": "⏳ Rate limited, waiting 5s..."})
                    time.sleep(5)
                    continue
                _send_sync(loop, websocket, {"type": "error", "content": f"API Error: {error_msg}"})
                return

            output_tokens = agent.tracker.count_text(content)
            agent.tracker.record_call(input_tokens, output_tokens)
            text, tool_calls = parse_tool_calls(content)

            if not tool_calls:
                agent.messages.append({"role": "assistant", "content": content})
                manager.save_messages(db, session_id, agent) 
                _send_sync(loop, websocket, {"type": "text", "content": text})
                return

            if text:
                _send_sync(loop, websocket, {"type": "text", "content": text})
            agent.messages.append({"role": "assistant", "content": content})
            manager.save_messages(db, session_id, agent) 

            results = []
            for call in tool_calls:
                fn_name = call.get("name")
                if not fn_name and "function" in call:
                    fn_name = call["function"].get("name")
                    call = call["function"]
                fn_name = fn_name or "unknown_tool"
                fn_args = call.get("arguments", call.get("parameters", {}))
                _send_sync(loop, websocket, {"type": "tool_call", "name": fn_name, "args": fn_args})
                result = agent._execute_tool(fn_name, fn_args)
                _send_sync(loop, websocket, {"type": "tool_result", "name": fn_name, "result": result})
                results.append(f"[Tool: {fn_name}] Result:\n{result}")

            agent.messages.append({"role": "user", "content": f"Tool results:\n\n{'\\n\\n'.join(results)}\n\nContinue with the task. Use more tools if needed, or give your final answer."})
            manager.save_messages(db, session_id, agent) 

        _send_sync(loop, websocket, {"type": "text", "content": f"Reached max iterations ({agent.config.max_iterations})."})
    finally:
        db.close()


def _send_sync(loop, websocket, data):
    future = asyncio.run_coroutine_threadsafe(websocket.send_json(data), loop)
    future.result(timeout=10)
