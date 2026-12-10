/**
 * CineFlix PWA Service Worker
 * Caches app shell assets for snappy TV launches while ALWAYS bypassing
 * /api/ and /media/ video streams so HTTP 206 Byte-Range seeking and
 * large uploads go directly to your OpenWrt router untouched.
 */

const CACHE_NAME = 'm-series-tv-shell-v29';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/catalog.js',
  './js/local-library.js',
  './js/router-nas.js',
  './js/player.js',
  './js/app.js',
  './assets/images/logo.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept NAS API, router media streams, Range requests, or external video CDNs
  if (
    req.headers.has('range') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/media/') ||
    url.pathname.startsWith('/movies/') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
