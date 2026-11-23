// Service worker: makes the app installable, shows an offline page when a
// navigation fails, and serves the build's static files (JS/CSS/fonts under
// /_next/static, icons) cache-first. Those URLs carry a content hash and never
// change, so a cached copy is always correct; iOS in particular drops a PWA's
// HTTP cache often, and this keeps cold starts from re-downloading the app.
// App data and pages are never cached, so authenticated content can't go
// stale or leak between sessions.
const SHELL_CACHE = 'protokolle-shell-v1';
const STATIC_CACHE = 'protokolle-static-v1';
const OFFLINE_URL = '/offline.html';
// Old hashed chunks pile up across deploys; keep the newest ones only.
const STATIC_MAX_ENTRIES = 150;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png']))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = [SHELL_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Google Fonts: the stylesheet URL is fixed and the font files are
// immutable, so both can be served from the cache as well.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const isStaticAsset = (url) =>
  (url.origin === self.location.origin &&
    (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/'))) ||
  FONT_HOSTS.includes(url.hostname);

async function trimStaticCache(cache) {
  const keys = await cache.keys();
  // cache.keys() returns entries in insertion order: oldest first.
  await Promise.all(
    keys.slice(0, Math.max(0, keys.length - STATIC_MAX_ENTRIES)).map((k) => cache.delete(k))
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // The font stylesheet is fetched without CORS, so its response is opaque
  // (status 0) — still a valid response to cache.
  if (response.ok || response.type === 'opaque') {
    cache
      .put(request, response.clone())
      .then(() => trimStaticCache(cache))
      .catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (isStaticAsset(new URL(request.url))) {
    event.respondWith(cacheFirst(request));
  }
});
