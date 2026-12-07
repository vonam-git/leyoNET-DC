// Service Worker (Plan v10 P1, Konzept Kap. 10): Spiel offline spielbar, Folgestart ohne Neuladen.
// Vorlage - der Build (vite.config.js, Plugin `offline`) setzt Version und Dateiliste ein und legt sw.js in dist ab.
// - Dateien mit Hash-Namen, Decoder, Icon: aus dem Cache (beim Installieren vorgeladen).
// - Seitenaufruf (index.html): erst Netz, offline die gespeicherte Seite.
// - /api/ (Klasse, Team, Verbund, Spielstaende auf dem Server): nie aus dem Cache.
const CACHE = 'leyonet-dc-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('leyonet-dc-') && k !== CACHE).map((k) => caches.delete(k)),
  )));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (req.mode === 'navigate') {
    if (!/\/(index\.html)?$/.test(url.pathname)) return; // admin.html usw. nur online
    e.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true, ignoreVary: true }).then((r) => r ?? Response.error())));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
