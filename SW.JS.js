/* DENTAL4ALL Service Worker - Estrategia híbrida para app interna PWA */
const CACHE_NAME = 'dental4all-cache-v1.0.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// Instalación: precachea los archivos base de la aplicación
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activación: limpia cachés de versiones anteriores
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Interceptación de peticiones:
// - Navegaciones / archivos propios: Cache First con actualización en segundo plano
// - Peticiones a Firebase / Google Auth / APIs externas: Network Only (nunca cachear auth ni Firestore)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignorar métodos distintos a GET
  if (request.method !== 'GET') return;

  // No interceptar tráfico de Firebase, Google APIs o dominios externos sensibles
  const isExternalFirebaseOrAuth =
    url.origin !== self.location.origin ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('gstatic.com');

  if (isExternalFirebaseOrAuth) {
    return;
  }

  // Para recursos de la misma app: servir desde caché si existe, si no ir a red y cachear
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        // Actualización silenciosa en segundo plano si hay conexión
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse.clone()));
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
            return networkResponse;
          }
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseToCache));
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});