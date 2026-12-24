'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const HOST = '127.0.0.1';
const VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|mov|mkv|m4v)$/i;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {http.Server | null} */
let localServer = null;
let serverBaseUrl = '';
/** @type {Map<string, string>} token -> absolute file path */
const externalFiles = new Map();
/** @type {string[]} */
const pendingFilePaths = [];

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

    fs.createReadStream(filePath, { start, end }).pipe(res);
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

  fs.createReadStream(filePath).pipe(res);
}

function startLocalServer(webRoot) {
  return new Promise((resolve, reject) => {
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

    server.on('error', reject);
    server.listen(0, HOST, () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Не вдалося отримати порт локального сервера'));
        return;
      }
      resolve({ server, baseUrl: `http://${HOST}:${addr.port}` });
    });
  });
}

function extractVideoFilesFromArgv(argv) {
  const candidates = [];
  // У спакованому додатку перший аргумент — бінарник; у dev-режимі — electron + точка входу
  const startIdx = app.isPackaged ? 1 : 2;
  for (let i = startIdx; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg || arg.startsWith('-')) continue;
    const resolved = path.resolve(arg);
    if (VIDEO_EXT_RE.test(resolved) && fs.existsSync(resolved)) {
      try {
        if (fs.statSync(resolved).isFile()) {
          candidates.push(resolved);
        }
      } catch {
        // Пропускаємо недоступні шляхи
      }
    }
  }
  return candidates;
}

function registerAndOpenLocalVideo(filePath) {
  if (!serverBaseUrl || !mainWindow || mainWindow.isDestroyed()) {
    pendingFilePaths.push(filePath);
    return;
  }

  const token = crypto.randomBytes(16).toString('hex');
  externalFiles.set(token, filePath);

  const fileName = path.basename(filePath);
  const title = fileName.replace(VIDEO_EXT_RE, '').replace(/[_-]+/g, ' ').trim() || fileName;
  const streamUrl = `${serverBaseUrl}/__external/${token}/${encodeURIComponent(fileName)}`;

  mainWindow.webContents.send('vydyvo:open-external-video', {
    url: streamUrl,
    title,
  });
}

async function showOpenVideoDialog() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Відкрити відео у «Видиво»',
    buttonLabel: 'Відкрити',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Відеофайли',
        extensions: ['mp4', 'webm', 'ogg', 'ogv', 'mkv', 'mov', 'm4v'],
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
                'Десктопний відеоплеєр із підтримкою MP4/WebM, українських субтитрів (.vtt/.srt), розділів, закладок та A–B циклу.',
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
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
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
    while (pendingFilePaths.length > 0) {
      const nextFile = pendingFilePaths.shift();
      if (nextFile) {
        registerAndOpenLocalVideo(nextFile);
      }
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  void win.loadURL(`${serverBaseUrl}/`);
}

// Один екземпляр застосунку: повторний запуск з відеофайлом відкриває його в поточному вікні
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const files = extractVideoFilesFromArgv(commandLine);
    for (const filePath of files) {
      registerAndOpenLocalVideo(filePath);
    }
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (VIDEO_EXT_RE.test(filePath) && fs.existsSync(filePath)) {
      registerAndOpenLocalVideo(filePath);
    }
  });

  ipcMain.handle('vydyvo:open-file-dialog', async () => {
    await showOpenVideoDialog();
  });

  app.whenReady().then(async () => {
    const cliFiles = extractVideoFilesFromArgv(process.argv);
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
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });
}
