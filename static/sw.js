// Service worker para que la PWA cargue instantánea, incluso si Render está dormido.
const CACHE_VERSION = 'rutina-v1';
const APP_SHELL = [
  '/',
  '/static/styles.css',
  '/static/app.js',
  '/manifest.json',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION).then(c => c.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Solo manejamos GET. POST/PUT van directos a la red (la cola JS los maneja).
  if (e.request.method !== 'GET') return;

  // Estrategia para /api/*: network-first con fallback a cache (no cacheamos respuestas API,
  // el cliente ya guarda en localStorage). Solo dejamos pasar a la red.
  if (url.pathname.startsWith('/api/')) {
    return; // dejar que el cliente JS lo maneje con su propio cache
  }

  // App shell: cache-first
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(resp => {
        // Cachear assets estáticos nuevos (fuentes, etc.)
        if (resp.ok && (url.pathname.startsWith('/static/') || url.pathname === '/')) {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then(c => c.put(e.request, copy));
        }
        return resp;
      }).catch(() => caches.match('/'));
    })
  );
});
