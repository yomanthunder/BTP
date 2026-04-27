from fastapi import APIRouter, WebSocket
from app.ws.broadcast import connect, disconnect
from app.schemas.charger import ChargerState
from app.services.serial_service import queue

router = APIRouter()


@router.post("/test-data")
async def send_test_data(data: ChargerState):
    await queue.put(data.model_dump())
    return {"message": "Test data queued"}


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await connect(ws)
    try:
        while True:
            await ws.receive_text()  # keep alive
    except Exception:
        disconnect(ws)