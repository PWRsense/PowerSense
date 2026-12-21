/* Offline shell: the portal's own files are cached so it opens fast and works like an app.
   Data always comes fresh from the database (never cached here). Bump VERSION on every release. */
const VERSION = 'ps-team-v3';
const SHELL = ['./', 'index.html', 'css/app.css?v=3', 'vendor/supabase.js', 'js/config.js?v=3', 'js/icons.js?v=3', 'js/i18n.js?v=3', 'js/core.js?v=3',
  'js/forms.js?v=3', 'js/pages-main.js?v=3', 'js/pages-work.js?v=3', 'js/pages-people.js?v=3', 'js/pages-reels.js?v=3', 'js/app.js?v=3',
  'img/logo.png', 'img/logo-light.png', 'img/favicon.png', 'img/icon-192.png', 'fonts/plex-400.woff2', 'fonts/plex-500.woff2', 'fonts/plex-600.woff2', 'fonts/plex-700.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // database calls go straight to the network
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
