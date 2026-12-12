import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { sessionResponseSchema } from '@sosyospark/contracts';
import { nativeFetch } from './native-fetch';
import { api } from './runtime';
import { useApp } from './app-context';
import { splitRealtimeEvents } from './realtime-events';

export function NativeRealtime({ invalidate }: { invalidate: () => void }) {
  const { user, updateUser } = useApp(),
    callback = useRef(invalidate);
  callback.current = invalidate;
  useEffect(() => {
    let disposed = false,
      generation = 0,
      reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let controller: AbortController | undefined,
      reconnect: ReturnType<typeof setTimeout> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined,
      failures = 0;
    const tabId = Crypto.randomUUID();
    const refreshAccess = async () => {
      try {
        const result = await api('/api/v1/auth/session', {}, sessionResponseSchema.parse);
        if (!disposed && result.user.id === user.id) updateUser(result.user);
      } catch {
        /* Session expiry is handled by the transport. */
      }
    };
    const heartbeat = () => {
      if (AppState.currentState === 'active')
        void api('/api/v1/realtime/presence', { method: 'POST', body: { tabId } }).catch(() => {});
    };
    const stop = () => {
      generation++;
      controller?.abort();
      void reader?.cancel().catch(() => {});
      reader = undefined;
      if (reconnect) clearTimeout(reconnect);
    };
    const connect = async () => {
      if (disposed || AppState.currentState !== 'active' || !user.hasLocation) return;
      const current = ++generation;
      const request = new AbortController();
      controller = request;
      try {
        const response = await nativeFetch('/api/v1/realtime/stream', {
          signal: request.signal,
          headers: { Accept: 'text/event-stream' },
        });
        if (disposed || current !== generation) {
          await response.body?.cancel();
          return;
        }
        if (
          !response.ok ||
          !response.body ||
          !response.headers.get('content-type')?.includes('text/event-stream')
        )
          throw new Error('STREAM_UNAVAILABLE');
        const stream = response.body.getReader();
        reader = stream;
        failures = 0;
        const decoder = new TextDecoder();
        let remainder = '';
        while (!disposed && current === generation) {
          const chunk = await stream.read();
          if (chunk.done) break;
          const frame = splitRealtimeEvents(
            remainder,
            decoder.decode(chunk.value, { stream: true }),
          );
          remainder = frame.remainder;
          if (frame.events.length && !debounce)
            debounce = setTimeout(() => {
              debounce = undefined;
              if (!disposed && current === generation) callback.current();
            }, 250);
          if (
            frame.events.some((name) =>
              ['notification.created', 'notification.unread_count_invalidated'].includes(name),
            )
          )
            void refreshAccess();
        }
      } catch {
        /* Reconnect with backoff; no session or event data is logged. */
      } finally {
        request.abort();
        if (!disposed && current === generation && AppState.currentState === 'active')
          reconnect = setTimeout(
            () => void connect(),
            Math.min(30000, 1000 * 2 ** Math.min(failures++, 5)),
          );
      }
    };
    void connect();
    heartbeat();
    const timer = setInterval(heartbeat, 30000);
    const listener = AppState.addEventListener('change', (state) => {
      stop();
      if (state === 'active') {
        callback.current();
        heartbeat();
        void refreshAccess();
        void connect();
      }
    });
    return () => {
      disposed = true;
      stop();
      clearInterval(timer);
      if (debounce) clearTimeout(debounce);
      listener.remove();
    };
  }, [user.id, user.hasLocation, updateUser]);
  return null;
}
