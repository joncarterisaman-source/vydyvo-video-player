import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA_DIR = path.resolve(__dirname, 'media');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  // Відео та потоки (40+)
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.ogm': 'video/ogg',
  '.mov': 'video/quicktime',
  '.qt': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mk3d': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.divx': 'video/x-msvideo',
  '.xvid': 'video/x-msvideo',
  '.wmv': 'video/x-ms-wmv',
  '.asf': 'video/x-ms-asf',
  '.vob': 'video/dvd',
  '.ifo': 'application/octet-stream',
  '.dat': 'video/mpeg',
  '.svcd': 'video/mpeg',
  '.evo': 'video/mpeg',
  '.vro': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
  '.mpe': 'video/mpeg',
  '.m1v': 'video/mpeg',
  '.m2v': 'video/mpeg',
  '.mp2v': 'video/mpeg',
  '.mpv': 'video/mpeg',
  '.3gp': 'video/3gpp',
  '.3gpp': 'video/3gpp',
  '.3g2': 'video/3gpp2',
  '.rm': 'application/vnd.rn-realmedia',
  '.rmvb': 'application/vnd.rn-realmedia-vbr',
  '.rv': 'video/vnd.rn-realvideo',
  '.mxf': 'application/mxf',
  '.gxf': 'application/gxf',
  '.dv': 'video/x-dv',
  '.dif': 'video/x-dv',
  '.wtv': 'video/x-ms-wtv',
  '.dvr-ms': 'video/x-ms-dvr',
  '.tivo': 'video/x-tivo',
  '.rec': 'video/mp2t',
  '.pvr': 'video/mp2t',
  '.amv': 'video/x-amv',
  '.mtv': 'video/x-mtv',
  '.nsv': 'video/x-nsv',
  '.vivo': 'video/vnd.vivo',
  '.viv': 'video/vnd.vivo',
  '.smk': 'video/x-smacker',
  '.bik': 'video/x-bink',
  '.bk2': 'video/x-bink',
  '.roq': 'video/x-roq',
  '.fli': 'video/x-fli',
  '.flc': 'video/x-flc',
  '.ivf': 'video/x-ivf',
  '.y4m': 'video/x-yuv4mpeg',
  '.nut': 'video/x-nut',
  '.mjpg': 'video/x-motion-jpeg',
  '.mjpeg': 'video/x-motion-jpeg',
  '.m3u8': 'application/vnd.apple.mpegurl; charset=utf-8',
  '.mpd': 'application/dash+xml',
  '.m4s': 'video/iso.segment',
  '.flv': 'video/x-flv',
  '.f4v': 'video/x-f4v',
  '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.mts': 'video/mp2t',
  '.tod': 'video/mp2t',
  '.trp': 'video/mp2t',
  '.tp': 'video/mp2t',
  '.swf': 'application/x-shockwave-flash',
  '.gif': 'image/gif',
  '.apng': 'image/apng',
  // Аудіо всіх часів (1983–2027)
  '.mp3': 'audio/mpeg',
  '.mp2': 'audio/mpeg',
  '.mp1': 'audio/mpeg',
  '.mpa': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.m4b': 'audio/mp4',
  '.m4r': 'audio/mp4',
  '.aac': 'audio/aac',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.aifc': 'audio/aiff',
  '.alac': 'audio/mp4',
  '.ape': 'audio/x-ape',
  '.wv': 'audio/x-wavpack',
  '.wvc': 'audio/x-wavpack',
  '.shn': 'audio/x-shorten',
  '.mpc': 'audio/x-musepack',
  '.mp+': 'audio/x-musepack',
  '.mpp': 'audio/x-musepack',
  '.ac3': 'audio/ac3',
  '.eac3': 'audio/eac3',
  '.ec3': 'audio/eac3',
  '.dts': 'audio/vnd.dts',
  '.dtshd': 'audio/vnd.dts.hd',
  '.amr': 'audio/amr',
  '.awb': 'audio/amr-wb',
  '.caf': 'audio/x-caf',
  '.mka': 'audio/x-matroska',
  '.ra': 'audio/x-pn-realaudio',
  '.rmj': 'audio/x-pn-realaudio',
  '.spx': 'audio/ogg',
  '.tta': 'audio/x-tta',
  '.tak': 'audio/x-tak',
  '.dsf': 'audio/x-dsf',
  '.dff': 'audio/x-dff',
  '.mlp': 'audio/x-mlp',
  '.thd': 'audio/x-truehd',
  '.gsm': 'audio/x-gsm',
  '.qcp': 'audio/qcelp',
  '.au': 'audio/basic',
  '.snd': 'audio/basic',
  '.voc': 'audio/x-voc',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.kar': 'audio/midi',
  // Плейлисти та розділи (7 форматів)
  '.m3u': 'audio/x-mpegurl; charset=utf-8',
  '.xspf': 'application/xspf+xml; charset=utf-8',
  '.pls': 'audio/x-scpls; charset=utf-8',
  '.asx': 'video/x-ms-asf; charset=utf-8',
  '.wpl': 'application/vnd.ms-wpl; charset=utf-8',
  '.b4s': 'application/xml; charset=utf-8',
  '.smil': 'application/smil+xml; charset=utf-8',
  '.cue': 'text/plain; charset=utf-8',
  // Субтитри та тексти (18 форматів)
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.ass': 'text/plain; charset=utf-8',
  '.ssa': 'text/plain; charset=utf-8',
  '.sbv': 'text/plain; charset=utf-8',
  '.ttml': 'application/ttml+xml; charset=utf-8',
  '.dfxp': 'application/ttml+xml; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.lrc': 'text/plain; charset=utf-8',
  '.sub': 'text/plain; charset=utf-8',
  '.smi': 'application/smil+xml; charset=utf-8',
  '.sami': 'application/smil+xml; charset=utf-8',
  '.stl': 'text/plain; charset=utf-8',
  '.rt': 'text/vnd.rn-realtext; charset=utf-8',
  '.jss': 'text/plain; charset=utf-8',
  '.scc': 'text/plain; charset=utf-8',
  '.usf': 'application/xml; charset=utf-8',
  '.pjs': 'text/plain; charset=utf-8',
  '.aqt': 'text/plain; charset=utf-8',
  '.mpl': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  // Зображення
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const TRANSCODE_VIDEO_EXTS = new Set([
  '.avi', '.divx', '.xvid', '.wmv', '.asf', '.vob', '.ifo', '.dat', '.svcd',
  '.evo', '.vro', '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v', '.mp2v', '.mpv',
  '.3gp', '.3g2', '.3gpp', '.rm', '.rmvb', '.rv', '.mxf', '.gxf', '.dv', '.dif',
  '.wtv', '.dvr-ms', '.tivo', '.rec', '.pvr', '.amv', '.mtv', '.nsv', '.vivo',
  '.viv', '.smk', '.bik', '.bk2', '.roq', '.fli', '.flc', '.swf', '.ivf', '.y4m',
  '.nut', '.mjpg', '.mjpeg', '.mkv', '.mov', '.flv', '.f4v', '.ts', '.m2ts',
  '.mts', '.tod', '.ogm', '.gif', '.apng',
]);

