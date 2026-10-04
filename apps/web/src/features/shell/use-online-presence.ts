'use client';
import { useEffect } from 'react';

export function OnlinePresence() {
  useOnlinePresence(true);
  return null;
}

export function useOnlinePresence(authenticated: boolean) {
  useEffect(() => {
    if (!authenticated) return;
    // A fresh identifier for each mounted tab prevents a new visit from claiming
    // time since a previous tab closed. The server merges concurrent intervals.
    let tabId = crypto.randomUUID();
    const heartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      void fetch('/api/v1/realtime/presence', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tabId }),
      }).catch(() => undefined);
    };
    const visibility = () => {
      tabId = crypto.randomUUID();
      heartbeat();
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 30_000);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [authenticated]);
}
