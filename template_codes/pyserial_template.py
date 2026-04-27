import serial
import json

# Match Arduino baud rate
PORT = '/dev/ttyUSB0'
BAUD = 115200

ser = serial.Serial(PORT, BAUD, timeout=1)

print(f"Listening on {PORT}...")

while True:
    try:
        line = ser.readline().decode('utf-8', errors='ignore').strip()

        if not line:
            continue

        print("Raw:", line)

        # Try parsing JSON
        try:
            data = json.loads(line)

            cp_voltage = data.get("cp_voltage")
            state = data.get("state")
            state_index = data.get("state_index")
            current = data.get("current_a")
            voltage = data.get("voltage_v")
            temperature = data.get("temperature_c")
            power = data.get("power_kw")
            contactor = data.get("contactor")
            pwm = data.get("pwm_enabled")

            print("\nParsed Data:")
            print(f"State: {state} ({state_index})")
            print(f"CP Voltage: {cp_voltage:.3f} V")
            print(f"Voltage: {voltage:.2f} V")
            print(f"Current: {current:.2f} A")
            print(f"Power: {power:.2f} kW")
            print(f"Temperature: {temperature:.2f} °C")
            print(f"Contactor: {contactor}")
            print(f"PWM Enabled: {pwm}")
            print("-" * 40)

        except json.JSONDecodeError:
            print("⚠️ Invalid JSON (skipping)")

    except KeyboardInterrupt:
        print("\nExiting...")
        break

    except Exception as e:
        print("Error:", e)