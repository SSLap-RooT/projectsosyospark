/* SosyoSpark Phase 03/04 — shell-only service worker */
/* eslint-disable no-restricted-globals */
const SW_VERSION = 'sosyospark-shell-v2';
const SHELL_CACHE = `shell-${SW_VERSION}`;

const PRECACHE_URLS = [
  '/offline',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
];

function isApiRequest(url) {
  return url.pathname.startsWith('/api/');
}

function isUnsafeToCache(request, url) {
  if (request.method !== 'GET') return true;
  if (isApiRequest(url)) return true;
  if (request.headers.has('Authorization')) return true;
  if (request.credentials === 'include' && url.pathname.startsWith('/api/')) return true;
  // Never cache authenticated product data paths (future-proof denylist)
  // Auth HTML navigations are network-first below and not written to Cache Storage.
  // Denylist prefixes for private product paths + auth entrypoints:
  // /giris /kayit /profil /login /register /profile /anmelden /registrieren
  const denyPrefixes = [
    '/api/',
    '/admin',
    '/yonetim/finans',
    '/cuzdan',
    '/kuruluslarim',
    '/finance',
    '/wallet',
    '/payments',
    '/payment-intents',
    '/bank-transfer',
    '/eft',
    '/payments',
    '/qr/',
    '/documents/',
    '/giris',
    '/kayit',
    '/profil',
    '/login',
    '/register',
    '/profile',
    '/anmelden',
    '/registrieren',
    '/ayarlar',
    '/settings',
    '/einstellungen',
    '/onboarding',
  ];
  return denyPrefixes.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('shell-') && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (isUnsafeToCache(request, url) || isApiRequest(url)) {
    // Network only for API and private paths — never write to Cache Storage
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const offline = await cache.match('/offline');
          return offline || Response.error();
        }),
    );
    return;
  }

  // Safe static assets: cache-first for precached shell assets only
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) {
        return cached;
      }

      try {
        const response = await fetch(request);
        if (response.ok && request.method === 'GET' && PRECACHE_URLS.includes(url.pathname)) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return Response.error();
      }
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_USER_CACHE') {
    // Phase 04+: no user-scoped caches yet
  }
});
