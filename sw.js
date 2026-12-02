/* Daybook service worker: offline app shell + notifications. Bump VERSION when files change. */
const VERSION = 'daybook-1.2.0-split';
const SHELL = ['./', './index.html', './css/app.css',
  ...['core', 'data', 'persist', 'logic', 'render', 'look', 'drop', 'sheets', 'reminders', 'events', 'boot'].map((f) => './js/' + f + '.js'),
  './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png',
  './icon-512.png', './icon-maskable-512.png', './favicon-32.png', './push-server.js',
  ...['midnight', 'lavender', 'ocean', 'forest', 'minimal'].flatMap((k) => ['./apple-touch-icon-' + k + '.png', './icon-' + k + '-512.png', './manifest-' + k + '.webmanifest'])];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // reminder-server calls go straight to the network

  if (req.mode === 'navigate') {
    // Network first so updates arrive; fall back to the cached app when offline.
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./', { ignoreSearch: true })))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

// Web Push from the reminder server. iOS requires every push to show a notification.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { title: 'Daybook', body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Daybook';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: data.tag || undefined,
    data: { tab: data.tab || 'home' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tab = (event.notification.data && event.notification.data.tab) || 'home';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.postMessage({ type: 'open-tab', tab }); return c.focus(); }
      }
      return self.clients.openWindow('./#' + tab);
    })
  );
});
