/* 홈 화면 앱용 서비스 워커.
   - 같은 주소의 정적 파일만 다뤄요. 시트(Apps Script)·폰트 등 다른 주소 요청과 POST는 건드리지 않아요.
   - 페이지와 일정(data/)은 네트워크 먼저, 안 되면 저장본. 나머지 정적 파일은 저장본을 바로 쓰고 뒤에서 새로 받아요. */
const CACHE = 'ice-v6';
const CORE = ['./', 'index.html', 'config.js', 'leaflet.js', 'leaflet.css', 'Sortable.min.js', 'geo.json', 'data/itinerary.json', 'data/supplies.json', 'data/mapvia.json', 'data/gmq.json', 'data/roadnotes.json', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const fresh = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.includes('/data/') || url.pathname.endsWith('config.js');
  if (fresh) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(m => m || (req.mode === 'navigate' ? caches.match('./') : Response.error()))));
    return;
  }
  e.respondWith(caches.match(req).then(m => {
    const net = fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; });
    if (m) { e.waitUntil(net.catch(() => {})); return m; }
    return net;
  }));
});
