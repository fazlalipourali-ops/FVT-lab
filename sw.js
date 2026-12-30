// FVT VoxView service worker (v2.11.1): opens fast from the saved copy, asks the site only "is there a newer file?"
// v2.11.1: handles only VoxView's own files — other apps on this site (e.g. /voicegraph/) are left alone and never saved as VoxView
const CACHE = 'fvt-voxview-v4.164';
/* v2.83: the face-tracking files (13 MB) live in their own cache that survives app updates — downloaded once */
const HEAVY = 'fvt-heavy-v1', HEAVYF = /^(art-face\.task|vision_bundle\.mjs|vision_wasm_internal\.(js|wasm)|face_landmarker\.task)$/;
/* v3.17: the big code and sound files (anatomy, articulation, piano, strings) live in a cache that survives app updates; a new ?v= is a new file, the old one is dropped; each use asks the site cheaply (ETag) whether it changed */
const CODE = 'fvt-code-v1', CODEF = /^((snd-(piano|strings)|anat(-head|-body)?|artic|vg3d|torso3d|own3d|glot3d|gate3d)\.js|(torso3d|glot3d|gate3d)\.task|own\/[\w-]+\.(task|jpg))$/; /* v3.27: + the torso 3D files */
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
/* v3.21 (Ali 2026-12-26 «بدون فیلتر شکن آپدیت نشد»): the server is abroad and the internet without VPN is slow and cuts out, so the new version is downloaded with patience (up to 3 tries, 90 s each). Only when the whole page has arrived does it replace the old one; if it fails, the old version keeps working and it tries again on the next check (never a half update) */
const getTry = async (u, n = 3) => { let err; for (let i = 0; i < n; i++) { const ac = new AbortController(), k = setTimeout(() => ac.abort(), 90e3); try { const r = await fetch(new Request(u, { cache: 'reload', signal: ac.signal })); if (r.ok) { await r.clone().arrayBuffer(); return r; } err = new Error('http ' + r.status); } catch (x) { err = x; } finally { clearTimeout(k); } await new Promise(z => setTimeout(z, 3000 * (i + 1))); } throw err; };
self.addEventListener('install', e => { e.waitUntil((async () => { const c = await caches.open(CACHE); const must = ['./', './index.html']; const pg = await getTry('./index.html'); await c.put('./index.html', pg.clone()); await c.put('./', pg); for (const u of CORE.filter(x => !must.includes(x))) { try { await c.put(u, await getTry(u, 2)); } catch (x) {} } await self.skipWaiting(); })().catch(async x => { await caches.delete(CACHE); throw x; })); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const ks = await caches.keys(), old = ks.filter(k => k !== CACHE && !k.startsWith(HEAVY) && k !== CODE); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  /* v3.20 (Ali 2026-12-26 «همیشه آپدیت باشه»): the open window is told a new version is ready and reloads itself when nothing is being recorded (no more sudden reload in the middle of a take) */
  if (old.length) { const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach(c => { try { c.postMessage({ t: 'fvt-upd', v: CACHE }); } catch (x) {} }); }
})()); });
/* 'no-cache' = a small conditional request (ETag): if nothing changed the site answers "304, same file" and nothing big is downloaded */
const check = r => fetch(r, { cache: 'no-cache' });
const isPage = (r, u) => r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('config.json') || u.pathname.endsWith('.webmanifest');
async function savePage(c, r, u, n) { await c.put(r, n.clone()); const home = new URL('./', self.registration.scope).pathname; if (u.pathname === home || u.pathname === home + 'index.html') { await c.put('./', n.clone()); await c.put('./index.html', n.clone()); } }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const base = new URL('./', self.registration.scope).pathname, rel = u.pathname.slice(base.length);
  if (!u.pathname.startsWith(base) || (rel.includes('/') && !rel.startsWith('own/'))) return; /* a sub-folder = another app (VoiceGraph): not ours */
  if (CODEF.test(rel)) { e.respondWith(caches.open(CODE).then(async c => { const hit = await c.match(r); const net = check(r).then(async n => { if (n.ok) { await c.put(r, n.clone()); (await c.keys()).forEach(k => { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) c.delete(k); }); } return n; }); if (hit) { try { e.waitUntil(net.catch(() => {})); } catch (x) {} return hit; } return net.catch(() => Response.error()); })); return; }
  /* v3.53: the lesson guides (guide.js?d=<day>) are asked from the site first, so new guides need no new app version; offline or slow (8 s) → the saved copy */
  if (rel === 'guide.js') { e.respondWith(caches.open(CACHE).then(async c => { const ac = new AbortController(), k = setTimeout(() => ac.abort(), 8e3); try { const n = await fetch(new Request(r, { cache: 'no-cache', signal: ac.signal })); if (n.ok) { await c.put(r, n.clone()); return n; } } catch (x) {} finally { clearTimeout(k); } return (await c.match(r, { ignoreSearch: true })) || Response.error(); })); return; }
  if (HEAVYF.test(rel)) { e.respondWith(caches.open(HEAVY).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; const n = await fetch(r); if (n.ok) c.put(r, n.clone()); return n; })); return; }
  if (isPage(r, u)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), home = new URL('./', self.registration.scope).pathname, isHome = u.pathname === home || u.pathname === home + 'index.html', saved = (await c.match(r, { ignoreSearch: true })) || (isHome ? await c.match('./index.html') : undefined);
      const net = check(r).then(async n => { if (n.ok) await savePage(c, r, u, n); return n; });
      if (!saved) return net.catch(() => Response.error());
      /* the newest file when the answer comes within 1.5 s; otherwise open the saved copy now and keep the new one for next time */
      const quick = new Promise(res => setTimeout(() => res(null), 1500));
      try { const n = await Promise.race([net, quick]); if (n && n.ok) return n; } catch (x) {}
      /* v3.20: when the newer page arrives later (slow internet), tell the window so it can reload into it */
      const sTag = (saved.headers.get('etag') || '') + '|' + (saved.headers.get('content-length') || '') + '|' + (saved.headers.get('last-modified') || '');
      try { e.waitUntil(net.then(async n => { if (!n || !n.ok || !isHome) return; const nTag = (n.headers.get('etag') || '') + '|' + (n.headers.get('content-length') || '') + '|' + (n.headers.get('last-modified') || ''); if (nTag !== sTag) { const cl = await self.clients.get(e.resultingClientId || e.clientId); const cs = cl ? [cl] : await self.clients.matchAll({ type: 'window' }); setTimeout(() => cs.forEach(x => { try { x.postMessage({ t: 'fvt-upd', v: 'page' }); } catch (y) {} }), 2500); } }).catch(() => {})); } catch (x) {} return saved;
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); const net = fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; }).catch(() => hit); return hit || net; }));
});
