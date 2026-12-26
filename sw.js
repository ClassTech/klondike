/* Stores the whole game on the device. Change VERSION whenever any file changes, or phones keep the old copy. */
const VERSION = 'klondike-3';
const FILES = ['./', 'engine.js', 'solver.js', 'worker.js', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']
  .concat(...['J', 'Q', 'K'].map(r => ['S', 'H', 'C', 'D'].map(s => 'cards/' + r + s + '.webp')));
addEventListener('install', e => e.waitUntil(caches.open(VERSION)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('klondike-') && k !== VERSION).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request)).then(hit => hit || fetch(e.request)));
});
