const CACHE = 't43-v3';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function store(req, res) {
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

function cached(req) {
  return caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || caches.match('index.html'))
    .catch(() => undefined);
}

// The page itself: fresh from the network when it answers quickly, otherwise the saved copy.
function pageFirst(req, href) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
    const timer = setTimeout(() => { cached(req).then(finish); }, 2500);
    let net;
    try { net = fetch(href, { cache: 'no-cache' }); } catch (err) { net = fetch(req); }
    net.then((res) => {
      clearTimeout(timer);
      if (res && res.ok) { store(req, res); finish(res); }
      else { cached(req).then((hit) => finish(hit || res)); }
    }).catch(() => {
      clearTimeout(timer);
      cached(req).then((hit) => finish(hit || Response.error()));
    });
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isPage) {
    e.respondWith(pageFirst(e.request, url.href));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request).then((res) => store(e.request, res));
      return hit || net.catch(() => Response.error());
    })
  );
});
