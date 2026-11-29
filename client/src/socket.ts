import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '../../shared/types.ts';
import { storage } from './storage.ts';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** One shared connection. The host token (if any) is sent each time it (re)connects. */
export const socket: AppSocket = io({
  autoConnect: true,
  auth: (cb) => cb({ token: storage.get('hostToken') }),
});

// The server measures round-trip time to each phone; we just answer straight away.
socket.on('latency:ping', (ack) => ack());

type EventName = keyof ClientToServerEvents;
type AckOf<E extends EventName> = Parameters<ClientToServerEvents[E]> extends [...infer _A, (res: infer R) => void]
  ? R
  : never;
type ArgsOf<E extends EventName> = Parameters<ClientToServerEvents[E]> extends [...infer A, (res: Ack<any>) => void]
  ? A
  : never;

/** Emits an event and resolves with the server's { ok, ... } reply (or a connection error). */
export function request<E extends EventName>(event: E, ...args: ArgsOf<E>): Promise<AckOf<E>> {
  return new Promise((resolve) => {
    (socket.timeout(8000).emit as any)(event, ...args, (err: unknown, res: AckOf<E>) => {
      resolve(err ? ({ ok: false, error: 'No response from the server. Check your connection.' } as AckOf<E>) : res);
    });
  });
}

/** Reconnects so the server sees a newly saved host token. */
export function reconnectWithAuth() {
  socket.disconnect().connect();
}

export function useConnected(): boolean {
  const [connected, setConnected] = useState(socket.connected);
  useEffect(() => {
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    socket.on('connect', on);
    socket.on('disconnect', off);
    // On a slow phone the socket can connect between the first render and this effect;
    // re-read the real state so the banner can't get stuck on "Reconnecting".
    setConnected(socket.connected);
    return () => {
      socket.off('connect', on);
      socket.off('disconnect', off);
    };
  }, []);
  return connected;
}

/** Runs `fn` now if connected and again after every reconnect (to re-join rooms). */
export function useOnConnect(fn: () => void, deps: unknown[]) {
  useEffect(() => {
    if (socket.connected) fn();
    socket.on('connect', fn);
    return () => {
      socket.off('connect', fn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