const TRANSCODE_AUDIO_EXTS = new Set([
  '.wma', '.aiff', '.aif', '.aifc', '.au', '.snd', '.voc', '.alac', '.ape',
  '.wv', '.wvc', '.shn', '.tta', '.tak', '.ac3', '.eac3', '.ec3', '.dts',
  '.dtshd', '.amr', '.awb', '.caf', '.mka', '.ra', '.rmj', '.dsf', '.dff',
  '.mlp', '.thd', '.mpc', '.mp+', '.mpp', '.spx', '.gsm', '.qcp', '.mp2',
  '.mp1', '.mpa',
]);

function handleTranscodeRequest(req, res, pathname) {
  const relPath = pathname.slice('/__transcode/'.length).replace(/^\/+/, '');
  if (!relPath) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  // Безпечно обмежуємо транскодування виключно каталогом media/
  const cleanRel = relPath.startsWith('media/') ? relPath.slice('media/'.length) : relPath;
  const resolved = path.resolve(MEDIA_DIR, cleanRel);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  if (!TRANSCODE_VIDEO_EXTS.has(ext) && !TRANSCODE_AUDIO_EXTS.has(ext)) {
    res.writeHead(415, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Unsupported Media Type for transcoding');
    return;
  }

  const audioOnly = TRANSCODE_AUDIO_EXTS.has(ext);
  const outContentType = audioOnly ? 'audio/mp4' : 'video/mp4';

  if (req.method === 'HEAD') {
    res.writeHead(200, { 'Content-Type': outContentType, 'Cache-Control': 'no-cache' });
    res.end();
    return;
  }

  const ffArgs = audioOnly
    ? [
        '-hide_banner',
        '-loglevel', 'error',
        '-i', resolved,
        '-vn',
        '-c:a', 'aac',
        '-b:a', '160k',
        '-movflags', 'frag_keyframe+empty_moov',
        '-f', 'mp4',
        'pipe:1',
      ]
    : [
        '-hide_banner',
        '-loglevel', 'error',
        '-i', resolved,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '160k',
        '-movflags', 'frag_keyframe+empty_moov',
        '-f', 'mp4',
        'pipe:1',
      ];

  const ff = spawn('ffmpeg', ffArgs, { stdio: ['ignore', 'pipe', 'ignore'] });

  let headerSent = false;
  ff.on('error', () => {
    if (!headerSent && !res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('FFmpeg unavailable');
    }
  });

  ff.stdout.once('data', (firstChunk) => {
    headerSent = true;
    res.writeHead(200, {
      'Content-Type': outContentType,
      'Cache-Control': 'no-cache',
    });
    res.write(firstChunk);
    ff.stdout.pipe(res);
  });

  ff.on('close', (code) => {
    if (!headerSent && !res.headersSent) {
      res.writeHead(code === 0 ? 204 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end();
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  req.on('close', () => {
    try {
      ff.kill('SIGKILL');
    } catch {
      /* Процес уже завершено */
    }
  });
}

const server = http.createServer((req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname.startsWith('/__transcode/')) {
      handleTranscodeRequest(req, res, pathname);
      return;
    }

    if (pathname === '/favicon.ico') {
      pathname = '/icons/vydyvo.ico';
    }

    if (pathname.endsWith('/')) pathname += 'index.html';

    let resolved = path.resolve(__dirname, `.${pathname}`);
    if (!resolved.startsWith(__dirname + path.sep) && resolved !== __dirname) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      resolved = path.join(resolved, 'index.html');
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(resolved).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Vydyvo server listening at http://${HOST}:${PORT}`);
});
