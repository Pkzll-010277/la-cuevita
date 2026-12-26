const CACHE_NAME = 'lacuevita-static-v3';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './data/productos.csv',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        ASSETS.map(async (asset) => {
          const resp = await fetch(asset, { cache: 'no-store' });
          if (resp.ok) await cache.put(asset, resp);
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const esMismoOrigen = url.origin === self.location.origin;

  // Navegación de páginas: intenta red, si no hay, devuelve index.html cacheado.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp && resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copia));
          }
          return resp;
        })
        .catch(async () => (await caches.match(event.request)) || (await caches.match('./index.html')))
    );
    return;
  }

  // CSV: prioriza red corta o cae a caché para no quedar pegado con datos viejos.
  if (esMismoOrigen && url.pathname.endsWith('/data/productos.csv')) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp && resp.ok) {
            const copia = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Resto de recursos propios: caché primero + actualización en segundo plano.
  if (esMismoOrigen) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const red = fetch(event.request)
          .then((resp) => {
            if (resp && resp.ok) {
              const copia = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
            }
            return resp;
          })
          .catch(() => cached);
        return cached || red;
      })
    );
    return;
  }

  // Imágenes externas: cache-first (acepta respuestas opacas si el navegador las permite).
  if (event.request.destination === 'image') {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((resp) => {
            if (resp && (resp.ok || resp.type === 'opaque')) {
              const copia = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
            }
            return resp;
          })
          .catch(() => cached);
      })
    );
  }
});
