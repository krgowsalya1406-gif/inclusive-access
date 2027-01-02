/* Service worker: makes the app installable and usable offline.
   - App files: network first, cached copy when offline (so new deploys show up straight away).
   - Directory API (public data only): network first, cached copy when offline.
   - Login, saved items and the AI features are never cached. */
const VERSION = 'ia-v88';
const SHELL = ['/', '/styles.css', '/theme-init.js', '/app.js', '/tools.js', '/modules.js', '/formguardian.js', '/i18n-forms.js', '/i18n-captions.js','/life.js', '/activity.js', '/checker-meta.js', '/checker.js', '/i18n-checker.js', '/alerts.js', '/i18n-alerts.js', '/bridge-data.js', '/bridge.js', '/i18n-bridge.js', '/schemes.js', '/hubs.js', '/emergency.js', '/i18n-emergency.js', '/i18n-life.js', '/i18n-planner.js', '/planner.js', '/planner-sync.js', '/planner-routines.js', '/planner-cal.js', '/i18n-routes.js', '/routes.js', '/i18n-speech.js', '/i18n-notify.js', '/i18n-activity.js', '/i18n-reader.js', '/speech-ui.js', '/i18n.js', '/i18n-tools.js', '/i18n-modules.js', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'];
const API_WARM = ['/api/resources', '/api/resources/states'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    await Promise.all(API_WARM.map((u) => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, fallbackKey) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const exact = await cache.match(req);
    if (exact) return exact;
    const full = fallbackKey && (await cache.match(fallbackKey));
    if (!full) return Response.error();
    // Not cached for these exact filters: hand back the full list and tell the page to filter it itself
    const headers = new Headers(full.headers); headers.set('X-Offline-Fallback', '1');
    return new Response(await full.blob(), { status: 200, headers });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/resources')) {
    // Offline and this exact search was never cached: fall back to the full list
    const fallback = url.pathname === '/api/resources/states' ? '/api/resources/states' : '/api/resources';
    return e.respondWith(networkFirst(req, fallback));
  }
  if (url.pathname.startsWith('/api/')) return; // never cache accounts, saved items or AI answers
  e.respondWith(networkFirst(req, req.mode === 'navigate' ? '/' : null));
});
