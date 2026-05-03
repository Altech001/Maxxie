"""
Comprehensive tests for all Maxxie API routers.

Tests verify that:
1. Data is persisted to the database (not volatile memory)
2. Data survives simulated server restarts (manager cache clear)
3. All CRUD operations work correctly
4. History endpoint returns data from DB
"""

import sys
import os

# Ensure the project root is on the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient
from server.database import Base, engine, SessionLocal
from server.main import app
from server import models

# Use the real app with a test client
client = TestClient(app)

PASS = 0
FAIL = 0


def report(name, passed, detail=""):
    global PASS, FAIL
    if passed:
        PASS += 1
        print(f"  ✅ {name}")
    else:
        FAIL += 1
        print(f"  ❌ {name} — {detail}")


def clear_test_data(db):
    """Remove any test sessions."""
    db.query(models.Message).delete()
    db.query(models.Session).delete()
    db.commit()


# ─── Setup ────────────────────────────────────────────────────────────────

print("\n" + "=" * 60)
print("  MAXXIE API ROUTER TESTS")
print("=" * 60)

db = SessionLocal()

# Ensure tables exist
Base.metadata.create_all(bind=engine)


# ─── Test 1: Health Check ─────────────────────────────────────────────────

print("\n📋 Health Check")
r = client.get("/api/v1/health")
report("GET /health returns 200", r.status_code == 200)
report("Health response has status=ok", r.json().get("status") == "ok")


# ─── Test 2: Create Session ──────────────────────────────────────────────

print("\n📋 Session Creation")
r = client.post("/api/v1/sessions")
report("POST /sessions returns 200", r.status_code == 200)
data = r.json()
test_sid = data.get("session_id")
report("Response has session_id", test_sid is not None)
report("Response has model", data.get("model") is not None)
report("Response has workspace", data.get("workspace") is not None)

# Verify it's actually in the DB
db_sess = db.query(models.Session).filter(models.Session.id == test_sid).first()
report("Session exists in DB after creation", db_sess is not None)
if db_sess:
    report("DB model matches response", db_sess.model == data.get("model"))


# ─── Test 3: List Sessions ───────────────────────────────────────────────

print("\n📋 List Sessions")
r = client.get("/api/v1/sessions")
report("GET /sessions returns 200", r.status_code == 200)
sessions = r.json()
report("Response is a list", isinstance(sessions, list))


# ─── Test 4: Get Session Info ─────────────────────────────────────────────

print("\n📋 Get Session Info")
r = client.get(f"/api/v1/sessions/{test_sid}")
report("GET /sessions/{id} returns 200", r.status_code == 200)
info = r.json()
report("Info has session_id", info.get("session_id") == test_sid)
report("Info has message_count", "message_count" in info)
report("Info has token stats", "total_tokens" in info)

# 404 for non-existent session
r = client.get("/api/v1/sessions/nonexistent999")
report("GET non-existent session returns 404", r.status_code == 404)


# ─── Test 5: Manual DB Insert + History Check ────────────────────────────

print("\n📋 Message Persistence & History")

# Manually insert messages into DB (simulating what chat.py does)
msg1 = models.Message(session_id=test_sid, role="user", content="Hello Maxxie, how are you?")
msg2 = models.Message(session_id=test_sid, role="assistant", content="I'm doing great! How can I help you?")
msg3 = models.Message(session_id=test_sid, role="user", content="List files in current directory")
db.add_all([msg1, msg2, msg3])
db.commit()

# Verify messages are in DB
msg_count = db.query(models.Message).filter(models.Message.session_id == test_sid).count()
report(f"3 messages inserted into DB (found {msg_count})", msg_count == 3)

# Now fetch history via API
r = client.get(f"/api/v1/sessions/{test_sid}/history")
report("GET /sessions/{id}/history returns 200", r.status_code == 200)
history = r.json().get("history", [])
report(f"History has 3 messages (got {len(history)})", len(history) == 3)
if history:
    report("First message role is 'user'", history[0].get("role") == "user")
    report("First message content correct", history[0].get("content") == "Hello Maxxie, how are you?")
    report("Second message role is 'assistant'", history[1].get("role") == "assistant")

