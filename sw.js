/* Service worker: lets the app install and open offline. Only the app's own files are cached.
   Data calls to the Google Apps Script are never cached, so the Sheet stays the source of truth. */
const CACHE = 'swayam-v5';
const SHELL = ['./', './index.html', './manifest.webmanifest', './manifest-care.webmanifest', './app-mode.js', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // Apps Script, CDN: straight to network
  // network first so updates show up immediately; fall back to the cached copy when offline
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
});

// Reminders (Swayam Care): the Apps Script sends a Firebase Cloud Messaging push 15 minutes before a reading is due.
// Only a title, a short line and the page to open are sent; no health readings.
self.addEventListener('push', e => {
  let j = {}; try { j = e.data ? e.data.json() : {}; } catch (x) { }
  const d = j.data || j.notification || j;
  e.waitUntil(self.registration.showNotification(d.title || 'Swayam Care', {
    body: d.body || 'A reading is due soon.', tag: d.tag || 'swayam', renotify: true, requireInteraction: true,
    icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: d.url || './?go=vitals' }
  }));
});
// tapping it opens Swayam Care on that patient's Vitals (the fingerprint lock and sign-in still come first)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = new URL((e.notification.data && e.notification.data.url) || './?go=vitals', self.registration.scope);
  const url = u.origin === self.location.origin ? u.href : self.registration.scope + '?go=vitals';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(x => x.url.startsWith(self.registration.scope));
    if (w) return w.navigate(url).then(x => (x || w).focus()).catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});
