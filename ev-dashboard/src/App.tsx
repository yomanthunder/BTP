import { useEffect, useState, useRef } from "react"

const WS_URL = "ws://localhost:8000/ws"

type ChargerState = {
  cp_voltage: number
  state: string
  state_index: number
  current_a: number
  voltage_v: number
  temperature_c: number
  power_kw: number
  contactor: boolean
  pwm_enabled: boolean
  timestamp: number
  energy_kwh: number
  cost: number
}

type DataPoint = {
  t: number
  power: number
  current: number
  voltage: number
  temperature: number
}

const MAX_HISTORY = 60

// Mini sparkline SVG component
function Sparkline({
  data,
  color,
  height = 40,
}: {
  data: number[]
  color: string
  height?: number
}) {
  if (data.length < 2) return <div style={{ height }} />
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const w = 120
  const h = height
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w
      const y = h - ((v - min) / range) * h
      return `${x},${y}`
    })
    .join(" ")
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`grad-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Animated arc gauge
function ArcGauge({
  value,
  max,
  label,
  unit,
  color,
  precision = 3,
}: {
  value: number
  max: number
  label: string
  unit: string
  color: string
  precision?: number
}) {
  const pct = Math.min(value / max, 1)
  const r = 36
  const cx = 48
  const cy = 48
  const startAngle = -210
  const endAngle = 30
  const totalArc = endAngle - startAngle
  const sweep = totalArc * pct

  const toRad = (deg: number) => (deg * Math.PI) / 180
  const arc = (angle: number) => ({
    x: cx + r * Math.cos(toRad(angle)),
    y: cy + r * Math.sin(toRad(angle)),
  })

  const s = arc(startAngle)
  const e = arc(startAngle + sweep)
  const large = sweep > 180 ? 1 : 0

  const bgS = arc(startAngle)
  const bgE = arc(endAngle)
  const bgLarge = totalArc > 180 ? 1 : 0

  return (
    <svg width={96} height={80} viewBox="0 0 96 80">
      <path
        d={`M ${bgS.x} ${bgS.y} A ${r} ${r} 0 ${bgLarge} 1 ${bgE.x} ${bgE.y}`}
        fill="none"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {pct > 0 && (
        <path
          d={`M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 4px ${color})` }}
        />
      )}
      <text x={cx} y={cy - 2} textAnchor="middle" fill="white" fontSize="11" fontWeight="700">
        {value.toFixed(precision)}
      </text>
      <text x={cx} y={cy + 11} textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="7.5">
        {unit}
      </text>
      <text x={cx} y={74} textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize="7">
        {label}
      </text>
    </svg>
  )
}

// Rolling chart with grid
function RollingChart({
  history,
  keys,
  colors,
  labels,
  height = 80,
}: {
  history: DataPoint[]
  keys: (keyof DataPoint)[]
  colors: string[]
  labels: string[]
  height?: number
}) {
  if (history.length < 2) return <div style={{ height }} className="flex items-center justify-center text-white/20 text-xs">Collecting data…</div>

  const w = 560
  const h = height

  const allVals = history.flatMap((d) => keys.map((k) => d[k] as number))
  const min = Math.min(...allVals)
  const max = Math.max(...allVals)
  const range = max - min || 1

  const lines = keys.map((k, ki) => {
    const pts = history
      .map((d, i) => {
        const x = (i / (history.length - 1)) * w
        const y = h - ((((d[k] as number) - min) / range) * h * 0.85 + h * 0.075)
        return `${x},${y}`
      })
      .join(" ")
    return { pts, color: colors[ki], label: labels[ki] }
  })

  const gridLines = [0.25, 0.5, 0.75]

  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: "block" }}>
      {gridLines.map((g, i) => (
        <line
          key={i}
          x1="0"
          y1={h - g * h}
          x2={w}
          y2={h - g * h}
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="1"
        />
      ))}
      {lines.map((l, i) => (
        <polyline
          key={i}
          points={l.pts}
          fill="none"
          stroke={l.color}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ filter: `drop-shadow(0 0 3px ${l.color})` }}
        />
      ))}
    </svg>
  )
}

const STATE_COLORS: Record<string, string> = {
  A: "#22d3ee",
  B: "#a78bfa",
  C: "#34d399",
  D: "#fbbf24",
  E: "#f87171",
  F: "#fb923c",
}

const stateLabel: Record<string, string> = {
  A: "Standby",
  B: "Vehicle Connected",
  C: "Charging",
  D: "With Ventilation",
  E: "No Power",
  F: "Error",
}

export default function App() {
  const [data, setData] = useState<ChargerState | null>(null)
  const [connected, setConnected] = useState(false)
  const [history, setHistory] = useState<DataPoint[]>([])
  const [tick, setTick] = useState(0)
  const wsRef = useRef<WebSocket | null>(null)

  // Pulse animation tick
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const connect = () => {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => setConnected(true)

      ws.onmessage = (event) => {
        const parsed: ChargerState = JSON.parse(event.data)
        setData(parsed)
        setHistory((h) => {
          const next: DataPoint = {
            t: parsed.timestamp,
            power: parsed.power_kw,
            current: parsed.current_a,
            voltage: parsed.voltage_v,
            temperature: parsed.temperature_c,
          }
          return [...h.slice(-MAX_HISTORY + 1), next]
        })
      }

      ws.onclose = () => {
        setConnected(false)
        setTimeout(connect, 3000)
      }

      ws.onerror = () => ws.close()
    }

    connect()
    return () => wsRef.current?.close()
  }, [])

  const stateColor = data ? (STATE_COLORS[data.state] ?? "#94a3b8") : "#475569"
  const isCharging = data?.state === "C"

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#080c12",
        color: "white",
        fontFamily: "'IBM Plex Mono', 'Fira Code', monospace",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      {/* Google Font */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;600;700&display=swap');

        * { box-sizing: border-box; }

        @keyframes pulseRing {
          0%   { box-shadow: 0 0 0 0 ${stateColor}55; }
          70%  { box-shadow: 0 0 0 10px ${stateColor}00; }
          100% { box-shadow: 0 0 0 0 ${stateColor}00; }
        }

        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        @keyframes scanline {
          0%   { transform: translateY(-100%); }
          100% { transform: translateY(200%); }
        }

        .stat-card {
          background: rgba(255,255,255,0.033);
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 10px;
          padding: 16px;
          position: relative;
          overflow: hidden;
          animation: fadeUp 0.4s ease both;
          transition: border-color 0.3s;
        }
        .stat-card:hover {
          border-color: rgba(255,255,255,0.15);
        }
        .stat-card::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%);
          pointer-events: none;
        }

        .live-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: #34d399;
          animation: blink 1.4s ease infinite;
          display: inline-block;
        }

        .charging-pulse {
          animation: pulseRing 2s ease infinite;
        }

        .scan-overlay {
          position: absolute;
          inset: 0;
          overflow: hidden;
          pointer-events: none;
          border-radius: 10px;
        }
        .scan-line {
          position: absolute;
          width: 100%;
          height: 2px;
          background: linear-gradient(90deg, transparent, rgba(52,211,153,0.15), transparent);
          animation: scanline 3s linear infinite;
        }

        .grid-3 {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }
        @media (max-width: 900px) {
          .grid-3 { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 600px) {
          .grid-3 { grid-template-columns: 1fr; }
        }

        .chart-card {
          background: rgba(255,255,255,0.025);
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 10px;
          padding: 16px;
          animation: fadeUp 0.5s ease both;
        }
      `}</style>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 40, height: 40,
              borderRadius: 10,
              background: `linear-gradient(135deg, ${stateColor}33, ${stateColor}11)`,
              border: `1px solid ${stateColor}55`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 20,
            }}
            className={isCharging ? "charging-pulse" : ""}
          >
            ⚡
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em", fontFamily: "'Space Grotesk', sans-serif" }}>
              EV CHARGER
            </div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", letterSpacing: "0.15em" }}>
              REAL-TIME MONITOR
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {data && (
            <div
              style={{
                display: "flex", alignItems: "center", gap: 8,
                background: `${stateColor}18`,
                border: `1px solid ${stateColor}44`,
                borderRadius: 8,
                padding: "6px 14px",
                fontSize: 11,
                fontWeight: 600,
                color: stateColor,
                letterSpacing: "0.1em",
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: stateColor, display: "inline-block", boxShadow: `0 0 6px ${stateColor}` }} />
              STATE {data.state} — {stateLabel[data.state] ?? "Unknown"}
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: connected ? "#34d399" : "#f87171" }}>
            {connected ? <span className="live-dot" /> : <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#f87171", display: "inline-block" }} />}
            {connected ? "LIVE" : "OFFLINE"}
          </div>
        </div>
      </div>

      {!data ? (
        <div style={{ textAlign: "center", padding: "80px 0", color: "rgba(255,255,255,0.2)", fontSize: 13, letterSpacing: "0.1em" }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
          AWAITING TELEMETRY…
        </div>
      ) : (
        <>
          {/* Hero metrics row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
            {[
              { label: "POWER", value: data.power_kw.toFixed(3), unit: "kW", color: "#34d399", icon: "⚡" },
              { label: "CURRENT", value: data.current_a.toFixed(2), unit: "A", color: "#22d3ee", icon: "〜" },
              { label: "VOLTAGE", value: data.voltage_v.toFixed(1), unit: "V", color: "#a78bfa", icon: "↯" },
              { label: "ENERGY", value: data.energy_kwh.toFixed(3), unit: "kWh", color: "#fbbf24", icon: "◈" },
            ].map((m, i) => (
              <div
                key={m.label}
                className="stat-card"
                style={{ animationDelay: `${i * 0.05}s`, borderColor: `${m.color}22` }}
              >
                {isCharging && (
                  <div className="scan-overlay">
                    <div className="scan-line" style={{ animationDelay: `${i * 0.7}s` }} />
                  </div>
                )}
                <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: "0.15em", marginBottom: 4 }}>
                  {m.icon} {m.label}
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, color: m.color, lineHeight: 1, fontFamily: "'Space Grotesk', sans-serif", textShadow: `0 0 20px ${m.color}55` }}>
                  {m.value}
                </div>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", marginTop: 2 }}>{m.unit}</div>
                <div style={{ marginTop: 8 }}>
                  <Sparkline
                    data={history.map((h) =>
                      m.label === "POWER" ? h.power :
                      m.label === "CURRENT" ? h.current :
                      m.label === "VOLTAGE" ? h.voltage : h.power
                    )}
                    color={m.color}
                    height={32}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Charts row */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
            {/* Multi-line chart */}
            <div className="chart-card">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <span style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", letterSpacing: "0.15em" }}>LIVE TELEMETRY — 60s</span>
                <div style={{ display: "flex", gap: 12 }}>
                  {[
                    { label: "Power", color: "#34d399" },
                    { label: "Current", color: "#22d3ee" },
                    { label: "Voltage÷10", color: "#a78bfa" },
                  ].map((l) => (
                    <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 9, color: "rgba(255,255,255,0.4)" }}>
                      <span style={{ width: 16, height: 2, background: l.color, display: "inline-block", borderRadius: 1 }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </div>
              <RollingChart
                history={history.map((d) => ({ ...d, voltage: d.voltage / 10 }))}
                keys={["power", "current", "voltage"]}
                colors={["#34d399", "#22d3ee", "#a78bfa"]}
                labels={["Power kW", "Current A", "Voltage/10"]}
                height={100}
              />
            </div>

            {/* Temperature chart */}
            <div className="chart-card">
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", letterSpacing: "0.15em", marginBottom: 10 }}>
                🌡 TEMPERATURE — °C
              </div>
              <div style={{ fontSize: 32, fontWeight: 700, color: data.temperature_c > 50 ? "#f87171" : data.temperature_c > 35 ? "#fbbf24" : "#34d399", fontFamily: "'Space Grotesk', sans-serif", marginBottom: 6 }}>
                {data.temperature_c.toFixed(1)}°
              </div>
              <RollingChart
                history={history}
                keys={["temperature"]}
                colors={[data.temperature_c > 50 ? "#f87171" : data.temperature_c > 35 ? "#fbbf24" : "#34d399"]}
                labels={["Temp °C"]}
                height={56}
              />
            </div>
          </div>

          {/* Gauges + status row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div className="stat-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px" }}>
              <ArcGauge value={data.power_kw} max={22} label="POWER" unit="kW" color="#34d399" />
            </div>
            <div className="stat-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px" }}>
              <ArcGauge value={data.current_a} max={32} label="CURRENT" unit="A" color="#22d3ee" />
            </div>
            <div className="stat-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px" }}>
              <ArcGauge value={data.voltage_v} max={250} label="VOLTAGE" unit="V" color="#a78bfa" />
            </div>
            <div className="stat-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px" }}>
              <ArcGauge value={data.temperature_c} max={80} label="TEMP" unit="°C" color={data.temperature_c > 50 ? "#f87171" : "#fbbf24"} />
            </div>
            <div className="stat-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px" }}>
              <ArcGauge value={data.cp_voltage} max={12} label="CP VOLT" unit="V" color="#fb923c" />
            </div>
          </div>

          {/* Bottom row: status flags + cost */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12 }}>
            {/* Contactor */}
            <div
              className="stat-card"
              style={{ borderColor: data.contactor ? "#34d39933" : "rgba(255,255,255,0.07)" }}
            >
              <div style={{ fontSize: 9, letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)", marginBottom: 8 }}>CONTACTOR</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 12, height: 12, borderRadius: "50%",
                    background: data.contactor ? "#34d399" : "#475569",
                    boxShadow: data.contactor ? "0 0 8px #34d399" : "none",
                    transition: "all 0.3s",
                  }}
                />
                <span style={{ fontSize: 18, fontWeight: 700, color: data.contactor ? "#34d399" : "#475569", fontFamily: "'Space Grotesk', sans-serif" }}>
                  {data.contactor ? "CLOSED" : "OPEN"}
                </span>
              </div>
            </div>

            {/* PWM */}
            <div
              className="stat-card"
              style={{ borderColor: data.pwm_enabled ? "#a78bfa33" : "rgba(255,255,255,0.07)" }}
            >
              <div style={{ fontSize: 9, letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)", marginBottom: 8 }}>PWM SIGNAL</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 12, height: 12, borderRadius: "50%",
                    background: data.pwm_enabled ? "#a78bfa" : "#475569",
                    boxShadow: data.pwm_enabled ? "0 0 8px #a78bfa" : "none",
                    transition: "all 0.3s",
                  }}
                />
                <span style={{ fontSize: 18, fontWeight: 700, color: data.pwm_enabled ? "#a78bfa" : "#475569", fontFamily: "'Space Grotesk', sans-serif" }}>
                  {data.pwm_enabled ? "ACTIVE" : "IDLE"}
                </span>
              </div>
            </div>

            {/* Cost */}
            <div className="stat-card">
              <div style={{ fontSize: 9, letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)", marginBottom: 8 }}>SESSION COST</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "#fbbf24", fontFamily: "'Space Grotesk', sans-serif", textShadow: "0 0 20px #fbbf2455" }}>
                ₹ {data.cost.toFixed(2)}
              </div>
            </div>

            {/* Timestamp */}
            <div className="stat-card">
              <div style={{ fontSize: 9, letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)", marginBottom: 8 }}>LAST UPDATE</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.7)", letterSpacing: "0.05em" }}>
                {new Date(data.timestamp * 1000).toLocaleTimeString()}
              </div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", marginTop: 4 }}>
                {new Date(data.timestamp * 1000).toLocaleDateString()}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}