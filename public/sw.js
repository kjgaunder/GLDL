// GLDL service worker (Dec 2026): makes the site installable, opens quickly and offline from a saved copy, and shows
// phone alerts. It only ever saves the site's own files: Sleeper, ESPN and the league database always go to the network.
const VERSION = 'gldl-3'; // 3: app icons in each wall colour (Dec 24, 2026), so phones drop the saved old ones
const SHELL = `${VERSION}-shell`;
const FILES = `${VERSION}-files`;
const MAX_FILES = 160;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './manifest.webmanifest', './shield.svg', './icons/icon-192.png', './icons/badge-72.png'])).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(VERSION)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function keep(cacheName, req, res) {
  try {
    const c = await caches.open(cacheName);
    await c.put(req, res);
    if (cacheName === FILES) { const keys = await c.keys(); for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await c.delete(k); }
  } catch { /* storage full or blocked: carry on without saving */ }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // other sites are never touched
  // pages: always the newest from the network; the saved copy only when offline
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then((res) => { if (res.ok) void keep(SHELL, './', res.clone()); return res; })
      .catch(async () => (await caches.match('./')) || Response.error()));
    return;
  }
  // built files have the version in their names, so a saved copy is always right
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) void keep(FILES, req, res.clone()); return res; })));
  }
});

// Phone alerts (Web Push), sent by the league's alert sender in Supabase.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'GLDL', {
    body: d.body || '', icon: './icons/icon-192.png', badge: './icons/badge-72.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(`./#${path.startsWith('/') ? path : `/${path}`}`, self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin !== self.location.origin) continue;
      try { await w.focus(); if ('navigate' in w) await w.navigate(target); return; } catch { /* try the next window */ }
    }
    await self.clients.openWindow(target);
  })());
});
