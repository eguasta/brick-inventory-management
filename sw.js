// Lets the app open without a connection. Network first, so updates show up straight away;
// the cached copy is used only when offline. Dropbox requests are never touched.
const CACHE = 'bim-app-v0.8.3b';
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/store.js', 'js/dropbox.js', 'js/config.js', 'js/catalog.js', 'js/parts-db.js', 'js/releases.js', 'js/util.js', 'js/model.js', 'js/ui/core.js', 'js/ui/widgets.js',
  'js/pages/connect.js', 'js/pages/home.js', 'js/pages/notes.js', 'js/pages/add.js', 'js/pages/sets.js', 'js/pages/set.js', 'js/pages/wishlist.js', 'js/pages/parts.js',
  'js/pages/restorations.js', 'js/pages/locations.js', 'js/pages/sold.js', 'js/pages/value.js', 'js/pages/analytics.js', 'js/pages/settings.js', 'js/pages/about.js',
  'js/value.js', 'js/look.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['classic', 'top', 'stack', 'check', 'tag', 'monogram'].map(k => `icons/logos/${k}.svg`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('bim-app-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/__photos/')) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
