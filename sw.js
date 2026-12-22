// Keeps the app itself on the device so it opens with no internet. Change VERSION whenever any file changes.
const VERSION = 'my-journal-1';
const FILES = ['./', 'app.js', 'sync.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-512-full.png', 'kalam-400.woff2', 'kalam-700.woff2', 'kavivanar-tamil.woff2'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('my-journal-') && k !== VERSION).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
