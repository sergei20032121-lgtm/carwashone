const CACHE = 'carwash-one-v51';
const STATIC_ASSETS = [
  '/site/',
  '/site/cabinet.html',
  '/site/demo-scrolly.html',
  '/site/static/css/theme.css',
  '/site/static/css/bundle-v1.css',
  '/site/static/css/experience-v31.css',
  '/site/static/css/jdm-atelier-v32.css',
  '/site/static/css/cabinet-manga.css',
  '/site/static/css/manga-comic-v33.css',
  '/site/static/css/manga-prologue-v43.css',
  '/site/static/css/scrolly-manga.css',
  '/site/static/css/crm-v18.css',
  '/site/static/css/manager-v18.css',
  '/site/static/css/schedule-v19.css',
  '/site/static/css/payments-v20.css',
  '/site/static/css/communications-v30.css',
  '/site/static/js/api.js',
  '/site/static/js/interactions-v9.js',
  '/site/static/js/hero-inspection-v15.js',
  '/site/static/js/experience-v31.js',
  '/site/static/js/jdm-atelier-v32.js',
  '/site/static/js/manga-comic-v33.js',
  '/site/static/js/manga-prologue-v43.js',
  '/site/static/js/scrolly-manga.js',
  '/site/static/img/logo.png',
  '/site/static/img/art/hero-markii-bay.jpg',
  '/site/static/img/art/ritual-macro.jpg',
  '/site/static/img/art/finale-rear-159.jpg',
  '/site/static/img/manga/scrolly-empty-bay.jpg',
  '/site/static/img/manga/manga-hero-splash.jpg',
  '/site/static/img/manga/prologue-01-sketch.jpg',
  '/site/static/img/manga/prologue-02-ink.jpg',
  '/site/static/img/manga/prologue-03-dirty.jpg',
  '/site/static/img/manga/prologue-04-foam.jpg',
  '/site/static/img/manga/manga-side-profile.jpg',
  '/site/static/img/manga/scrolly-side-dirty.png',
  '/site/static/img/manga/manga-real-box-finale.webp',
  '/site/static/img/manga/scrolly-03-foam-single.jpg',
  '/site/static/img/manga/scrolly-facade-cutout.png',
  '/site/static/img/manga/scrolly-door-left.png',
  '/site/static/img/manga/scrolly-door-right.png',
  '/site/static/img/manga/manga-interior-cockpit.jpg',
  '/site/static/img/manga/manga-ritual-foam.jpg',
  '/site/static/img/manga/manga-ritual-foam.webp',
  '/site/static/img/manga/manga-finale-night.jpg',
  '/site/static/img/manga/manga-master-avatar.jpg',
  '/site/static/img/manga/manga-3panel-strip.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(STATIC_ASSETS)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isCodeAsset = url.pathname.startsWith('/site/static/css/') || url.pathname.startsWith('/site/static/js/');
  if (isCodeAsset || (request.mode === 'navigate' && url.pathname.startsWith('/site/'))) {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => caches.match(request).then(cached => cached || caches.match('/site/')))
    );
    return;
  }

  if (url.pathname.startsWith('/site/static/')) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      }))
    );
  }
});
