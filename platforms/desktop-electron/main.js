'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { fileURLToPath } = require('node:url');

const HOST = '127.0.0.1';
const PREFERRED_PORT = 41732;

const VIDEO_TRANSCODE_EXTS = new Set([
  '.avi', '.divx', '.xvid', '.wmv', '.asf', '.vob', '.ifo', '.dat', '.svcd',
  '.evo', '.vro', '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v', '.mp2v', '.mpv',
  '.3gp', '.3g2', '.3gpp', '.rm', '.rmvb', '.rv', '.mxf', '.gxf', '.dv', '.dif',
  '.wtv', '.dvr-ms', '.tivo', '.rec', '.pvr', '.amv', '.mtv', '.nsv', '.vivo',
  '.viv', '.smk', '.bik', '.bk2', '.roq', '.fli', '.flc', '.swf', '.ivf', '.y4m',
  '.nut', '.mjpg', '.mjpeg', '.tod', '.ogm', '.f4v', '.gif', '.apng',
]);

const AUDIO_TRANSCODE_EXTS = new Set([
  '.wma', '.aiff', '.aif', '.aifc', '.au', '.snd', '.voc', '.alac', '.ape',
  '.wv', '.wvc', '.shn', '.tta', '.tak', '.ac3', '.eac3', '.ec3', '.dts',
  '.dtshd', '.amr', '.awb', '.caf', '.mka', '.ra', '.rmj', '.dsf', '.dff',
  '.mlp', '.thd', '.mpc', '.mp+', '.mpp', '.spx', '.gsm', '.qcp', '.mp2',
  '.mp1', '.mpa',
]);

const SUPPORTED_EXTS = new Set([
  // Відео та контейнери всіх часів (60+)
  '.mp4', '.m4v', '.webm', '.ogg', '.ogv', '.ogm', '.mov', '.qt', '.mkv', '.mk3d',
  '.m3u8', '.mpd', '.m4s', '.flv', '.f4v', '.ts', '.m2ts', '.mts', '.tod', '.trp', '.tp',
  '.avi', '.divx', '.xvid', '.wmv', '.asf', '.vob', '.ifo', '.dat', '.svcd', '.evo', '.vro',
  '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v', '.mp2v', '.mpv', '.3gp', '.3g2', '.3gpp',
  '.rm', '.rmvb', '.rv', '.mxf', '.gxf', '.dv', '.dif', '.wtv', '.dvr-ms', '.tivo',
  '.rec', '.pvr', '.amv', '.mtv', '.nsv', '.vivo', '.viv', '.smk', '.bik', '.bk2',
  '.roq', '.fli', '.flc', '.swf', '.ivf', '.y4m', '.nut', '.mjpg', '.mjpeg', '.gif', '.apng',
  // Аудіо всіх часів (45+)
  '.mp3', '.mp2', '.mp1', '.mpa', '.flac', '.wav', '.m4a', '.m4b', '.m4r', '.aac',
  '.opus', '.oga', '.spx', '.wma', '.aiff', '.aif', '.aifc', '.au', '.snd', '.voc',
  '.mid', '.midi', '.kar', '.alac', '.ape', '.wv', '.wvc', '.shn', '.ac3', '.eac3',
  '.ec3', '.dts', '.dtshd', '.amr', '.awb', '.caf', '.mka', '.ra', '.rmj', '.dsf',
  '.dff', '.mlp', '.thd', '.mpc', '.mp+', '.mpp', '.gsm', '.qcp', '.tta', '.tak',
  // Плейлисти (7+)
  '.m3u', '.xspf', '.pls', '.asx', '.wpl', '.b4s', '.smil', '.cue',
  // Субтитри та тексти (18+)
  '.vtt', '.srt', '.ass', '.ssa', '.sbv', '.ttml', '.dfxp', '.lrc', '.sub',
  '.smi', '.sami', '.stl', '.rt', '.jss', '.scc', '.usf', '.pjs', '.aqt', '.mpl', '.txt',
]);

