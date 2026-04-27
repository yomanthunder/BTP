from app.schemas.charger import ChargerState
import time

STATE = ChargerState()

def update_state(data) -> ChargerState:
    global STATE
    now = time.time()

    # Handle both dict and ChargerState input
    if isinstance(data, dict):
        update_data = data
    else:
        update_data = data.model_dump(exclude_unset=True)

    updated = STATE.model_copy(update=update_data)
    updated.timestamp = now
    STATE = updated
    print("✅ State updated:", STATE)
    return STATE