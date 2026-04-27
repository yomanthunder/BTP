from fastapi import FastAPI, WebSocket
from pydantic import BaseModel

app = FastAPI()

# 🔹 Optional: structured request body
class DataPayload(BaseModel):
    message: str
    value: int | None = None


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected")

    while True:
        data = await websocket.receive_text()
        print("Heartbeat:", data)


# 🔹 HTTP POST endpoint
@app.post("/test")
async def test_endpoint(payload: DataPayload):
    print("POST received:", payload)

    return {
        "status": "ok",
        "echo": payload
    }
