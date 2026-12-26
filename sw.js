// 사케 도감 오프라인 지원: 한 번 열어 두면 데이터 없이도 열리게 저장해 둔다.
// 도감 본문·소개(detail.json)는 '인터넷 먼저, 안 되면 저장본', 지도 도구·지도 조각·사진은 '저장본 먼저'.
const V = '202612261233';
const CORE = ['./', './index.html', './detail.json', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open('core-' + V);
    await c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' })));
    const l = await caches.open('libs');
    for (const u of LIBS) { try { if (!(await l.match(u))) await l.add(new Request(u, { mode: 'no-cors' })); } catch (err) {} }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('core-') && k !== 'core-' + V) await caches.delete(k);
    await self.clients.claim();
  })());
});
async function trim(name, max) {
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    const nav = req.mode === 'navigate';
    if (nav || /\.json$/.test(u.pathname)) {
      // 깃허브는 10분 동안 옛 화면을 저장해 두게 함 → 바뀌었는지 매번 확인. 3.5초 안에 답이 없거나 서버가 오류면 저장본을 보이고, 받던 것은 뒤에서 마저 저장
      const net = (async () => {
        const c = await caches.open('core-' + V); let res = await fetch(u.origin + u.pathname + u.search, { cache: 'no-cache' }); if (res.redirected) res = await fetch(req);
        if (res.ok) e.waitUntil((nav ? Promise.all([c.put('./', res.clone()), c.put('./index.html', res.clone())]) : c.put(req, res.clone())).catch(() => {}));   // 저장은 뒤에서, 화면은 바로
        return res;
      })();
      e.waitUntil(net.catch(() => {}));
      e.respondWith((async () => {
        const c = await caches.open('core-' + V), hit = nav ? (await c.match('./index.html')) || (await c.match('./')) : await c.match(req);
        if (!hit) { try { return await net; } catch (err) { return (await c.match(req, { ignoreSearch: true })) || Response.error(); } }
        try { const res = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 3500))]); if (res && res.ok) return res; } catch (err) {}
        return hit;
      })());
      return;
    }
    e.respondWith((async () => {
      const c = await caches.open('core-' + V);
      try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
      catch (err) { return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html')); }
    })());
    return;
  }
  const bucket = u.hostname.endsWith('tile.openstreetmap.org') ? ['tiles', 3000] : u.hostname === 'cdnjs.cloudflare.com' ? ['libs', 50] : req.destination === 'image' ? ['img', 800] : null;
  if (!bucket) return;
  e.respondWith((async () => {
    const c = await caches.open(bucket[0]);
    const hit = await c.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (Math.random() < 0.05) trim(bucket[0], bucket[1]); }
      return res;
    } catch (err) { return Response.error(); }
  })());
});