# 404 for non-existent session history
r = client.get("/api/v1/sessions/nonexistent999/history")
report("History for non-existent session returns 404", r.status_code == 404)


# ─── Test 6: Simulate Server Restart ─────────────────────────────────────

print("\n📋 Server Restart Simulation (cache cleared)")

# Clear the in-memory cache — this simulates a server restart
from server.manager import manager
manager._active_agents.clear()

report("In-memory cache cleared (simulating restart)", len(manager._active_agents) == 0)

# History should STILL be available from DB
r = client.get(f"/api/v1/sessions/{test_sid}/history")
report("History available after restart", r.status_code == 200)
history = r.json().get("history", [])
report(f"History still has 3 messages after restart (got {len(history)})", len(history) == 3)

# Session info should STILL be available
r = client.get(f"/api/v1/sessions/{test_sid}")
report("Session info available after restart", r.status_code == 200)
info = r.json()
report("Session ID correct after restart", info.get("session_id") == test_sid)

# Session list should STILL work
r = client.get("/api/v1/sessions")
report("Session list works after restart", r.status_code == 200)
sessions = r.json()
found = any(s.get("session_id") == test_sid for s in sessions)
report("Test session appears in list after restart", found)
if sessions:
    test_session = next((s for s in sessions if s["session_id"] == test_sid), None)
    if test_session:
        report(f"Session title derived from first user message", test_session.get("title") == "Hello Maxxie, how are you?")


# ─── Test 7: Token Stats from DB ─────────────────────────────────────────

print("\n📋 Token Stats Persistence")

# Update token stats in DB directly
db_sess = db.query(models.Session).filter(models.Session.id == test_sid).first()
if db_sess:
    db_sess.input_tokens = 1500
    db_sess.output_tokens = 800
    db_sess.total_tokens = 2300
    db_sess.total_calls = 5
    db.commit()

# Clear cache again
manager._active_agents.clear()

r = client.get(f"/api/v1/sessions/{test_sid}/tokens")
report("GET /sessions/{id}/tokens returns 200", r.status_code == 200)
tokens = r.json()
report(f"Input tokens from DB = 1500 (got {tokens.get('input_tokens')})", tokens.get("input_tokens") == 1500)
report(f"Output tokens from DB = 800 (got {tokens.get('output_tokens')})", tokens.get("output_tokens") == 800)
report(f"Total tokens from DB = 2300 (got {tokens.get('total_tokens')})", tokens.get("total_tokens") == 2300)
report(f"Total calls from DB = 5 (got {tokens.get('total_calls')})", tokens.get("total_calls") == 5)
report("Summary string present", "summary" in tokens)


# ─── Test 8: Switch Model ────────────────────────────────────────────────

print("\n📋 Switch Model")

r = client.post(f"/api/v1/sessions/{test_sid}/model", json={"model_id": "meta/llama-3.1-405b-instruct"})
report("POST /sessions/{id}/model returns 200", r.status_code == 200)
report("Response confirms switch", r.json().get("status") == "switched")

# Verify in DB
db.expire_all()  # Clear SQLAlchemy cache
db_sess = db.query(models.Session).filter(models.Session.id == test_sid).first()
report("Model updated in DB", db_sess.model == "meta/llama-3.1-405b-instruct")

# Verify after cache clear
manager._active_agents.clear()
r = client.get(f"/api/v1/sessions/{test_sid}")
report("Model persists after restart", r.json().get("model") == "meta/llama-3.1-405b-instruct")


# ─── Test 9: Reset Session ───────────────────────────────────────────────

print("\n📋 Reset Session")

r = client.post(f"/api/v1/sessions/{test_sid}/reset")
report("POST /sessions/{id}/reset returns 200", r.status_code == 200)

# Verify messages are gone from DB
db.expire_all()
msg_count = db.query(models.Message).filter(models.Message.session_id == test_sid).count()
report(f"Messages cleared from DB after reset (count={msg_count})", msg_count == 0)

