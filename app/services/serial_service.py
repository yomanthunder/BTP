import serial
import json
import asyncio
from threading import Thread

SERIAL_PORT = "/dev/ttyUSB0"   # change if needed
BAUD_RATE = 115200

queue: asyncio.Queue = asyncio.Queue()


def serial_reader(loop):
    try:
        ser = serial.Serial(SERIAL_PORT, BAUD_RATE, timeout=1)
    except serial.SerialException as e:
        print(f"Serial port {SERIAL_PORT} not available: {e}")
        print("Serial reader thread exiting.")
        return

    while True:
        try:
            raw = ser.readline()

            if not raw:
                print("⚠️ Empty line received (skipping)")
                continue

            line = raw.decode('utf-8', errors='ignore').strip()

            if not line:
                print("⚠️ Empty line received (skipping)")
                continue

            try:
                data = json.loads(line)
            except json.JSONDecodeError:
                print("⚠️ Invalid JSON:", line)
                continue

            print("Received from serial:", data)

            asyncio.run_coroutine_threadsafe(queue.put(data), loop)

        except Exception as e:
            print("Serial error:", e)


def start_serial_thread(loop):
    t = Thread(target=serial_reader, args=(loop,), daemon=True)
    t.start()