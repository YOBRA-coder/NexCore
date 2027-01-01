self.addEventListener('push', e => { const d = e.data.json(); e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: '/yobby.png' })); });
self.addEventListener('activate', e => e.waitUntil(caches.delete('yobby')));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow('/portal')); });
// Offline: network first, cached copy as fallback. API calls are never cached.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open('yobby-2').then(c => c.put(e.request, copy)); } return r; })
    .catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' && await caches.match('/portal')) || Response.error()));
});
