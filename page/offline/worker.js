// Serves the page from the phone, always: the network only brings the next version.
// `VERSION` and `FILES` are written above this line by scripts/build-worker.ts.
const PREFIX = 'page-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // All the files or none: until then the previous version stays in place.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  const { origin, pathname } = new URL(url);
  // The data has its own copy, read by the page: see kept.ts.
  if (method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/') || pathname === '/healthz') return;
  const wanted = mode === 'navigate' ? '/' : event.request;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(wanted, { ignoreVary: true }))
      .then((kept) => kept ?? fetch(event.request)),
  );
});
