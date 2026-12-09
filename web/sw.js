'use strict';

var CACHE = 'raspisanie1788-pwa-v4';
var ROOT = new URL('../', self.location.href).href;
var CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  ROOT + 'schedule.json',
  ROOT + 'version.json',
  ROOT + 'www/assets/icon-180.png',
  ROOT + 'www/assets/icon-192.png',
  ROOT + 'www/assets/icon-512.png'
];

function cacheOne(cache, url) {
  return fetch(url, { cache: 'reload' }).then(function (response) {
    if (response && response.ok) return cache.put(url, response.clone());
  }).catch(function () {});
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(CORE.map(function (url) { return cacheOne(cache, url); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isData(url) {
  return /\/schedule\.json$/.test(url.pathname) || /\/version\.json$/.test(url.pathname);
}

function fromCache(request, fallback) {
  return caches.match(request, { ignoreSearch: true }).then(function (cached) {
    if (cached) return cached;
    return fallback;
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  var isDocument = request.destination === 'document';

  event.respondWith(
    fetch(request, { cache: 'no-store' }).then(function (response) {
      if (response && response.status === 200) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      if (isData(url)) {
        return fromCache(request, new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
      }
      if (isDocument) return fromCache(request, null).then(function (cached) {
        return cached || caches.match('./index.html', { ignoreSearch: true }) ||
          new Response('', { status: 504, statusText: 'Offline' });
      });
      return fromCache(request, new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