const MEDIA_EXT_RE = /\.(mp4|m4v|webm|ogg|ogv|ogm|mov|qt|mkv|mk3d|m3u8|mpd|m4s|flv|f4v|ts|m2ts|mts|tod|trp|tp|avi|divx|xvid|wmv|asf|vob|ifo|dat|svcd|evo|vro|mpg|mpeg|mpe|m1v|m2v|mp2v|mpv|3gp|3g2|3gpp|rm|rmvb|rv|mxf|gxf|dv|dif|wtv|dvr-ms|tivo|rec|pvr|amv|mtv|nsv|vivo|viv|smk|bik|bk2|roq|fli|flc|swf|ivf|y4m|nut|mjpg|mjpeg|gif|apng|m3u|xspf|pls|asx|wpl|b4s|smil|cue|mp3|mp2|mp1|mpa|flac|wav|m4a|m4b|m4r|aac|opus|oga|spx|wma|aiff|aif|aifc|au|snd|voc|mid|midi|kar|alac|ape|wv|wvc|shn|ac3|eac3|ec3|dts|dtshd|amr|awb|caf|mka|ra|rmj|dsf|dff|mlp|thd|mpc|mp\+|mpp|gsm|qcp|tta|tak)$/i;

// Нативний Wayland і коректне дробове масштабування на Linux
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  if (typeof app.setDesktopName === 'function') {
    app.setDesktopName('vydyvo.desktop');
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  // Відео та потоки (1989–2027)
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.qt': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mk3d': 'video/x-matroska',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.ogm': 'video/ogg',
  '.m3u8': 'application/vnd.apple.mpegurl',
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
  '.m1v': 'video/mpeg',
  '.m2v': 'video/mpeg',
  '.mp2v': 'video/mpeg',
  '.mpe': 'video/mpeg',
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
  '.swf': 'application/x-shockwave-flash',
  '.ivf': 'video/x-ivf',
  '.y4m': 'video/x-yuv4mpeg',
  '.nut': 'video/x-nut',
  '.mjpg': 'video/x-motion-jpeg',
  '.mjpeg': 'video/x-motion-jpeg',
  '.gif': 'image/gif',
  '.apng': 'image/apng',
  // Плейлисти
  '.m3u': 'audio/x-mpegurl',
  '.xspf': 'application/xspf+xml',
  '.pls': 'audio/x-scpls',
  '.asx': 'video/x-ms-asf',
  '.wpl': 'application/vnd.ms-wpl',
  '.b4s': 'application/xml; charset=utf-8',
  '.smil': 'application/smil+xml; charset=utf-8',
  '.cue': 'application/x-cue; charset=utf-8',
  // Субтитри та тексти (18 форматів)
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.ass': 'text/plain; charset=utf-8',
  '.ssa': 'text/plain; charset=utf-8',
  '.sbv': 'text/plain; charset=utf-8',
  '.ttml': 'application/ttml+xml; charset=utf-8',
  '.dfxp': 'application/ttml+xml; charset=utf-8',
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
  '.opus': 'audio/opus',
  '.oga': 'audio/ogg',
  '.spx': 'audio/ogg',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.aifc': 'audio/aiff',
  '.au': 'audio/basic',
  '.snd': 'audio/basic',
  '.voc': 'audio/x-voc',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.kar': 'audio/midi',
  '.alac': 'audio/mp4',
  '.ape': 'audio/x-ape',
  '.wv': 'audio/wavpack',
  '.wvc': 'audio/wavpack',
  '.shn': 'audio/x-shorten',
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
  '.dsf': 'audio/x-dsf',
  '.dff': 'audio/x-dff',
  '.mlp': 'audio/x-mlp',
  '.thd': 'audio/x-truehd',
  '.mpc': 'audio/x-musepack',
  '.mp+': 'audio/x-musepack',
  '.mpp': 'audio/x-musepack',
  '.gsm': 'audio/x-gsm',
  '.qcp': 'audio/qcelp',
  '.tta': 'audio/x-tta',
  '.tak': 'audio/x-tak',
  // Зображення
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
};

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {http.Server | null} */
let localServer = null;
let serverBaseUrl = '';
let isWindowLoaded = false;
/** @type {Map<string, string>} token -> absolute file path */
const externalFiles = new Map();
/** @type {string[]} */
const pendingFilePaths = [];
/** @type {Set<import('node:child_process').ChildProcess>} */
const activeTranscodes = new Set();
/** @type {string | null | undefined} */
let cachedFfmpegPath;

