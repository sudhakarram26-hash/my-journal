// Keeps the app itself on the device so it opens with no internet. Change VERSION whenever any file changes.
const VERSION = 'my-journal-3';
const FILES = ['./', 'app.js', 'sync.js', 'look.js', 'lock.js', 'ink.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-512-full.png', 'kalam-400.woff2', 'kalam-700.woff2', 'kavivanar-tamil.woff2', 'caveat-400.woff2', 'caveat-700.woff2', 'patrick-hand.woff2', 'courier-prime-400.woff2', 'courier-prime-700.woff2', 'lora-400.woff2', 'lora-700.woff2', 'mukta-400.woff2', 'mukta-700.woff2', 'mukta-tamil-400.woff2', 'mukta-tamil-700.woff2'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('my-journal-') && k !== VERSION).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request.mode === 'navigate' && !/\.html$/.test(u.pathname) ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
