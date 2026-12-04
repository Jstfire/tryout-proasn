const CACHE_VERSION = '__CACHE_VERSION__';
const STATIC_CACHE = `proasn-pwa-static-${CACHE_VERSION}`;
const FONT_CACHE = 'proasn-pwa-fonts-v1';
const PRECACHE_URLS = __PRECACHE_URLS__;

const STATIC_EXT_RE = /\.(js|css|svg|png|webp|jpg|jpeg|ico|woff2?|webmanifest|json|txt)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('proasn-pwa-') && k !== STATIC_CACHE && k !== FONT_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Google Fonts: stale-while-revalidate
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const netPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Never intercept API or Service Worker endpoints in SW; apiFetch handles offline IndexedDB routing directly
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/AsesmenProASN/api/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // SPA navigation routes: network-first with cached shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(async (res) => {
          if (res && res.ok && !url.pathname.includes('/exam/')) {
            const cache = await caches.open(STATIC_CACHE);
            const targetKey = url.pathname === '/' ? '/' : '/AsesmenProASN';
            cache.put(req, res.clone()).catch(() => undefined);
            if (url.pathname === '/AsesmenProASN' || url.pathname === '/') {
              cache.put(targetKey, res.clone()).catch(() => undefined);
            }
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(STATIC_CACHE);
          return (
            (await cache.match(req)) ||
            (await cache.match(url.pathname)) ||
            (await cache.match('/AsesmenProASN')) ||
            (await cache.match('/')) ||
            (await caches.match(req)) ||
            new Response('Offline shell unavailable', { status: 503, statusText: 'Offline' })
          );
        })
    );
    return;
  }

  // Same-origin static assets: cache-first, fallback to network + populate cache
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/brand/') ||
    STATIC_EXT_RE.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const net = await fetch(req);
        if (net && net.ok) {
          cache.put(req, net.clone()).catch(() => undefined);
        }
        return net;
      })
    );
  }
});
