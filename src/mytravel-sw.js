/* MyTravel Offline-Resilient Service Worker (Visit Malaysia 2026) */
const CACHE_NAME = 'mytravel-vm2026-v1';
const CORE_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/assets/mytravel/firestore-seed.json',
  '/assets/mytravel/tourism-malaysia-logo.png',
  '/assets/mytravel/wira-wave.png',
  '/assets/mytravel/wira-walk.png',
  '/assets/mytravel/manja-cheer.png',
  '/assets/mytravel/manja-guide.png',
  '/assets/icon/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_PRECACHE_URLS))
      .catch(() => Promise.resolve())
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('mytravel-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin Firebase, Google Auth, or live GTFS endpoints
  if (url.origin !== self.location.origin) return;

  // SPA navigation: network-first with cached index.html fallback when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Same-origin bundled assets, seed JSON, JS/CSS chunks: stale-while-revalidate
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/svg/') ||
    /\.(js|css|json|png|jpg|jpeg|webp|svg|woff2?)$/i.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response.ok) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        }),
      ),
    );
  }
});
