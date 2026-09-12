'use client';

import { useEffect } from 'react';

/**
 * Registers the shell service worker in production.
 * In development, unregisters any existing SW to avoid stale caches.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    const isProd = process.env.NODE_ENV === 'production';

    async function sync() {
      try {
        if (!isProd) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((reg) => reg.unregister()));
          return;
        }

        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      } catch {
        // SW failures must never block app boot.
      }
    }

    void sync();
  }, []);

  return null;
}