function findFfmpeg() {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;

  const envPath = process.env.FFMPEG_PATH;
  if (envPath && fs.existsSync(envPath)) {
    cachedFfmpegPath = envPath;
    return cachedFfmpegPath;
  }

  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, ['ffmpeg'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    });
    const first = out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && fs.existsSync(line));
    if (first) {
      cachedFfmpegPath = first;
      return cachedFfmpegPath;
    }
  } catch {
    /* ffmpeg не знайдено у PATH */
  }

  const fallbackCandidates =
    process.platform === 'darwin'
      ? ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg']
      : process.platform === 'win32'
        ? [
            'C:\\ffmpeg\\bin\\ffmpeg.exe',
            path.join(process.env.ProgramFiles || '', 'ffmpeg', 'bin', 'ffmpeg.exe'),
          ]
        : ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg'];

  for (const candidate of fallbackCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      cachedFfmpegPath = candidate;
      return cachedFfmpegPath;
    }
  }

  cachedFfmpegPath = null;
  return null;
}

function isAudioTranscodeExt(ext) {
  return AUDIO_TRANSCODE_EXTS.has(ext.toLowerCase());
}

function isTranscodeNeeded(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return VIDEO_TRANSCODE_EXTS.has(ext) || AUDIO_TRANSCODE_EXTS.has(ext);
}

function streamTranscodedFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ffmpegPath = findFfmpeg();
  if (!ffmpegPath) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ffmpeg not available');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const audioOnly = isAudioTranscodeExt(ext);
  const headers = {
    'Content-Type': audioOnly ? 'audio/mp4' : 'video/mp4',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const args = audioOnly
    ? [
        '-v', 'error',
        '-i', filePath,
        '-vn',
        '-c:a', 'aac',
        '-b:a', '160k',
        '-movflags', 'frag_keyframe+empty_moov',
        '-f', 'mp4',
        'pipe:1',
      ]
    : [
        '-v', 'error',
        '-i', filePath,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '160k',
        '-movflags', 'frag_keyframe+empty_moov',
        '-f', 'mp4',
        'pipe:1',
      ];

  const child = spawn(ffmpegPath, args, {
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });
  activeTranscodes.add(child);

  let cleanedUp = false;
  const killChild = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    activeTranscodes.delete(child);
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill('SIGKILL');
      } catch {
        /* Процес уже завершився */
      }
    }
  };

  res.on('close', killChild);
  req.on('aborted', killChild);
  child.on('exit', () => {
    activeTranscodes.delete(child);
  });
  child.on('error', () => {
    killChild();
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end();
  });

  res.writeHead(200, headers);
  child.stdout.pipe(res);
}

function resolveWebRoot() {
  const bundled = path.join(__dirname, 'web');
  if (fs.existsSync(path.join(bundled, 'index.html'))) {
    return bundled;
  }
  return path.resolve(__dirname, '../..');
}

function resolveAppIcon() {
  const webRoot = resolveWebRoot();
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(webRoot, 'icons', 'vydyvo.ico'),
          path.resolve(__dirname, '../../icons/vydyvo.ico'),
        ]
      : [
          path.join(webRoot, 'icons', 'icon-512.png'),
          path.resolve(__dirname, '../../icons/icon-512.png'),
        ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function pipeFileStream(filePath, options, res) {
  const stream = fs.createReadStream(filePath, options);
  const cleanup = () => {
    if (!stream.destroyed) {
      stream.destroy();
    }
  };
  res.on('close', cleanup);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end();
  });
  stream.pipe(res);
}

function streamFileWithRange(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }

    let start;
    let end;
    if (match[1] === '' && match[2] !== '') {
      const suffix = parseInt(match[2], 10);
      start = Math.max(0, stat.size - suffix);
      end = stat.size - 1;
    } else {
      start = match[1] ? parseInt(match[1], 10) : 0;
      end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start >= stat.size || start > end) {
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
      'X-Content-Type-Options': 'nosniff',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    pipeFileStream(filePath, { start, end }, res);
    return;
  }

  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  pipeFileStream(filePath, undefined, res);
}

