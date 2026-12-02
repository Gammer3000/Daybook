/* Daybook service worker: offline app shell + notifications.
   On every release bump APP here AND the ?v= on the CSS/JS links in index.html (tests check they match).
   Versioned URLs mean an older worker can never serve old scripts to a new page. */
const APP = '1.3.0';
const VERSION = 'daybook-' + APP;
const SCRIPTS = ['core', 'data', 'store', 'logic', 'render', 'look', 'drop', 'sheets', 'reminders', 'dash', 'events', 'boot'];
const SHELL = ['./', './index.html', './css/app.css?v=' + APP,
  ...SCRIPTS.map((f) => './js/' + f + '.js?v=' + APP),
  './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png',
  './icon-512.png', './icon-maskable-512.png', './favicon-32.png', './push-server.js',
  ...['midnight', 'lavender', 'ocean', 'forest', 'minimal'].flatMap((k) => ['./apple-touch-icon-' + k + '.png', './icon-' + k + '-512.png', './manifest-' + k + '.webmanifest'])];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new worker never stores stale copies of changed files.
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
