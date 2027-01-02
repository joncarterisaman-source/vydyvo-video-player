/**
 * Service Worker для офлайн-кешування оболонки відеоплеєра «Видиво» (v1.6.0).
 * КРИТИЧНО для iOS Safari / iPhone 11: запити з заголовком Range, транскодер /__transcode/
 * та медіафайли ніколи не перехоплюються, щоб зберегти коректне перемотування.
 */

const CACHE_NAME = 'vydyvo-shell-v7';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './legacy/index.html',
  './legacy/legacy.css',
  './legacy/legacy.js',
  './retro/index.html',
  './vendor/hls.min.js',
  './vendor/dash.all.min.js',
  './vendor/mpegts.js',
  './styles/tokens.css',
  './styles/base.css',
  './styles/player.css',
  './styles/panels.css',
  './src/main.js',
  './src/utils/time.js',
  './src/utils/formats.js',
  './src/utils/subtitles.js',
  './src/utils/playlists.js',
  './src/utils/retro-audio.js',
  './src/utils/retro-video.js',
  './src/utils/gamepad.js',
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

  // КРИТИЧНО для Safari / iPhone 11: не перехоплювати Range-запити, транскодування та медіапотоки
  if (
    request.headers.has('range') ||
    url.pathname.startsWith('/__transcode/') ||
    url.pathname.startsWith('/__external/') ||
    /\.(mp4|m4v|webm|mkv|mk3d|mov|qt|ogv|ogg|ogm|m3u8|mpd|m4s|flv|f4v|f4p|ts|m2ts|mts|trp|tp|avi|divx|xvid|wmv|asf|vob|mpg|mpeg|mpe|m1v|m2v|mpv|3gp|3g2|rm|rmvb|mxf|dv|wtv|dvr-ms|fli|flc|mp3|flac|wav|wave|m4a|aac|oga|opus|wma|aiff|aif|aifc|alac|ape|wv|mpc|ac3|eac3|dts|amr|awb|caf|mka|ra|spx|tta|tak|dsf|dff|au|snd|voc|mid|midi|kar|mod|s3m|xm|it)$/i.test(
      url.pathname,
    )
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