# Verify tokens reset in DB
db_sess = db.query(models.Session).filter(models.Session.id == test_sid).first()
report("Tokens reset in DB", db_sess.total_tokens == 0 and db_sess.total_calls == 0)

# History should be empty
r = client.get(f"/api/v1/sessions/{test_sid}/history")
report("History is empty after reset", len(r.json().get("history", [])) == 0)


# ─── Test 10: Delete Session ─────────────────────────────────────────────

print("\n📋 Delete Session")

# Create a session to delete
r = client.post("/api/v1/sessions")
delete_sid = r.json()["session_id"]
report("Created session for deletion", r.status_code == 200)

r = client.delete(f"/api/v1/sessions/{delete_sid}")
report("DELETE /sessions/{id} returns 200", r.status_code == 200)

# Verify gone from DB
db.expire_all()
gone = db.query(models.Session).filter(models.Session.id == delete_sid).first()
report("Session removed from DB after delete", gone is None)

# 404 for deleted session
r = client.get(f"/api/v1/sessions/{delete_sid}")
report("GET deleted session returns 404", r.status_code == 404)


# ─── Test 11: Models Router ──────────────────────────────────────────────

print("\n📋 Models Router")

r = client.get("/api/v1/models")
report("GET /models returns 200", r.status_code == 200)
models_list = r.json().get("models", [])
report(f"Models list not empty (count={len(models_list)})", len(models_list) > 0)
if models_list:
    first = models_list[0]
    report("Model has 'id' field", "id" in first)
    report("Model has 'name' field", "name" in first)
    report("Model has 'provider' field", "provider" in first)


# ─── Test 12: File Routes ────────────────────────────────────────────────

print("\n📋 Files Router")

# Preview a file that exists
r = client.get("/api/v1/files/preview", params={"path": __file__})
report("GET /files/preview for this test file returns 200", r.status_code == 200)
file_data = r.json()
report("File preview has content", "content" in file_data)
report("File preview has mime type", "mime" in file_data)

# Preview a file that doesn't exist
r = client.get("/api/v1/files/preview", params={"path": "/nonexistent/file.txt"})
report("GET /files/preview for non-existent file returns 404", r.status_code == 404)


# ─── Test 13: Search Router ──────────────────────────────────────────────

print("\n📋 Search Router")

r = client.get("/api/v1/search", params={"q": "test query"})
report("GET /search returns 200", r.status_code == 200)
search_data = r.json()
report("Search response has 'results' key", "results" in search_data)
report("Search response has 'query' key", search_data.get("query") == "test query")


# ─── Test 14: Multiple Sessions Independence ─────────────────────────────

print("\n📋 Multiple Sessions Independence")

# Create two sessions
r1 = client.post("/api/v1/sessions")
sid1 = r1.json()["session_id"]
r2 = client.post("/api/v1/sessions")
sid2 = r2.json()["session_id"]
report("Created two independent sessions", sid1 != sid2)

# Add messages to session 1 only
m1 = models.Message(session_id=sid1, role="user", content="Session 1 message")
db.add(m1)
db.commit()

# Verify session 1 has messages, session 2 doesn't
h1 = client.get(f"/api/v1/sessions/{sid1}/history").json().get("history", [])
h2 = client.get(f"/api/v1/sessions/{sid2}/history").json().get("history", [])
report(f"Session 1 has 1 message (got {len(h1)})", len(h1) == 1)
report(f"Session 2 has 0 messages (got {len(h2)})", len(h2) == 0)

# Clean up
client.delete(f"/api/v1/sessions/{sid1}")
client.delete(f"/api/v1/sessions/{sid2}")


# ─── Cleanup ─────────────────────────────────────────────────────────────

# Delete the remaining test session
client.delete(f"/api/v1/sessions/{test_sid}")

db.close()


# ─── Summary ─────────────────────────────────────────────────────────────

print("\n" + "=" * 60)
print(f"  RESULTS: {PASS} passed, {FAIL} failed, {PASS + FAIL} total")
if FAIL == 0:
    print("  🎉 ALL TESTS PASSED — Data persists to DB correctly!")
else:
    print(f"  ⚠️  {FAIL} test(s) failed — review above output")
print("=" * 60 + "\n")
