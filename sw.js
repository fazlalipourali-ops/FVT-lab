// FVT VoxView service worker (v2.8.1): opens fast from the saved copy, asks the site only "is there a newer file?"
const CACHE = 'fvt-voxview-v2.7.2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const ks = await caches.keys(), old = ks.filter(k => k !== CACHE); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.length) { const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => { try { c.navigate(c.url); } catch (x) {} }); }
})()); });
/* 'no-cache' = a small conditional request (ETag): if nothing changed the site answers "304, same file" and nothing big is downloaded */
const check = r => fetch(r, { cache: 'no-cache' });
const isPage = (r, u) => r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('config.json') || u.pathname.endsWith('.webmanifest');
async function savePage(c, r, u, n) { await c.put(r, n.clone()); if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) { await c.put('./', n.clone()); await c.put('./index.html', n.clone()); } }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (isPage(r, u)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), saved = (await c.match(r, { ignoreSearch: true })) || (await c.match('./index.html'));
      const net = check(r).then(async n => { if (n.ok) await savePage(c, r, u, n); return n; });
      if (!saved) return net.catch(() => Response.error());
      /* the newest file when the answer comes within 1.5 s; otherwise open the saved copy now and keep the new one for next time */
      const quick = new Promise(res => setTimeout(() => res(null), 1500));
      try { const n = await Promise.race([net, quick]); if (n && n.ok) return n; } catch (x) {}
      try { e.waitUntil(net.catch(() => {})); } catch (x) {} return saved;
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; }).catch(() => hit); return hit || net; }));
});
