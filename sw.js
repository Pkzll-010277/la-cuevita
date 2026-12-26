const CACHE_NAME = 'lacuevita-static-v4';
const CACHE_PREFIX = 'lacuevita-static-';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './data/productos.csv',
  './manifest.json',
  './img/icon.svg',
  './img/producto-placeholder.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(ASSETS.map(async (asset) => {
      const response = await fetch(asset, { cache: 'no-store' });
      if (response.ok) await cache.put(asset, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }
        return response;
      } catch (_) {
        return (await caches.match(event.request)) || (await caches.match('./index.html'));
      }
    })());
    return;
  }

  if (sameOrigin && url.pathname.endsWith('/data/productos.csv')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) (await caches.open(CACHE_NAME)).put(event.request, response.clone());
        return response;
      } catch (_) {
        return await caches.match(event.request) || await caches.match('./data/productos.csv');
      }
    })());
    return;
  }

  if (sameOrigin) {
    event.respondWith((async () => {
      const cached = await caches.match(event.request);
      if (cached) {
        fetch(event.request).then(async (response) => {
          if (response.ok) (await caches.open(CACHE_NAME)).put(event.request, response.clone());
        }).catch(() => {});
        return cached;
      }
      try {
        const response = await fetch(event.request);
        if (response.ok) (await caches.open(CACHE_NAME)).put(event.request, response.clone());
        return response;
      } catch (_) {
        return await caches.match('./img/producto-placeholder.svg');
      }
    })());
    return;
  }

  // Product photos from other hosts are saved after the first successful online load.
  if (event.request.destination === 'image') {
    event.respondWith((async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      try {
        const response = await fetch(event.request);
        if (response && (response.ok || response.type === 'opaque')) {
          try { await (await caches.open(CACHE_NAME)).put(event.request, response.clone()); } catch (_) {}
        }
        return response;
      } catch (_) {
        return await caches.match('./img/producto-placeholder.svg');
      }
    })());
  }
});
