const CACHE = 'ny-games-v10';
const ASSETS = ['./','./index.html','./style.css','./core.js','./games.js','./online.js','./manifest.json','./icon.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('/api/')) return;
  e.respondWith(caches.match(e.request).then(c =>
    c || fetch(e.request).then(r => {
      const clone = r.clone();
      caches.open(CACHE).then(cache => cache.put(e.request, clone));
      return r;
    }).catch(() => caches.match('./index.html'))
  ));
});