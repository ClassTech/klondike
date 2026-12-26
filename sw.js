/* Stores the whole game on the device. Change VERSION here and in index.html whenever any file changes, or phones keep the old copy. */
const VERSION = 'klondike-6';
const FILES = ['./', 'engine.js', 'solver.js', 'worker.js', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']
  .concat(...['J', 'Q', 'K'].map(r => ['S', 'H', 'C', 'D'].map(s => 'cards/' + r + s + '.webp')));
/* Every file is asked for under an address unique to this version, so no server or browser can answer with an older copy.
   If the page that arrives is not this version, the install fails and the phone tries again later. */
async function install() {
  const got = await Promise.all(FILES.map(async f => {
    const res = await fetch(f + '?' + VERSION, { cache: 'no-store' });
    if (!res.ok) throw new Error(f + ' ' + res.status);
    if (f === './' && !(await res.clone().text()).includes("VERSION='" + VERSION + "'")) throw new Error('old page');
    return [f, res];
  }));
  const c = await caches.open(VERSION);
  await Promise.all(got.map(([f, res]) => c.put(f, res)));
  await skipWaiting();
}
addEventListener('install', e => e.waitUntil(install()));
addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('klondike-') && k !== VERSION).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request)).then(hit => hit || fetch(e.request)));
});
