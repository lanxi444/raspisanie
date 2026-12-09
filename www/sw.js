/* Service worker: показ уведомлений и фокус приложения */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

/* Нужен для установки PWA; запросы идут обычным путём. */
self.addEventListener('fetch', function () {});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i += 1) {
        var client = list[i];
        if ('focus' in client) {
          client.navigate(target).catch(function () {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return null;
    })
  );
});
