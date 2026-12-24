#!/usr/bin/env bash
# Встановлення нативного Go-додатка «Видиво» у середовище користувача Linux
# (бінарник у ~/.local/bin/vydyvo, іконка та ярлик .desktop у ~/.local/share/applications/)

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"

ARCH_RAW="$(uname -m)"
case "${ARCH_RAW}" in
  x86_64|amd64)
    GO_ARCH="amd64"
    ;;
  aarch64|arm64)
    GO_ARCH="arm64"
    ;;
  *)
    echo "Непідтримувана архітектура CPU: ${ARCH_RAW}" >&2
    exit 1
    ;;
esac

BIN_SRC="${PROJECT_ROOT}/dist/vydyvo-linux-${GO_ARCH}"
if [[ ! -x "${BIN_SRC}" ]]; then
  echo "Бінарник ${BIN_SRC} не знайдено або він не виконуваний." >&2
  echo "Спочатку зберіть його командою:" >&2
  echo "  node scripts/sync-web-assets.mjs platforms/desktop-go/web --no-webm" >&2
  echo "  (cd platforms/desktop-go && GOOS=linux GOARCH=${GO_ARCH} go build -ldflags \"-s -w\" -o ../../dist/vydyvo-linux-${GO_ARCH} .)" >&2
  exit 1
fi

BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/applications"
ICON_PNG_DIR="${HOME}/.local/share/icons/hicolor/512x512/apps"
ICON_SVG_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

mkdir -p "${BIN_DIR}" "${APP_DIR}" "${ICON_PNG_DIR}" "${ICON_SVG_DIR}"

install -m 0755 "${BIN_SRC}" "${BIN_DIR}/vydyvo"

if [[ -f "${PROJECT_ROOT}/icons/icon-512.png" ]]; then
  install -m 0644 "${PROJECT_ROOT}/icons/icon-512.png" "${ICON_PNG_DIR}/vydyvo.png"
fi

if [[ -f "${PROJECT_ROOT}/icons/favicon.svg" ]]; then
  install -m 0644 "${PROJECT_ROOT}/icons/favicon.svg" "${ICON_SVG_DIR}/vydyvo.svg"
fi

DESKTOP_FILE="${APP_DIR}/vydyvo.desktop"
cat > "${DESKTOP_FILE}" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Видиво
GenericName=Відеоплеєр
Comment=Український відеоплеєр із субтитрами, розділами та закладками
Exec=${BIN_DIR}/vydyvo
Icon=vydyvo
Terminal=false
Categories=AudioVideo;Video;Player;
Keywords=video;player;відео;плеєр;субтитри;видиво;
MimeType=video/mp4;video/webm;video/ogg;video/x-matroska;video/quicktime;
StartupNotify=true
StartupWMClass=vydyvo
EOF

chmod 0644 "${DESKTOP_FILE}"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APP_DIR}" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "Успішно встановлено «Видиво»!"
echo "  Бінарник: ${BIN_DIR}/vydyvo"
echo "  Ярлик:    ${DESKTOP_FILE}"
echo "  Іконка:   ${ICON_PNG_DIR}/vydyvo.png"
