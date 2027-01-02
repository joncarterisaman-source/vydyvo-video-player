#!/usr/bin/env bash
# Збірка нативних пакетів «Видиво» v1.5.0 для Samsung Tizen TV (.wgt) та LG webOS TV (.zip / готовий каталог для ares-package .ipk)
# Використання:
#   ./build-smart-tv.sh [--out <dir>]

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${SCRIPT_DIR}/dist"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out)
      OUT_DIR="${2:-}"
      if [[ -z "${OUT_DIR}" ]]; then
        echo "Помилка: вкажіть директорію після --out" >&2
        exit 1
      fi
      shift 2
      ;;
    -h|--help)
      echo "Використання: $0 [--out <dir>]"
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $1" >&2
      exit 1
      ;;
  esac
done

mkdir -p "${OUT_DIR}"
OUT_DIR="$(cd -- "${OUT_DIR}" && pwd)"

STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/vydyvo-smart-tv.XXXXXX")"
trap 'rm -rf "${STAGE_DIR}"' EXIT

WEB_STAGE="${STAGE_DIR}/web"
TIZEN_STAGE="${STAGE_DIR}/tizen"
WEBOS_STAGE="${STAGE_DIR}/webos"

echo "[1/3] Синхронізація веб-асетів (--no-webm для Smart TV)..."
node "${PROJECT_ROOT}/scripts/sync-web-assets.mjs" "${WEB_STAGE}" --no-webm

echo "[2/3] Пакування Samsung Tizen TV (.wgt)..."
mkdir -p "${TIZEN_STAGE}"
cp -R "${WEB_STAGE}/." "${TIZEN_STAGE}/"
cp "${SCRIPT_DIR}/tizen/config.xml" "${TIZEN_STAGE}/config.xml"

TIZEN_OUT="${OUT_DIR}/vydyvo-samsung-tizen.wgt"
rm -f "${TIZEN_OUT}"
if command -v zip >/dev/null 2>&1; then
  (cd "${TIZEN_STAGE}" && zip -qr "${TIZEN_OUT}" .)
else
  python3 -c "
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for fn in sorted(files):
            full = os.path.join(root, fn)
            zf.write(full, os.path.relpath(full, src))
" "${TIZEN_STAGE}" "${TIZEN_OUT}"
fi

echo "[3/3] Пакування LG webOS TV (.zip)..."
mkdir -p "${WEBOS_STAGE}"
cp -R "${WEB_STAGE}/." "${WEBOS_STAGE}/"
cp "${SCRIPT_DIR}/webos/appinfo.json" "${WEBOS_STAGE}/appinfo.json"

WEBOS_OUT="${OUT_DIR}/vydyvo-lg-webos-package.zip"
rm -f "${WEBOS_OUT}"
if command -v zip >/dev/null 2>&1; then
  (cd "${WEBOS_STAGE}" && zip -qr "${WEBOS_OUT}" .)
else
  python3 -c "
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for fn in sorted(files):
            full = os.path.join(root, fn)
            zf.write(full, os.path.relpath(full, src))
" "${WEBOS_STAGE}" "${WEBOS_OUT}"
fi

echo "Готово:"
ls -lh "${TIZEN_OUT}" "${WEBOS_OUT}"