function listenWithPreferredPort(server, preferredPort) {
  return new Promise((resolve, reject) => {
    const attempt = (port, allowFallback) => {
      const onError = (err) => {
        server.off('listening', onListening);
        if (allowFallback && port !== 0) {
          attempt(0, false);
          return;
        }
        reject(err);
      };

      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Не вдалося отримати порт локального сервера'));
          return;
        }
        resolve(`http://${HOST}:${addr.port}`);
      };

      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, HOST);
    };

    attempt(preferredPort, true);
  });
}

async function startLocalServer(webRoot) {
  const normalizedRoot = path.resolve(webRoot);
  const server = http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' });
        res.end('Method Not Allowed');
        return;
      }

      const reqUrl = new URL(req.url || '/', `http://${HOST}`);
      let pathname = decodeURIComponent(reqUrl.pathname);

      // Потокова віддача локальних відеофайлів, відкритих через CLI або меню «Файл»
      if (pathname.startsWith('/__external/')) {
        const parts = pathname.slice('/__external/'.length).split('/');
        const token = parts[0];
        const externalPath = externalFiles.get(token);
        if (!externalPath) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        streamFileWithRange(req, res, externalPath);
        return;
      }

      // On-the-fly ffmpeg транскодування рідкісних відео/аудіо форматів або MKV з AC-3/DTS
      if (pathname.startsWith('/__transcode/')) {
        const parts = pathname.slice('/__transcode/'.length).split('/');
        const token = parts[0];
        const externalPath = externalFiles.get(token);
        if (!externalPath) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        streamTranscodedFile(req, res, externalPath);
        return;
      }

      if (pathname === '/') {
        pathname = '/index.html';
      }

      const resolved = path.resolve(normalizedRoot, `.${pathname}`);
      if (!resolved.startsWith(normalizedRoot + path.sep) && resolved !== normalizedRoot) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      streamFileWithRange(req, res, resolved);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
    }
  });

  const baseUrl = await listenWithPreferredPort(server, PREFERRED_PORT);
  return { server, baseUrl };
}

function normalizeFileArg(rawArg, workingDirectory) {
  if (!rawArg || rawArg.startsWith('-')) return null;

  let candidate = rawArg;
  if (/^file:\/\//i.test(candidate)) {
    try {
      candidate = fileURLToPath(candidate);
    } catch {
      return null;
    }
  }

  const baseDir = workingDirectory && typeof workingDirectory === 'string'
    ? workingDirectory
    : process.cwd();
  const resolved = path.resolve(baseDir, candidate);

  const ext = path.extname(resolved).toLowerCase();
  if (!SUPPORTED_EXTS.has(ext) || !MEDIA_EXT_RE.test(resolved) || !fs.existsSync(resolved)) {
    return null;
  }

  try {
    if (fs.statSync(resolved).isFile()) {
      return resolved;
    }
  } catch {
    return null;
  }
  return null;
}

function extractVideoFilesFromArgv(argv, workingDirectory = process.cwd()) {
  const candidates = [];
  // У спакованому додатку перший аргумент — бінарник; у dev-режимі — electron + точка входу
  const startIdx = app.isPackaged ? 1 : 2;
  for (let i = startIdx; i < argv.length; i += 1) {
    const resolved = normalizeFileArg(argv[i], workingDirectory);
    if (resolved) {
      candidates.push(resolved);
    }
  }
  return candidates;
}

function dispatchExternalVideoToRenderer(streamUrl, title, opts = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const script = `(() => {
    const url = ${JSON.stringify(streamUrl)};
    const title = ${JSON.stringify(title)};
    const opts = ${JSON.stringify(opts)};
    if (typeof window.__vydyvoOpenExternal === 'function') {
      window.__vydyvoOpenExternal(url, title, opts);
    } else {
      window.__vydyvoPendingExternal = window.__vydyvoPendingExternal || [];
      window.__vydyvoPendingExternal.push({ url, title, opts });
    }
  })();`;
  mainWindow.webContents.executeJavaScript(script).catch(() => {
    /* Вікно могло закритися під час асинхронного виклику */
  });
}

