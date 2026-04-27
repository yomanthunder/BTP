
RATE_PER_KWH = 10  # ₹10 per kWh

def apply_tariff(prev, curr):
    dt = curr.timestamp - prev.timestamp
    if dt <= 0:
        return curr

    power = curr.power_kw if curr.state == "CHARGING" else 0.0

    curr.energy_kwh += power * (dt / 3600.0)
    curr.cost = curr.energy_kwh * RATE_PER_KWH

    print(f"Applied tariff: +{power:.2f} kW for {dt:.1f} sec => +{curr.energy_kwh - prev.energy_kwh:.4f} kWh, Cost: ₹{curr.cost:.2f}")
    return curr