from fastapi import WebSocket
from typing import List

clients: List[WebSocket] = []


async def connect(ws: WebSocket):
    await ws.accept()
    clients.append(ws)
    print(f"🔌 Client connected. Total: {len(clients)}")


def disconnect(ws: WebSocket):
    if ws in clients:
        clients.remove(ws)
    print(f"❌ Client disconnected. Total: {len(clients)}")


async def broadcast(data):
    if not clients:
        print("⚠️ No clients connected, skipping broadcast")
        return

    # Handle both Pydantic models and plain dicts
    if hasattr(data, "model_dump_json"):
        payload = data.model_dump_json()   # ✅ Pydantic v2
    elif hasattr(data, "json"):
        payload = data.json()              # ✅ Pydantic v1 fallback
    else:
        import json
        payload = json.dumps(data)         # ✅ plain dict fallback

    print(f"📡 Broadcasting to {len(clients)} client(s): {payload}")

    dead = []
    for ws in clients:
        try:
            await ws.send_text(payload)
        except Exception as e:
            print(f"❌ Failed to send to client: {e}")
            dead.append(ws)

    for ws in dead:
        disconnect(ws)