function registerAndOpenLocalVideo(filePath) {
  if (!serverBaseUrl || !mainWindow || mainWindow.isDestroyed() || !isWindowLoaded) {
    pendingFilePaths.push(filePath);
    return;
  }

  const token = crypto.randomBytes(16).toString('hex');
  externalFiles.set(token, filePath);

  const fileName = path.basename(filePath);
  const title = fileName.replace(MEDIA_EXT_RE, '').replace(/[_-]+/g, ' ').trim() || fileName;
  const externalUrl = `${serverBaseUrl}/__external/${token}/${encodeURIComponent(fileName)}`;
  const hasFfmpeg = Boolean(findFfmpeg());
  const transcodeUrl = hasFfmpeg ? `${serverBaseUrl}/__transcode/${token}` : undefined;
  const streamUrl = hasFfmpeg && isTranscodeNeeded(filePath) ? transcodeUrl : externalUrl;
  const opts = transcodeUrl ? { transcodeUrl } : {};

  dispatchExternalVideoToRenderer(streamUrl, title, opts);
}

async function showOpenVideoDialog() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Відкрити відео, аудіо або плейлист у «Видиво»',
    buttonLabel: 'Відкрити',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Усі підтримувані медіа та плейлисти (65+ форматів)',
        extensions: [
          'mp4', 'm4v', 'webm', 'ogg', 'ogv', 'ogm', 'mkv', 'mk3d', 'mov', 'qt',
          'm3u8', 'mpd', 'm4s', 'flv', 'f4v', 'ts', 'm2ts', 'mts',
          'avi', 'divx', 'xvid', 'wmv', 'asf', 'vob', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'rm', 'rmvb', 'mxf', 'dv', 'wtv', 'dvr-ms', 'amv',
          'm3u', 'xspf', 'pls', 'asx', 'wpl', 'cue',
          'mp3', 'flac', 'wav', 'm4a', 'm4b', 'aac', 'opus', 'oga', 'wma', 'aiff', 'aif', 'alac', 'ape', 'wv', 'ac3', 'eac3', 'dts', 'amr', 'caf', 'mka', 'dsf', 'dff', 'mpc', 'tta', 'tak',
        ],
      },
      {
        name: 'Відеофайли та потоки (HLS / DASH / FLV / AVI / WMV / MKV)',
        extensions: [
          'mp4', 'm4v', 'webm', 'ogg', 'ogv', 'ogm', 'mkv', 'mk3d', 'mov', 'qt',
          'm3u8', 'mpd', 'm4s', 'flv', 'f4v', 'ts', 'm2ts', 'mts',
          'avi', 'divx', 'xvid', 'wmv', 'asf', 'vob', 'mpg', 'mpeg', 'm2v', '3gp', '3g2', 'rm', 'rmvb', 'mxf', 'dv', 'wtv', 'dvr-ms', 'amv',
        ],
      },
      {
        name: 'Плейлисти (M3U / XSPF / PLS / ASX / WPL / CUE)',
        extensions: ['m3u', 'm3u8', 'xspf', 'pls', 'asx', 'wpl', 'cue'],
      },
      {
        name: 'Аудіофайли (MP3 / FLAC / Opus / AAC / WMA / APE / AC-3 / DTS)',
        extensions: [
          'mp3', 'flac', 'wav', 'm4a', 'm4b', 'aac', 'opus', 'oga', 'ogg',
          'wma', 'aiff', 'aif', 'alac', 'ape', 'wv', 'ac3', 'eac3', 'dts', 'amr', 'caf', 'mka', 'dsf', 'dff', 'mpc', 'tta', 'tak',
        ],
      },
      { name: 'Усі файли', extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePaths.length) return;
  for (const filePath of result.filePaths) {
    registerAndOpenLocalVideo(filePath);
  }
}

