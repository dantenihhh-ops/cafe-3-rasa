// Service worker sederhana Tiga Rasa: hanya untuk menampilkan notifikasi pesanan di HP.
// Tidak menyimpan cache apa pun, jadi menu & harga selalu diambil langsung dari server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Notifikasi diketuk → buka kembali tab web pelanggan
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const tab = list.find((c) => 'focus' in c);
      if (tab) return tab.focus();
      return self.clients.openWindow('status.html');
    })
  );
});
