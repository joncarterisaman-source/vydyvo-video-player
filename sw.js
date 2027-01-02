/**
 * Service Worker для офлайн-кешування оболонки відеоплеєра «Видиво» (v1.3.0).
 * КРИТИЧНО для iOS Safari / iPhone 11: запити з заголовком Range та відеофайли
 * (.mp4, .webm, .m4v, .m3u8, .mpd, .m4s, .flv тощо) ніколи не перехоплюються, щоб зберегти коректне перемотування.
 */

const CACHE_NAME = 'vydyvo-shell-v4';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './vendor/hls.min.js',
  './vendor/dash.all.min.js',
  './vendor/mpegts.js',
  './styles/tokens.css',
  './styles/base.css',
  './styles/player.css',
  './styles/panels.css',
  './src/main.js',
  './src/utils/time.js',
  './src/utils/subtitles.js',
  './src/utils/playlists.js',
  './src/utils/url-validator.js',
  './src/utils/storage.js',
  './src/state/store.js',
  './src/ui/renderer.js',
  './src/player/controller.js',
  './icons/favicon.svg',
  './icons/apple-touch-icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './media/carpathians-poster.jpg',
  './media/kyiv-poster.jpg',
  './media/steppe-poster.jpg',
  './media/carpathians-dawn.uk.vtt',
  './media/kyiv-evening.uk.vtt',
  './media/steppe-horizons.uk.vtt',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // КРИТИЧНО для Safari / iPhone 11: не перехоплювати Range-запити, відео-, аудіо-, HLS-, DASH-, FLV- та TS-потоки
  if (
    request.headers.has('range') ||
    /\.(mp4|webm|ogg|ogv|mov|mkv|m4v|avi|m3u8|mpd|m4s|flv|ts|m2ts|mp3|flac|wav|m4a|opus)$/i.test(url.pathname)
  ) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        });

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      return networkFetch;
    }),
  );
});
