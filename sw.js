// Service worker: the whole app works offline after the first load (BRIEF §1, §11).
//
// Every file the app needs is cached at install, in one versioned cache, so an update
// arrives all at once and never mixes old and new modules. To ship an update, change
// VERSION: the browser sees sw.js changed, caches the new set, then drops the old one.
// tests/check-sw.mjs checks that FILES lists everything the app serves.

const VERSION = '2026-12-22.1';
const CACHE = `rechtschreibung-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'js/app.js',
  'js/checker.js',
  'js/data.js',
  'js/dates.js',
  'js/demo.js',
  'js/i18n.js',
  'js/icons.js',
  'js/reminder.js',
  'js/session.js',
  'js/speech.js',
  'js/srs.js',
  'js/stats.js',
  'js/store.js',
  'js/views/drill.js',
  'js/views/home.js',
  'js/views/mistakes.js',
  'js/views/practice.js',
  'js/views/settings.js',
  'js/views/sheet.js',
  'js/views/words.js',
  'data/drills.json',
  'data/sentences.json',
  'data/ui_strings.json',
  'data/words.json',
  'fonts/inter-latin.woff2',
  'fonts/source-serif-4-latin.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' skips the HTTP cache so a new version never stores stale files.
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rechtschreibung-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Loads of the app page (with or without ?demo or #/route) get the cached shell;
  // other pages (tests/) go to the network.
  const scope = new URL(self.registration.scope).pathname;
  if (req.mode === 'navigate' && (url.pathname === scope || url.pathname === `${scope}index.html`)) {
    event.respondWith(
      caches.match('index.html', { cacheName: CACHE }).then((hit) => hit ?? fetch(req)),
    );
    return;
  }
  // Everything else: from the cache, else the network (e.g. tests/, which aren't cached).
  event.respondWith(
    caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then((hit) => hit ?? fetch(req)),
  );
});

// A tap on the daily reminder opens (or focuses) the app.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('./');
    }),
  );
});
