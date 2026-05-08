import { useState, useEffect, useRef, useCallback } from 'react';

const WS_URL = process.env.REACT_APP_WS_URL || 'ws://localhost:3001';
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001';

export function useBMSData() {
  const [config, setConfig] = useState(null);
  const [live, setLive] = useState(null);
  const [history, setHistory] = useState([]);
  const [connected, setConnected] = useState(false);
  const [latency, setLatency] = useState(null);
  const wsRef = useRef(null);
  const pingTimestampRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const MAX_HISTORY = 60;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    // Fetch config via REST on initial load
    fetch(`${API_URL}/api/config`)
      .then(r => r.json())
      .then(setConfig)
      .catch(console.error);

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      clearTimeout(reconnectTimerRef.current);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'config') setConfig(msg.data);
        if (msg.type === 'live') {
          setLive(msg.data);
          setHistory(prev => {
            const next = [...prev, msg.data];
            return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
          });
        }
        if (msg.type === 'pong' && pingTimestampRef.current) {
          setLatency(Date.now() - pingTimestampRef.current);
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      setConnected(false);
      reconnectTimerRef.current = setTimeout(connect, 2000);
    };

    ws.onerror = () => ws.close();
  }, []);

  useEffect(() => {
    connect();
    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        pingTimestampRef.current = Date.now();
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 5000);
    return () => {
      clearInterval(pingInterval);
      clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  return { config, live, history, connected, latency };
}
