# Formula Student BMS Dashboard

A real-time Battery Management System dashboard for Formula Student race cars. Built with React + Node.js + WebSocket.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                         │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌─────────────────┐ │
│  │Overview │  │Config Tab│  │Cell Map  │  │Faults & Trends  │ │
│  └─────────┘  └──────────┘  └──────────┘  └─────────────────┘ │
│                         useBMSData hook                         │
│                      REST + WebSocket                           │
└──────────────────────────┬──────────────────────────────────────┘
                           │ ws://localhost:3001
                           │ http://localhost:3001/api/*
┌──────────────────────────▼──────────────────────────────────────┐
│                     BACKEND (Node.js / Express)                 │
│  ┌──────────────────┐   ┌──────────────────────────────────┐   │
│  │  REST Endpoints  │   │     WebSocket Server             │   │
│  │  GET /api/config │   │  Broadcasts live data every 500ms│   │
│  │  GET /api/live   │   │  Handles ping/pong latency test  │   │
│  │  GET /api/health │   └──────────────────────────────────┘   │
│  └──────────────────┘                                           │
│                  BMS Data Simulator / Real BMS Driver           │
└─────────────────────────────────────────────────────────────────┘
```

---

## Quick Start

### Prerequisites
- Node.js v18+
- npm v9+

### Install & Run

```bash
# 1. Install all dependencies
npm run install:all

# 2. Start both backend and frontend
npm start
```

Or run them separately:

```bash
# Terminal 1 - Backend (port 3001)
npm run start:backend

# Terminal 2 - Frontend (port 3000)
npm run start:frontend
```

Open your browser at **http://localhost:3000**

---

## Connecting a Real BMS

The backend's `generateLiveData()` function in `backend/server.js` is the **data source layer**. To connect a real BMS:

### Option A: CAN Bus (recommended for Formula Student)
```bash
npm install socketcan
```
```js
// In backend/server.js, replace generateLiveData() calls with:
const can = require('socketcan');
const channel = can.createRawChannel('can0', true);

channel.addListener('onMessage', (msg) => {
  // Parse CAN frame per your BMS protocol
  // Map to the live data schema below
});
channel.start();
```

### Option B: Serial / RS485
```bash
npm install serialport
```
```js
const { SerialPort } = require('serialport');
const port = new SerialPort({ path: '/dev/ttyUSB0', baudRate: 115200 });
```

### Live Data Schema (what the frontend expects)
```js
{
  timestamp: Number,          // Unix ms
  voltage: Number,            // V
  current: Number,            // A
  soc: Number,                // 0–100 %
  temperature: Number,        // °C
  cellTemperatures: Number[], // array of sensor readings
  cellVoltages: Number[],     // one per cell in series
  faults: {                   // all boolean
    "Over voltage": Boolean,
    "Under voltage": Boolean,
    // ... (see full list in server.js)
  },
  balancingActive: Boolean,
  balancingCurrent: Number,   // mA
  insulation: Number,         // kΩ
  power: Number,              // kW
  energyRemaining: Number,    // kWh
}
```

---

## Features

| Feature | Details |
|---|---|
| **Overview** | Gauges for voltage, current, temperature, power · SoC bar · 8 metric cards · cell temperature chips |
| **Configuration** | Static BMS params (cells, dimensions, interfaces) · Spec tables for voltage / balancing current / temperature |
| **Cell Map** | All 96 cells rendered as colour-coded tiles (green→orange→red by deviation) |
| **Faults** | All 30 fault/status flags rendered as live badges with colour coding |
| **Trends** | Real-time 60-sample area charts for voltage, current, temperature, SoC, power, balancing current |
| **WebSocket** | 500 ms live push, ping/pong latency display, auto-reconnect |

---

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | Backend port |
| `REACT_APP_WS_URL` | `ws://localhost:3001` | WebSocket URL for frontend |
| `REACT_APP_API_URL` | `http://localhost:3001` | REST API URL for frontend |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Recharts, CSS Variables |
| Backend | Node.js, Express 4, ws (WebSocket) |
| Fonts | Orbitron (display), Share Tech Mono, Inter |
| Data transport | WebSocket (live) + REST (config) |
