import React, { useState, useEffect } from 'react';
import { useBMSData } from './hooks/useBMSData';
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis,
  ResponsiveContainer, Tooltip, CartesianGrid
} from 'recharts';
import './App.css';

// ─── Utility ─────────────────────────────────────────────────────────────────
function cls(...args) { return args.filter(Boolean).join(' '); }
function fmt(n, d = 1) { return n != null ? Number(n).toFixed(d) : '—'; }

// ─── Components ──────────────────────────────────────────────────────────────

function StatusDot({ ok }) {
  return <span className={cls('status-dot', ok ? 'ok' : 'err')} />;
}

function MetricCard({ label, value, unit, accent, sub }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{label}</div>
      <div className={cls('metric-value', accent)}>{value}<span className="metric-unit">{unit}</span></div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

function GaugeArc({ value, min, max, danger, warn, label, unit }) {
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const angle = pct * 180 - 90;
  const r = 56, cx = 70, cy = 72;
  const toXY = (deg) => {
    const rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const startPt = toXY(-90);
  const endPt = toXY(90);
  const needlePt = toXY(angle);
  const color = value >= danger ? '#ff3b30' : value >= warn ? '#ff9f0a' : '#00e5a0';
  const arcD = `M ${startPt.x} ${startPt.y} A ${r} ${r} 0 0 1 ${endPt.x} ${endPt.y}`;
  const fillEnd = toXY(angle);
  const bigArc = pct > 0.5 ? 1 : 0;
  const fillD = `M ${startPt.x} ${startPt.y} A ${r} ${r} 0 ${bigArc} 1 ${fillEnd.x} ${fillEnd.y}`;

  return (
    <div className="gauge-wrap">
      <svg viewBox="0 0 140 90" className="gauge-svg">
        <path d={arcD} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" strokeLinecap="round" />
        <path d={fillD} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <line x1={cx} y1={cy} x2={needlePt.x} y2={needlePt.y} stroke={color} strokeWidth="2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="4" fill={color} />
        <text x={cx} y={cy - 12} textAnchor="middle" fill={color} fontSize="14" fontFamily="'Orbitron',monospace" fontWeight="700">{fmt(value)}</text>
        <text x={cx} y={cy - 2} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="7" fontFamily="'Share Tech Mono',monospace">{unit}</text>
      </svg>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

function SoCBar({ soc }) {
  const color = soc < 15 ? '#ff3b30' : soc < 30 ? '#ff9f0a' : '#00e5a0';
  const segments = 20;
  return (
    <div className="soc-wrap">
      <div className="soc-header">
        <span className="soc-label">State of Charge</span>
        <span className="soc-value" style={{ color }}>{fmt(soc, 1)}%</span>
      </div>
      <div className="soc-bar">
        {Array.from({ length: segments }).map((_, i) => {
          const threshold = ((i + 1) / segments) * 100;
          return <div key={i} className="soc-segment" style={{ background: threshold <= soc ? color : 'rgba(255,255,255,0.07)', boxShadow: threshold <= soc ? `0 0 4px ${color}88` : 'none' }} />;
        })}
      </div>
    </div>
  );
}

function ParamTable({ label, min, max, nominal, unit }) {
  return (
    <div className="param-table-wrap">
      <div className="param-table-title">{label}</div>
      <table className="param-table">
        <thead>
          <tr><th>Min</th><th>Nominal</th><th>Max</th><th>Unit</th></tr>
        </thead>
        <tbody>
          <tr>
            <td className="td-blue">{min}</td>
            <td className="td-green">{nominal}</td>
            <td className="td-red">{max}</td>
            <td className="td-gray">{unit}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function FaultPanel({ faults }) {
  if (!faults) return null;
  const FAULT_NAMES = Object.keys(faults);
  const active = FAULT_NAMES.filter(f => faults[f]);
  const safe = ['Atleast One Battery Connected(C/D)', 'High SoC Indication', 'Low SoC Indication 1', 'Low SoC Indication 2'];
  const criticalActive = active.filter(f => !safe.includes(f));
  const infoActive = active.filter(f => safe.includes(f));

  return (
    <div className="fault-panel">
      <div className="section-title">
        <span className="title-accent">◈</span> Fault & Status Flags
        {criticalActive.length > 0 && <span className="fault-badge critical">{criticalActive.length} FAULT{criticalActive.length > 1 ? 'S' : ''}</span>}
      </div>
      <div className="fault-grid">
        {FAULT_NAMES.map(fault => {
          const isActive = faults[fault];
          const isInfo = safe.includes(fault);
          return (
            <div key={fault} className={cls('fault-item', isActive ? (isInfo ? 'fault-info' : 'fault-active') : 'fault-clear')}>
              <span className={cls('fault-indicator', isActive ? (isInfo ? 'ind-info' : 'ind-alert') : 'ind-ok')} />
              <span className="fault-name">{fault}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CellVoltageGrid({ cellVoltages }) {
  if (!cellVoltages) return null;
  const min = Math.min(...cellVoltages);
  const max = Math.max(...cellVoltages);
  const range = max - min || 0.001;
  return (
    <div className="cell-grid-wrap">
      <div className="section-title"><span className="title-accent">◈</span> Cell Voltage Map ({cellVoltages.length} cells)</div>
      <div className="cell-grid">
        {cellVoltages.map((v, i) => {
          const pct = (v - min) / range;
          const hue = pct < 0.3 ? '#ff3b30' : pct < 0.7 ? '#ff9f0a' : '#00e5a0';
          return (
            <div key={i} className="cell-tile" style={{ borderColor: hue + '44', background: hue + '15' }} title={`Cell ${i + 1}: ${v}V`}>
              <div className="cell-num">{i + 1}</div>
              <div className="cell-volt" style={{ color: hue }}>{v.toFixed(2)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MiniChart({ data, dataKey, color, label, unit, height = 70 }) {
  const chartData = data.map((d, i) => ({ i, v: d[dataKey] }));
  return (
    <div className="mini-chart">
      <div className="mini-chart-label">{label} <span style={{ color, fontSize: 10 }}>({unit})</span></div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -28 }}>
          <defs>
            <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.05)" />
          <YAxis tick={{ fontSize: 8, fill: 'rgba(255,255,255,0.3)', fontFamily: 'Share Tech Mono' }} />
          <Tooltip contentStyle={{ background: '#0d1117', border: `1px solid ${color}44`, borderRadius: 4, fontSize: 10, fontFamily: 'Share Tech Mono' }} formatter={v => [v?.toFixed(2), label]} labelFormatter={() => ''} />
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#grad-${dataKey})`} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const { config, live, history, connected, latency } = useBMSData();
  const [tab, setTab] = useState('overview');
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const activeFaultCount = live ? Object.values(live.faults).filter(Boolean).length : 0;
  const criticalFaults = live
    ? Object.entries(live.faults)
        .filter(([k, v]) => v && !['Atleast One Battery Connected(C/D)', 'High SoC Indication', 'Low SoC Indication 1', 'Low SoC Indication 2'].includes(k))
        .map(([k]) => k)
    : [];

  return (
    <div className="app">
      {/* Scanline effect */}
      <div className="scanlines" />

      {/* Header */}
      <header className="header">
        <div className="header-left">
          <div className="logo">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <polygon points="16,2 30,10 30,22 16,30 2,22 2,10" fill="none" stroke="#00e5a0" strokeWidth="1.5" />
              <polygon points="16,8 24,12 24,20 16,24 8,20 8,12" fill="#00e5a020" stroke="#00e5a0" strokeWidth="1" />
              <circle cx="16" cy="16" r="3" fill="#00e5a0" />
            </svg>
            <div>
              <div className="logo-title">FORMULA BMS</div>
              <div className="logo-sub">Battery Management System</div>
            </div>
          </div>
        </div>
        <div className="header-center">
          {criticalFaults.length > 0 && (
            <div className="critical-banner">
              ⚠ {criticalFaults[0]}{criticalFaults.length > 1 ? ` +${criticalFaults.length - 1} more` : ''}
            </div>
          )}
        </div>
        <div className="header-right">
          <div className="status-row">
            <StatusDot ok={connected} />
            <span className="status-text">{connected ? 'LIVE' : 'DISCONNECTED'}</span>
            {latency && <span className="latency">{latency}ms</span>}
          </div>
          <div className="clock">{time.toTimeString().slice(0, 8)}</div>
          <div className="date">{time.toDateString()}</div>
        </div>
      </header>

      {/* Tab Nav */}
      <nav className="tab-nav">
        {[
          { id: 'overview', label: '▣ Overview' },
          { id: 'config', label: '⊞ Configuration' },
          { id: 'cells', label: '⊟ Cell Map' },
          { id: 'faults', label: `⚑ Faults${activeFaultCount ? ` (${activeFaultCount})` : ''}` },
          { id: 'trends', label: '◈ Trends' },
        ].map(t => (
          <button key={t.id} className={cls('tab-btn', tab === t.id && 'active')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {/* Content */}
      <main className="main">

        {/* ── OVERVIEW ── */}
        {tab === 'overview' && (
          <div className="overview">
            {/* Top gauges */}
            <div className="gauges-row">
              {live && <>
                <GaugeArc value={live.voltage} min={280} max={403} warn={390} danger={400} label="Pack Voltage" unit="V" />
                <GaugeArc value={live.current} min={0} max={150} warn={100} danger={130} label="Current" unit="A" />
                <GaugeArc value={live.temperature} min={-20} max={60} warn={45} danger={55} label="Temperature" unit="°C" />
                <GaugeArc value={Math.abs(live.power)} min={0} max={60} warn={45} danger={55} label="Power" unit="kW" />
              </>}
            </div>

            {/* SoC */}
            {live && <SoCBar soc={live.soc} />}

            {/* Metric cards */}
            <div className="cards-grid">
              <MetricCard label="Pack Voltage" value={fmt(live?.voltage, 1)} unit="V" />
              <MetricCard label="Current" value={fmt(live?.current, 1)} unit="A" />
              <MetricCard label="Power" value={fmt(live?.power, 2)} unit="kW" />
              <MetricCard label="Energy Remaining" value={fmt(live?.energyRemaining, 2)} unit="kWh" />
              <MetricCard label="Pack Temperature" value={fmt(live?.temperature, 1)} unit="°C" />
              <MetricCard label="Insulation Resistance" value={live?.insulation ?? '—'} unit="kΩ" />
              <MetricCard label="Balancing Current" value={fmt(live?.balancingCurrent, 1)} unit="mA" sub={live?.balancingActive ? '⚡ Balancing Active' : 'Idle'} />
              <MetricCard label="State of Charge" value={fmt(live?.soc, 1)} unit="%" />
            </div>

            {/* Cell temps strip */}
            {live?.cellTemperatures && (
              <div className="cell-temp-strip">
                <div className="section-title"><span className="title-accent">◈</span> Temperature Sensors</div>
                <div className="temp-row">
                  {live.cellTemperatures.map((t, i) => {
                    const c = t > 45 ? '#ff3b30' : t > 35 ? '#ff9f0a' : '#00e5a0';
                    return (
                      <div key={i} className="temp-chip" style={{ borderColor: c + '66', color: c }}>
                        <div className="temp-chip-label">T{i + 1}</div>
                        <div className="temp-chip-value">{fmt(t, 1)}°</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── CONFIGURATION ── */}
        {tab === 'config' && config && (
          <div className="config-tab">
            <div className="config-grid">
              {/* Static params */}
              <div className="config-section">
                <div className="section-title"><span className="title-accent">◈</span> Physical Parameters</div>
                <div className="info-rows">
                  <div className="info-row"><span>Cells in Series</span><span className="info-val mono">{config.cellsInSeries}</span></div>
                  <div className="info-row"><span>Length</span><span className="info-val mono">{config.dimensions.length}</span></div>
                  <div className="info-row"><span>Width</span><span className="info-val mono">{config.dimensions.width}</span></div>
                  <div className="info-row"><span>Height</span><span className="info-val mono">{config.dimensions.height}</span></div>
                  <div className="info-row"><span>External Temp Sensor</span><span className="info-val mono">{config.externalTemperatureSensor}</span></div>
                </div>
              </div>

              {/* Communication */}
              <div className="config-section">
                <div className="section-title"><span className="title-accent">◈</span> Communication Interfaces</div>
                <div className="iface-list">
                  {config.communicationInterfaces.map((iface, i) => (
                    <div key={i} className="iface-chip">
                      <span className="iface-dot" />
                      {iface}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Specification tables */}
            <div className="tables-grid">
              <ParamTable
                label="Total Voltage"
                min={config.totalVoltage.min}
                max={config.totalVoltage.max}
                nominal={config.totalVoltage.nominal}
                unit={config.totalVoltage.unit}
              />
              <ParamTable
                label="Balancing Current"
                min={config.balancingCurrent.min}
                max={config.balancingCurrent.max}
                nominal={config.balancingCurrent.nominal}
                unit={config.balancingCurrent.unit}
              />
              <ParamTable
                label="Operating Temperature"
                min={config.operatingTemperature.min}
                max={config.operatingTemperature.max}
                nominal={config.operatingTemperature.nominal}
                unit={config.operatingTemperature.unit}
              />
            </div>
          </div>
        )}

        {/* ── CELL MAP ── */}
        {tab === 'cells' && <CellVoltageGrid cellVoltages={live?.cellVoltages} />}

        {/* ── FAULTS ── */}
        {tab === 'faults' && <FaultPanel faults={live?.faults} />}

        {/* ── TRENDS ── */}
        {tab === 'trends' && (
          <div className="trends-tab">
            <div className="section-title"><span className="title-accent">◈</span> Live Trends (last {history.length} samples)</div>
            <div className="trends-grid">
              <MiniChart data={history} dataKey="voltage" color="#00e5a0" label="Voltage" unit="V" height={120} />
              <MiniChart data={history} dataKey="current" color="#0a84ff" label="Current" unit="A" height={120} />
              <MiniChart data={history} dataKey="temperature" color="#ff9f0a" label="Temperature" unit="°C" height={120} />
              <MiniChart data={history} dataKey="soc" color="#bf5af2" label="State of Charge" unit="%" height={120} />
              <MiniChart data={history} dataKey="power" color="#ff453a" label="Power" unit="kW" height={120} />
              <MiniChart data={history} dataKey="balancingCurrent" color="#30d158" label="Balancing Current" unit="mA" height={120} />
            </div>
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="footer">
        <span>Formula Student BMS Dashboard v1.0</span>
        <span className="footer-sep">|</span>
        <span>WebSocket: {connected ? '🟢 Connected' : '🔴 Disconnected'}</span>
        <span className="footer-sep">|</span>
        <span>Cells: {config?.cellsInSeries ?? '—'} S</span>
        <span className="footer-sep">|</span>
        <span>Active Faults: {activeFaultCount}</span>
      </footer>
    </div>
  );
}
