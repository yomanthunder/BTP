from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional
import time

class ChargerState(BaseModel):
    cp_voltage: float = 0.0
    state: str = "A"
    state_index: int = 0
    current_a: float = 0.0
    voltage_v: float = 0.0
    temperature_c: float = 0.0
    power_kw: float = 0.0
    contactor: bool = False
    pwm_enabled: bool = False

    timestamp: float = Field(default_factory=time.time)
    energy_kwh: float = 0.0
    cost: float = 0.0

# ── Tariff schemas ────────────────────────────────────────────────────────────
class TariffInfo(BaseModel):
    mode: str              # flat | peak | offpeak
    rate_per_kwh: float
    label: str
    peak_start: int
    peak_end: int

class TariffCalc(BaseModel):
    energy_kwh: float
    duration_seconds: int
    tariff_mode: str
    rate_per_kwh: float
    cost_inr: float

# ── Session schemas ───────────────────────────────────────────────────────────
class SessionBase(BaseModel):
    energy_kwh: float
    peak_power_kw: float
    cost_inr: float
    tariff_mode: str

class SessionCreate(SessionBase):
    user_id: Optional[str] = None

class SessionResponse(SessionBase):
    id: int
    started_at: datetime
    ended_at: Optional[datetime]
    ended_by: Optional[str]
    duration_seconds: Optional[int] = None

    class Config:
        from_attributes = True


# ── WebSocket envelope ────────────────────────────────────────────────────────
class WSMessage(BaseModel):
    type: str              # charger_data | session_start | session_end | fault
    payload: dict