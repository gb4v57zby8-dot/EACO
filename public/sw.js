// Service worker di Lavagna Cantieri.
// Strategia "prima la rete": i dati sono sempre aggiornati; se in cantiere manca il segnale
// si mostra l'ultima versione scaricata (in sola consultazione).
const CACHE = 'lavagna-v3';
const BASE = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'vendor/supabase-2.120.1.js', 'manifest.webmanifest', 'icone/icona.svg', 'icone/icona-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(chiavi => Promise.all(chiavi.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then(r => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }))
  );
});
