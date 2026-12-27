/* =====================================================
   DOSSIQ V2 — SW.JS (Service Worker)
   Penerima Web Push Notification (iOS PWA, Android, Desktop)
   & Navigasi Klik Notifikasi langsung ke Tab / Diskusi.
   ===================================================== */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Terima Push Notification dari Edge Function `kirim-notif`
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = String(data.title || 'Dossiq');
  const body = String(data.body || 'Ada pembaruan baru di Dossiq.');
  const tag = String(data.tag || 'dossiq-notif');
  const iconUrl = new URL('./icon.png', self.registration.scope).href;

  // Catatan iOS Safari PWA: showNotification WAJIB dipanggil di setiap event push
  const options = {
    body,
    icon: iconUrl,
    badge: iconUrl,
    tag,
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: data.url || './',
      type: data.type || 'info',
      tugas_id: data.tugas_id ?? null,
      kelompok_id: data.kelompok_id ?? null
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Saat pengguna mengetuk notifikasi di HP / Laptop
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || {};
  const targetUrl = new URL(payload.url || './', self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          client.focus();
          client.postMessage({
            type: 'DOSSIQ_NOTIF_CLICK',
            payload
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
