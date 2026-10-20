'use client';

import { invalidateRequestCache } from '../auth/client-request-cache';

// Every mounted feature shares one authenticated SSE connection per browser tab.
// A lease owns its listeners, so unmounting a chat cannot close another chat.
let source: EventSource | null = null;
let leases = 0;

export function acquireRealtimeStream() {
  if (!source) {
    source = new EventSource('/api/v1/realtime/stream', { withCredentials: true });
    // Read/send mutations may race an earlier unread-count HTTP response.
    // Drop that pending cache entry before subscribers request fresh counts.
    source.addEventListener('unread_count.updated', () =>
      invalidateRequestCache('unread:messages'),
    );
    source.addEventListener('open', () => invalidateRequestCache('unread:messages'));
  }
  const current = source;
  leases++;
  const listeners: Array<[string, EventListener]> = [];
  let closed = false;
  return {
    addEventListener(type: string, listener: EventListener) {
      if (closed) return;
      listeners.push([type, listener]);
      current.addEventListener(type, listener);
    },
    close() {
      if (closed) return;
      closed = true;
      for (const [type, listener] of listeners) current.removeEventListener(type, listener);
      if (--leases === 0) {
        current.close();
        source = null;
      }
    },
  };
}
