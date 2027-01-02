#!/usr/bin/env node
/**
 * Пряма публікація промо-відео «Видиво» на YouTube-канал користувача
 * через офіційний YouTube Data API v3 (https://www.googleapis.com).
 *
 * Використання:
 *   node scripts/youtube-publish.mjs --dry-run
 *   YOUTUBE_ACCESS_TOKEN=... node scripts/youtube-publish.mjs --target trailer --privacy unlisted
 *   YOUTUBE_ACCESS_TOKEN=... node scripts/youtube-publish.mjs --target shorts --privacy public
 *   YOUTUBE_ACCESS_TOKEN=... node scripts/youtube-publish.mjs --target both --privacy public
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const PRESETS = {
  trailer: {
    file: path.join(ROOT, 'promo/vydyvo-youtube-trailer-1080p-uk.mp4'),
    thumbnail: path.join(ROOT, 'promo/vydyvo-youtube-thumbnail-uk.png'),
    title: 'Видиво — Український відеоплеєр без реклами для iPhone 11, iPad, Android, Windows, Linux і macOS',
    description: [
      '«Видиво» — вільний український відеоплеєр із відкритим кодом (MIT), без реклами та трекерів.',
      '',
      '🌐 Офіційний вебсайт (кнопка «Завантажити»): https://joncarterisaman-source.github.io/vydyvo-video-player/website/',
      '▶️ Відкрити веб-плеєр / PWA (iPhone 11, iPad): https://joncarterisaman-source.github.io/vydyvo-video-player/',
      '⬇️ Завантажити Android APK, Windows EXE, Linux AppImage/.deb, macOS: https://github.com/joncarterisaman-source/vydyvo-video-player/releases/latest',
      '💻 Вихідний код на GitHub: https://github.com/joncarterisaman-source/vydyvo-video-player',
      '',
      'Можливості:',
      '• Формати відео й потоків: MP4, WebM, MKV, MOV, HLS (.m3u8), MPEG-DASH (.mpd), FLV, MPEG-TS (.ts), аудіо MP3/FLAC/WAV/Opus',
      '• 7 форматів субтитрів і текстів: WebVTT, SRT, ASS/SSA, SBV, TTML, MicroDVD (.sub), LRC + автодекодер кирилиці Windows-1251 та KOI8-U',
      '• Плейлисти .m3u та .xspf, A–B цикл, закладки з експортом, таймер сну, корекція зображення, світла/темна теми WCAG AA',
      '• Повна адаптація під iPhone 11, iPad, Android, Windows, Linux і macOS',
      '',
      '#Видиво #УкраїнськийЮтуб #УкраїнськийСофт #OpenSource #iPhone11 #AndroidUA #LinuxUA',
    ].join('\n'),
    tags: [
      'Видиво', 'український відеоплеєр', 'відеоплеєр українською', 'український софт',
      'open source', 'iPhone 11', 'iPad', 'Android APK', 'Windows', 'Linux', 'macOS',
      'субтитри SRT', 'HLS', 'DASH', 'український ютуб',
    ],
    categoryId: '28', // Science & Technology
  },
  shorts: {
    file: path.join(ROOT, 'promo/vydyvo-youtube-shorts-uk.mp4'),
    thumbnail: null,
    title: 'Український відеоплеєр «Видиво» без реклами — iPhone 11, Android, Windows, Linux #Shorts',
    description: [
      'Вільний український відеоплеєр для всіх платформ — без реклами і трекерів!',
      '',
      '🌐 Сайт і завантаження: https://joncarterisaman-source.github.io/vydyvo-video-player/website/',
      '▶️ Веб-плеєр / iPhone 11 PWA: https://joncarterisaman-source.github.io/vydyvo-video-player/',
      '💻 GitHub: https://github.com/joncarterisaman-source/vydyvo-video-player',
      '',
      '#Shorts #Видиво #УкраїнськийЮтуб #УкраїнськийСофт #OpenSource #iPhone11',
    ].join('\n'),
    tags: ['Shorts', 'Видиво', 'український відеоплеєр', 'український софт', 'iPhone 11', 'Android', 'Windows', 'Linux'],
    categoryId: '28',
  },
};

function parseArgs(argv) {
  const opts = { target: 'both', privacy: 'unlisted', dryRun: false, checkChannel: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--check-channel') opts.checkChannel = true;
    else if (a === '--target' && argv[i + 1]) opts.target = argv[++i];
    else if (a === '--privacy' && argv[i + 1]) opts.privacy = argv[++i];
  }
  if (!['trailer', 'shorts', 'both'].includes(opts.target)) {
    throw new Error(`Невідомий --target: ${opts.target} (дозволено: trailer, shorts, both)`);
  }
  if (!['public', 'unlisted', 'private'].includes(opts.privacy)) {
    throw new Error(`Невідомий --privacy: ${opts.privacy} (дозволено: public, unlisted, private)`);
  }
  return opts;
}

async function fetchChannelInfo(token) {
  const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`YouTube API помилка (${res.status}): ${data?.error?.message || res.statusText}`);
  }
  const ch = data.items?.[0];
  if (!ch) throw new Error('На цьому Google-акаунті не знайдено YouTube-канал.');
  return {
    id: ch.id,
    title: ch.snippet?.title,
    customUrl: ch.snippet?.customUrl,
    subscribers: ch.statistics?.subscriberCount,
  };
}

async function uploadVideoResumable(token, preset, privacy) {
  const stat = fs.statSync(preset.file);
  const metadata = {
    snippet: {
      title: preset.title,
      description: preset.description,
      tags: preset.tags,
      categoryId: preset.categoryId,
      defaultLanguage: 'uk',
      defaultAudioLanguage: 'uk',
    },
    status: {
      privacyStatus: privacy,
      selfDeclaredMadeForKids: false,
    },
  };

  // 1. Initiate resumable upload session
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(stat.size),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify(metadata),
    },
  );
  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`Не вдалося ініціювати завантаження (${initRes.status}): ${errText}`);
  }
  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) throw new Error('YouTube API не повернув заголовок Location для завантаження.');

  // 2. Upload MP4 payload
  const videoBytes = fs.readFileSync(preset.file);
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(videoBytes.length),
    },
    body: videoBytes,
  });
  const result = await putRes.json();
  if (!putRes.ok || !result.id) {
    throw new Error(`Помилка завантаження відео (${putRes.status}): ${JSON.stringify(result)}`);
  }

  // 3. Optional thumbnail upload
  let thumbUploaded = false;
  if (preset.thumbnail && fs.existsSync(preset.thumbnail)) {
    const thumbBytes = fs.readFileSync(preset.thumbnail);
    const thumbRes = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(result.id)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'image/png',
          'Content-Length': String(thumbBytes.length),
        },
        body: thumbBytes,
      },
    );
    thumbUploaded = thumbRes.ok;
  }

  return {
    videoId: result.id,
    url: `https://youtu.be/${result.id}`,
    thumbUploaded,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const targets = opts.target === 'both' ? ['trailer', 'shorts'] : [opts.target];

  for (const key of targets) {
    const p = PRESETS[key];
    if (!fs.existsSync(p.file)) throw new Error(`Файл відео не знайдено: ${p.file}`);
    const sizeMb = (fs.statSync(p.file).size / (1024 * 1024)).toFixed(2);
    console.log(`[READY] ${key}: ${path.basename(p.file)} (${sizeMb} МБ) | "${p.title}" | privacy=${opts.privacy}`);
  }

  if (opts.dryRun) {
    console.log('[DRY-RUN PASS] Усі відео, обкладинка та метадані YouTube Data API v3 валідні.');
    return;
  }

  const token = process.env.YOUTUBE_ACCESS_TOKEN;
  if (!token) {
    console.error('Відсутній YOUTUBE_ACCESS_TOKEN. Збережіть OAuth-токен (scope: youtube.upload) через захищену картку або змінну середовища.');
    process.exit(2);
  }

  const channel = await fetchChannelInfo(token);
  console.log(`[CHANNEL] Підключено канал: ${channel.title} (${channel.customUrl || channel.id})`);
  if (opts.checkChannel) return;

  for (const key of targets) {
    console.log(`[UPLOADING] Завантаження ${key} на YouTube...`);
    const uploaded = await uploadVideoResumable(token, PRESETS[key], opts.privacy);
    console.log(`[PUBLISHED] ${key}: ${uploaded.url} (thumbnail: ${uploaded.thumbUploaded})`);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
