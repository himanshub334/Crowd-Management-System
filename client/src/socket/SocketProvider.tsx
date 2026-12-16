import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../auth/AuthContext';
import { api } from '../api/endpoints';
import { SOCKET_URL } from '../api/http';
import type { AlertEvent, LiveOccupancyEvent } from '../api/types';

interface LiveState {
  connected: boolean;
  liveBySite: Record<string, LiveOccupancyEvent>;
  alerts: AlertEvent[]; // newest first, all sites — filter by siteId in the consumer
}
const empty: LiveState = { connected: false, liveBySite: {}, alerts: [] };
const Ctx = createContext<LiveState>(empty);
const MAX_ALERTS = 120;
const POLL_MS = 4000;
const FORCE_POLL = import.meta.env.VITE_REALTIME === 'poll';

// Live data: Socket.IO when the backend supports it, otherwise (e.g. serverless hosting)
// automatic fallback to polling GET /api/live. Components don't care which one is active.
export function SocketProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [state, setState] = useState<LiveState>(empty);

  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let socket: ReturnType<typeof io> | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ctrl: AbortController | undefined;

    const addAlert = (a: AlertEvent) =>
      setState((s) => (s.alerts.some((x) => x.id === a.id) ? s : { ...s, alerts: [a, ...s.alerts].slice(0, MAX_ALERTS) }));
    const setLive = (l: LiveOccupancyEvent) =>
      setState((s) => ({ ...s, liveBySite: { ...s.liveBySite, [l.siteId]: l } }));

    function startPolling() {
      let seq: number | undefined;
      const poll = async () => {
        ctrl = new AbortController();
        try {
          const r = await api.live(seq, ctrl.signal);
          if (stopped) return;
          seq = r.seq;
          setState((s) => {
            const liveBySite = { ...s.liveBySite };
            r.live.forEach((l) => { liveBySite[l.siteId] = l; });
            const known = new Set(s.alerts.map((a) => a.id));
            const fresh = r.alerts.filter((a) => !known.has(a.id)).reverse();
            return { connected: true, liveBySite, alerts: [...fresh, ...s.alerts].slice(0, MAX_ALERTS) };
          });
        } catch (e) {
          if ((e as Error).name !== 'AbortError') setState((s) => ({ ...s, connected: false }));
        }
        if (!stopped) timer = setTimeout(poll, POLL_MS);
      };
      poll();
    }

    if (FORCE_POLL) {
      startPolling();
    } else {
      socket = io(SOCKET_URL, { transports: ['websocket'], auth: { token }, reconnectionAttempts: 2, timeout: 5000 });
      socket.on('connect', () => setState((s) => ({ ...s, connected: true })));
      socket.on('disconnect', () => setState((s) => ({ ...s, connected: false })));
      socket.on('live_occupancy', setLive);
      socket.on('alert', addAlert);
      socket.io.on('reconnect_failed', () => { socket?.close(); socket = null; if (!stopped) startPolling(); });
      socket.on('connect_error', () => { if (!socket?.active) { socket?.close(); socket = null; if (!stopped) startPolling(); } });
    }

    return () => { stopped = true; socket?.close(); clearTimeout(timer); ctrl?.abort(); setState(empty); };
  }, [token]);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useLive = () => useContext(Ctx);
