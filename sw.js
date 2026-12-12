// 사케 도감 오프라인 지원: 한 번 열어 두면 데이터 없이도 열리게 저장해 둔다.
// 도감 본문·소개(detail.json)는 '인터넷 먼저, 안 되면 저장본', 지도 도구·지도 조각·사진은 '저장본 먼저'.
const V = '202612121224';
const CORE = ['./', './index.html', './detail.json', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open('core-' + V);
    await c.addAll(CORE);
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
    // 인터넷 먼저 → 실패하면 저장본
    e.respondWith((async () => {
      const c = await caches.open('core-' + V);
      try {
        const res = await fetch(req);
        if (res.ok) c.put(req.mode === 'navigate' ? './index.html' : req, res.clone());
        return res;
      } catch (err) {
        return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html'));
      }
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
