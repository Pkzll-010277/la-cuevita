const CACHE_NAME = 'lacuevita-static-v2';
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
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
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

  // Para el CSV y recursos propios: sirve caché al instante y actualiza en segundo plano.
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

  // Imágenes externas: cache-first para que sigan viéndose sin datos.
  if (event.request.destination === 'image') {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((resp) => {
            if (resp && resp.ok) {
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
