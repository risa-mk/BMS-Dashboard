const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// ─── BMS Static Configuration ───────────────────────────────────────────────
const BMS_CONFIG = {
  cellsInSeries: 96,
  externalTemperatureSensor: "NTC 10kΩ @ 25°C",
  communicationInterfaces: ["CAN 2.0B (500 kbps)", "RS485", "I²C"],
  dimensions: { length: "420 mm", width: "280 mm", height: "85 mm" },
  totalVoltage: { min: 280.0, max: 403.2, nominal: 360.0, unit: "V" },
  balancingCurrent: { min: 0.0, max: 150.0, nominal: 80.0, unit: "mA" },
  operatingTemperature: { min: -20, max: 60, nominal: 25, unit: "°C" },
};

// ─── Live Data Simulation ────────────────────────────────────────────────────
function generateLiveData() {
  const now = Date.now();
  const sineWave = (f, a, o) => Math.sin(now / 1000 * f) * a + o;

  const voltage = parseFloat((sineWave(0.05, 20, 360) + (Math.random() - 0.5) * 2).toFixed(2));
  const current = parseFloat((sineWave(0.03, 15, 40) + (Math.random() - 0.5) * 1).toFixed(2));
  const soc = parseFloat(Math.max(5, Math.min(100, sineWave(0.01, 20, 65) + (Math.random()-0.5)*2)).toFixed(1));
  const temp = parseFloat((sineWave(0.02, 5, 30) + (Math.random() - 0.5) * 0.5).toFixed(1));
  const cellTemps = Array.from({ length: 8 }, () => parseFloat((temp + (Math.random() - 0.5) * 4).toFixed(1)));
  const cellVoltages = Array.from({ length: BMS_CONFIG.cellsInSeries }, () =>
    parseFloat(((voltage / BMS_CONFIG.cellsInSeries) + (Math.random() - 0.5) * 0.05).toFixed(3))
  );

  // Determine faults (probabilistic + threshold based)
  const faults = {};
  const FAULT_NAMES = [
    "Over voltage","Under voltage","Over temperature","Under temperature",
    "Over current","Short circuit","Battery parameter time out","Board values time out",
    "Current sensor time out","FSB unavailable","Open connection","PDU failure",
    "PDU over temperature","Encryption","PDU Lock","BMS authenticate",
    "Data corrupted","Precharge failure","Interlock error","Variable Type Mismatch",
    "Insulation Monitoring Error","Safety Fuse Triggered Error","Association Error",
    "MSD Error","High Humidity Error","Cell Temperature Imbalance Error",
    "Low SoC Indication 1","Low SoC Indication 2","High SoC Indication",
    "Atleast One Battery Connected(C/D)"
  ];

  FAULT_NAMES.forEach(fault => { faults[fault] = false; });

  // Threshold-based faults
  if (voltage > BMS_CONFIG.totalVoltage.max) faults["Over voltage"] = true;
  if (voltage < BMS_CONFIG.totalVoltage.min) faults["Under voltage"] = true;
  if (temp > BMS_CONFIG.operatingTemperature.max) faults["Over temperature"] = true;
  if (temp < BMS_CONFIG.operatingTemperature.min) faults["Under temperature"] = true;
  if (Math.abs(current) > 120) faults["Over current"] = true;
  if (soc < 15) faults["Low SoC Indication 1"] = true;
  if (soc < 8) faults["Low SoC Indication 2"] = true;
  if (soc > 90) faults["High SoC Indication"] = true;
  faults["Atleast One Battery Connected(C/D)"] = true;

  const maxCellTemp = Math.max(...cellTemps);
  const minCellTemp = Math.min(...cellTemps);
  if (maxCellTemp - minCellTemp > 5) faults["Cell Temperature Imbalance Error"] = true;

  // Occasional random faults (rare)
  const rareFaults = ["PDU failure","Short circuit","Insulation Monitoring Error","MSD Error"];
  rareFaults.forEach(f => {
    if (Math.random() < 0.002) faults[f] = true;
  });

  return {
    timestamp: now,
    voltage,
    current,
    soc,
    temperature: temp,
    cellTemperatures: cellTemps,
    cellVoltages,
    faults,
    balancingActive: Math.random() > 0.5,
    balancingCurrent: parseFloat((Math.random() * 150).toFixed(1)),
    insulation: parseFloat((Math.random() * 500 + 500).toFixed(0)),
    power: parseFloat((voltage * current / 1000).toFixed(2)),
    energyRemaining: parseFloat(((soc / 100) * 6.5).toFixed(2)),
  };
}

// ─── REST Endpoints ──────────────────────────────────────────────────────────
app.get('/api/config', (req, res) => {
  res.json(BMS_CONFIG);
});

app.get('/api/live', (req, res) => {
  res.json(generateLiveData());
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), connections: wss.clients.size });
});

// ─── WebSocket Broadcast ─────────────────────────────────────────────────────
let broadcastInterval = null;

wss.on('connection', (ws) => {
  console.log(`[WS] Client connected. Total: ${wss.clients.size}`);
  ws.send(JSON.stringify({ type: 'config', data: BMS_CONFIG }));
  ws.send(JSON.stringify({ type: 'live', data: generateLiveData() }));

  ws.on('message', (msg) => {
    try {
      const { type } = JSON.parse(msg);
      if (type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
    } catch (_) {}
  });

  ws.on('close', () => console.log(`[WS] Client disconnected. Total: ${wss.clients.size}`));
  ws.on('error', (err) => console.error('[WS] Error:', err.message));
});

function broadcast() {
  if (wss.clients.size === 0) return;
  const payload = JSON.stringify({ type: 'live', data: generateLiveData() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  });
}

broadcastInterval = setInterval(broadcast, 500);

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`BMS Backend running on http://localhost:${PORT}`);
  console.log(`WebSocket ready on ws://localhost:${PORT}`);
});
