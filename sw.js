const CACHE_VERSION = 'bristol-v120'
const STATIC_CACHE = CACHE_VERSION + '-static';
const PAGES_CACHE = CACHE_VERSION + '-pages';

// Slim precache — only what offline + first paint need. Full page lists made
// install slow and competed with the first navigation.
const CORE_ASSETS = [
  'offline.html',
  '01_main_portal.html',
  'manifest.json',
  'assets/css/main.css',
  'assets/css/polish.css',
  'assets/css/auth.css',
  'assets/css/auth-immersive.css',
  'assets/css/site-footer.css',
  'assets/js/config.js',
  'assets/js/auth-api.js',
  'assets/js/api.js',
  'assets/js/nav-config.js',
  'assets/js/components.js',
  'assets/js/sidebar.js',
  'assets/js/app.js',
  'assets/js/push.js',
  'assets/js/i18n.js',
  'assets/js/login.js',
  'assets/js/site-footer.js',
  'icon-192.png',
  'icon-512.png',
  'icon-180.png',
  'favicon.png',
  'assets/images/logo-mark.png',
  'assets/images/splash.webp',
  'assets/images/splash.jpg',
  'assets/images/login-hero.webp',
  'assets/images/login-hero.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(STATIC_CACHE)
      .then(c => c.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => !k.startsWith(CACHE_VERSION)).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ===== Web Push (VAPID) =====
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: 'LMS', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'LMS';
  const options = {
    body: data.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    vibrate: [100, 50, 100],
    data: { url: data.url || '/student-notifications.html', ...data },
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'LIVE_REFRESH', reason: 'push', url: options.data?.url });
        });
      }),
    ])
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/student-notifications.html';
  const target = new URL(raw, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      for (const client of list) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            try { await client.navigate(target); return; } catch (_) { /* fall through */ }
          }
          client.postMessage({ type: 'NAVIGATE', url: target });
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })
  );
});

function putInCache(cacheName, req, res) {
  if (res && res.status === 200 && res.type === 'basic') {
    const clone = res.clone();
    caches.open(cacheName).then(c => c.put(req, clone));
  }
  return res;
}

/** Stale-while-revalidate: instant from cache, refresh in background. */
function staleWhileRevalidate(req, cacheName) {
  return caches.match(req).then(cached => {
    const fetchPromise = fetch(req)
      .then(res => putInCache(cacheName, req, res))
      .catch(() => cached);
    return cached || fetchPromise;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Never touch API calls â€” always go straight to the network.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/test/')) return;

  // Page navigations: NETWORK-FIRST so deploys show up immediately.
  const isNavigation =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isNavigation) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.status === 200 && !res.redirected) {
            const clone = res.clone();
            caches.open(PAGES_CACHE).then(c => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then(c => c || caches.match('offline.html')))
    );
    return;
  }

  // Manifest: NETWORK-FIRST â€” name/icons must update for Add to Home Screen.
  if (url.pathname.endsWith('/manifest.json')) {
    e.respondWith(
      fetch(req)
        .then(res => putInCache(STATIC_CACHE, req, res))
        .catch(() => caches.match(req))
    );
    return;
  }

  // CSS / JS / images / fonts: cache-first with background refresh (fast repeat visits).
  // CACHE_VERSION bump on deploy clears stale shells.
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    /\.(css|js|png|svg|jpe?g|webp|ico|woff2?)$/i.test(url.pathname);

  if (isStaticAsset) {
    e.respondWith(staleWhileRevalidate(req, STATIC_CACHE));
    return;
  }

  e.respondWith(
    staleWhileRevalidate(req, PAGES_CACHE).catch(() => caches.match('offline.html'))
  );
});