function buildAppMenu() {
  const template = [
    {
      label: 'Файл',
      submenu: [
        {
          label: 'Відкрити відео…',
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            void showOpenVideoDialog();
          },
        },
        {
          label: 'Відкрити за посиланням…',
          accelerator: 'CmdOrCtrl+U',
          click: () => {
            mainWindow?.webContents.send('vydyvo:trigger-ui', 'btn-open-url');
          },
        },
        {
          label: 'Додати субтитри…',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => {
            mainWindow?.webContents.send('vydyvo:trigger-ui', 'btn-add-subtitles');
          },
        },
        { type: 'separator' },
        {
          label: 'Вихід',
          accelerator: 'CmdOrCtrl+Q',
          role: 'quit',
        },
      ],
    },
    {
      label: 'Вигляд',
      submenu: [
        {
          label: 'Оновити',
          accelerator: 'CmdOrCtrl+R',
          role: 'reload',
        },
        {
          label: 'Повний екран',
          accelerator: process.platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11',
          role: 'togglefullscreen',
        },
        { type: 'separator' },
        {
          label: 'Збільшити масштаб',
          accelerator: 'CmdOrCtrl+=',
          role: 'zoomIn',
        },
        {
          label: 'Зменшити масштаб',
          accelerator: 'CmdOrCtrl+-',
          role: 'zoomOut',
        },
        {
          label: 'Скинути масштаб',
          accelerator: 'CmdOrCtrl+0',
          role: 'resetZoom',
        },
        { type: 'separator' },
        {
          label: 'Інструменти розробника',
          accelerator: 'CmdOrCtrl+Shift+I',
          role: 'toggleDevTools',
        },
      ],
    },
    {
      label: 'Довідка',
      submenu: [
        {
          label: 'Гарячі клавіші',
          accelerator: 'F1',
          click: () => {
            mainWindow?.webContents.send('vydyvo:trigger-ui', 'btn-shortcuts');
          },
        },
        { type: 'separator' },
        {
          label: 'Про «Видиво»',
          click: () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            void dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Про «Видиво»',
              message: 'Видиво — Український відеоплеєр',
              detail:
                `Версія: ${app.getVersion()}\n` +
                'Універсальний десктопний відеоплеєр: 40+ відеоформатів, 25+ аудіоформатів, потоки HLS/DASH/FLV/TS, 14 форматів субтитрів, 5 форматів плейлистів та локальний ffmpeg-транскодер.',
              buttons: ['Гаразд'],
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const initialWidth = Math.max(360, Math.min(1360, workArea.width - 24));
  const initialHeight = Math.max(480, Math.min(860, workArea.height - 24));

  const win = new BrowserWindow({
    width: initialWidth,
    height: initialHeight,
    minWidth: 360,
    minHeight: 480,
    title: 'Видиво — Український відеоплеєр',
    backgroundColor: '#111315',
    icon: resolveAppIcon(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow = win;
  isWindowLoaded = false;

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(serverBaseUrl)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(serverBaseUrl)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url);
      }
    }
  });

  win.webContents.on('did-finish-load', () => {
    isWindowLoaded = true;
    while (pendingFilePaths.length > 0) {
      const nextFile = pendingFilePaths.shift();
      if (nextFile) {
        registerAndOpenLocalVideo(nextFile);
      }
    }
  });

  win.on('closed', () => {
    isWindowLoaded = false;
    mainWindow = null;
  });

  void win.loadURL(`${serverBaseUrl}/`);
}

// Один екземпляр застосунку: повторний запуск з відеофайлом відкриває його в поточному вікні
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine, workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const files = extractVideoFilesFromArgv(commandLine, workingDirectory);
    for (const filePath of files) {
      registerAndOpenLocalVideo(filePath);
    }
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    const normalized = normalizeFileArg(filePath, process.cwd());
    if (normalized) {
      registerAndOpenLocalVideo(normalized);
    }
  });

  ipcMain.handle('vydyvo:open-file-dialog', async () => {
    await showOpenVideoDialog();
  });

  app.whenReady().then(async () => {
    const cliFiles = extractVideoFilesFromArgv(process.argv, process.cwd());
    for (const filePath of cliFiles) {
      pendingFilePaths.push(filePath);
    }

    const webRoot = resolveWebRoot();
    const started = await startLocalServer(webRoot);
    localServer = started.server;
    serverBaseUrl = started.baseUrl;

    buildAppMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    for (const child of activeTranscodes) {
      try {
        child.kill('SIGKILL');
      } catch {
        /* Ігноруємо помилки при завершенні ffmpeg */
      }
    }
    activeTranscodes.clear();
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });
}
