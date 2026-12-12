// FVT VoiceGraph service worker (v0.7.1): its own cache, only for files of /voicegraph/ — never touches FVT VoxView
const CACHE = 'fvt-voicegraph-v0.7.1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const ks = await caches.keys(), old = ks.filter(k => k.startsWith('fvt-voicegraph-') && k !== CACHE); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (old.length) { const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => { try { c.navigate(c.url); } catch (x) {} }); }
})()); });
const base = () => new URL('./', self.registration.scope).pathname;
const check = r => fetch(r, { cache: 'no-cache' });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(base())) return;
  const home = u.pathname === base() || u.pathname === base() + 'index.html';
  if (r.mode === 'navigate' || home || u.pathname.endsWith('.webmanifest')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), saved = (await c.match(r, { ignoreSearch: true })) || (home || r.mode === 'navigate' ? await c.match('./index.html') : undefined);
      const net = check(r).then(async n => { if (n.ok) { await c.put(r, n.clone()); if (home) { await c.put('./', n.clone()); await c.put('./index.html', n.clone()); } } return n; });
      if (!saved) return net.catch(() => Response.error());
      const quick = new Promise(res => setTimeout(() => res(null), 1500));
      try { const n = await Promise.race([net, quick]); if (n && n.ok) return n; } catch (x) {}
      try { e.waitUntil(net.catch(() => {})); } catch (x) {} return saved;
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; }).catch(() => hit); return hit || net; }));
});
