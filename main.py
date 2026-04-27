import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.api.charger import router as charger_router
from app.services.serial_service import queue, start_serial_thread
from app.core.state_machine import update_state
from app.services.tariff_engine import apply_tariff
from app.core import state_machine
from app.ws.broadcast import broadcast


async def consumer_loop():
    prev_state = state_machine.STATE.model_copy()   # initialize here, not at module level

    while True:
        data = await queue.get()
        print("📥 consumer_loop got data:", data)   # confirm queue is flowing

        try:
            # Step 1: update raw state
            new_state = state_machine.update_state(data)
            print("🔄 State after update:", new_state)

            # Step 2: apply tariff
            new_state = apply_tariff(prev_state, new_state)
            print("💰 State after tariff:", new_state)

            # Step 3: persist
            prev_state = new_state.model_copy()
            state_machine.STATE = new_state

            # Step 4: broadcast
            await broadcast(new_state)
            print("📡 Broadcast sent")

        except Exception as e:
            print(f"❌ consumer_loop error: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    loop = asyncio.get_running_loop()

    # start serial reader thread
    start_serial_thread(loop)

    # start background task
    task = asyncio.create_task(consumer_loop())

    print("✅ Backend started")

    try:
        yield
    finally:
        task.cancel()
        print("🛑 Backend shutting down")


app = FastAPI(lifespan=lifespan)
app.include_router(charger_router)