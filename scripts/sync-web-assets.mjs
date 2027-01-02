#!/usr/bin/env node
/**
 * Універсальний скрипт синхронізації веб-ядра «Видиво» у платформні збірки
 * (Linux/Windows Go, Electron, Android, iOS/iPadOS).
 *
 * Використання:
 *   node scripts/sync-web-assets.mjs <target-dir> [--no-webm]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const CORE_FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'favicon.ico'];
const CORE_DIRS = ['styles', 'src', 'icons', 'media', 'vendor', 'legacy', 'retro'];

function parseArgs(argv) {
  const args = argv.slice(2);
  let targetArg = null;
  let noWebm = false;
  let help = false;

  for (const arg of args) {
    if (arg === '--no-webm') {
      noWebm = true;
    } else if (arg === '-h' || arg === '--help') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`Невідомий прапорець: ${arg}`);
    } else if (!targetArg) {
      targetArg = arg;
    } else {
      throw new Error(`Зайвий позиційний аргумент: ${arg}`);
    }
  }

  return { targetArg, noWebm, help };
}

function shouldSkipFile(relPath, { noWebm }) {
  const base = path.basename(relPath);
  if (base === '.DS_Store' || base === 'Thumbs.db' || base === '.gitkeep') {
    return true;
  }
  if (noWebm && relPath.toLowerCase().endsWith('.webm')) {
    return true;
  }
  return false;
}

function copyFileEntry(srcPath, destPath, stats) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
  const st = fs.statSync(destPath);
  stats.files += 1;
  stats.bytes += st.size;
}

function copyDirRecursive(srcDir, destDir, relPrefix, options, stats) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, relPath, options, stats);
    } else if (entry.isFile()) {
      if (shouldSkipFile(relPath, options)) {
        stats.skipped += 1;
        continue;
      }
      copyFileEntry(srcPath, destPath, stats);
    }
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv);
  } catch (err) {
    console.error(`Помилка: ${err.message}`);
    console.error('Використання: node scripts/sync-web-assets.mjs <target-dir> [--no-webm]');
    process.exit(1);
  }

  if (parsed.help || !parsed.targetArg) {
    console.log('Використання: node scripts/sync-web-assets.mjs <target-dir> [--no-webm]');
    console.log('  --no-webm   Виключити .webm файли (для Android/iOS/Go де H.264 MP4 працює нативно)');
    process.exit(parsed.help ? 0 : 1);
  }

  const targetDir = path.resolve(process.cwd(), parsed.targetArg);
  if (targetDir === ROOT_DIR || ROOT_DIR.startsWith(targetDir + path.sep)) {
    console.error(`Відмова: цільова директорія (${targetDir}) не може збігатися з коренем проєкту або бути його батьком.`);
    process.exit(1);
  }

  // Чиста синхронізація, щоб не залишалися застарілі або виключені (.webm) файли
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDir, { recursive: true });

  const stats = { files: 0, skipped: 0, bytes: 0 };

  for (const fileName of CORE_FILES) {
    const srcPath = path.join(ROOT_DIR, fileName);
    if (!fs.existsSync(srcPath)) {
      console.error(`Помилка: відсутній обов'язковий файл ${fileName}`);
      process.exit(1);
    }
    copyFileEntry(srcPath, path.join(targetDir, fileName), stats);
  }

  for (const dirName of CORE_DIRS) {
    const srcDir = path.join(ROOT_DIR, dirName);
    if (!fs.existsSync(srcDir)) {
      console.error(`Помилка: відсутня обов'язкова директорія ${dirName}/`);
      process.exit(1);
    }
    copyDirRecursive(srcDir, path.join(targetDir, dirName), dirName, { noWebm: parsed.noWebm }, stats);
  }

  const relTarget = path.relative(ROOT_DIR, targetDir) || targetDir;
  console.log(
    `[sync-web-assets] Синхронізовано ${stats.files} файлів (${formatBytes(stats.bytes)}) -> ${relTarget}` +
      (parsed.noWebm ? ` (пропущено .webm/службових: ${stats.skipped})` : ''),
  );
}

main();
