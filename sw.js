// FVT VoxView service worker (v2.7.2): always the newest version when online, the saved copy when offline
const CACHE = 'fvt-voxview-v2.7.2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const ks = await caches.keys(), old = ks.filter(k => k !== CACHE); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.length) { const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => { try { c.navigate(c.url); } catch (x) {} }); } /* upgrading from an older version: reload open pages once */
})()); });
const fresh = (req, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('slow')), ms); fetch(req, { cache: 'no-store' }).then(r => { clearTimeout(t); res(r); }, e => { clearTimeout(t); rej(e); }); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const page = r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('config.json') || u.pathname.endsWith('.webmanifest');
  if (page) { /* network first: the newest index.html every time there is internet */
    e.respondWith((async () => { const c = await caches.open(CACHE);
      try { const n = await fresh(r, 8000); if (n.ok) { await c.put(r, n.clone()); if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) { await c.put('./', n.clone()); await c.put('./index.html', n.clone()); } } return n; }
      catch (x) { return (await c.match(r, { ignoreSearch: true })) || (await c.match('./index.html')) || Response.error(); } })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; }).catch(() => hit); return hit || net; }));
});
