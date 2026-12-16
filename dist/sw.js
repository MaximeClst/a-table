// À table : fonctionnement hors connexion. Réseau d'abord, cache en secours.
const CACHE = 'atable-20261216-b';
const SHELL = ['/', '/style.css?v=20261216-b', '/app.js?v=20261216-b', '/planner.js?v=20261216-b', '/planner-elodie.js?v=20261216-b', '/data.json?v=20261216-b',
  '/data-maxime.json?v=20261216-b', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok && !req.url.includes('/downloads/')) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
    }
    return res;
  }).catch(() => caches.match(req).then(hit => hit || caches.match(req, {ignoreSearch: true}))
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
