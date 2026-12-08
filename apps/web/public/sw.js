// Service worker DPRINTING : accélère les visites suivantes et affiche une page claire hors connexion.
// Il ne garde jamais les appels /api ni /auth (commandes, comptes, paiements : toujours en direct).
const VERSION = 'dp-v2';
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.add('/')).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const OFFLINE = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors connexion</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f19;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px"><div><h1 style="font-size:22px">Pas de connexion</h1><p style="opacity:.75">Vérifiez votre internet puis réessayez. Votre design en cours est gardé sur cet appareil.</p><button onclick="location.reload()" style="margin-top:12px;padding:12px 22px;border:0;border-radius:999px;font-weight:700">Réessayer</button></div></body></html>';

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname === '/sw.js') return;

  // Pages : toujours la version la plus récente si on a du réseau, sinon la dernière gardée.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok && url.pathname === '/') { const copy = res.clone(); caches.open(SHELL).then(c => c.put('/', copy)); }
        return res;
      }).catch(async () => (await caches.match('/')) || new Response(OFFLINE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })),
    );
    return;
  }

  // Code du site (noms avec empreinte : ne changent jamais) : servi tout de suite depuis l'appareil.
  if (/^\/assets\//.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then(async cache => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Images et autres fichiers (peuvent être remplacés sous le même nom) : toujours la version à jour si on a du réseau,
  // sinon la dernière gardée.
  if (/^\/mockups\//.test(url.pathname) || /\.(png|webp|jpg|svg|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(STATIC).then(c => c.put(req, copy)); }
        return res;
      }).catch(async () => (await caches.match(req)) || Response.error()),
    );
  }
});
