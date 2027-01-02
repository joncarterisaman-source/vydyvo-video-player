#!/usr/bin/env bash
# Встановлення або видалення нативного Go-додатка «Видиво» у середовище користувача Linux
# Використання:
#   ./install-linux.sh             — встановити у ~/.local/bin та ~/.local/share/applications
#   ./install-linux.sh --uninstall — видалити встановлені файли та ярлик

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"

BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/applications"
ICON_PNG_DIR="${HOME}/.local/share/icons/hicolor/512x512/apps"
ICON_SVG_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"
DESKTOP_FILE="${APP_DIR}/vydyvo.desktop"

refresh_desktop_caches() {
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "${APP_DIR}" >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true
  fi
}

if [[ "${1:-}" == "--uninstall" ]]; then
  rm -f \
    "${BIN_DIR}/vydyvo" \
    "${DESKTOP_FILE}" \
    "${ICON_PNG_DIR}/vydyvo.png" \
    "${ICON_SVG_DIR}/vydyvo.svg"
  refresh_desktop_caches
  echo "«Видиво» видалено з ${BIN_DIR} та ${APP_DIR}."
  exit 0
fi

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  echo "Використання: $0 [--uninstall]"
  exit 0
fi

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
  echo "  node scripts/sync-web-assets.mjs platforms/desktop-go/web" >&2
  echo "  (cd platforms/desktop-go && CGO_ENABLED=0 GOOS=linux GOARCH=${GO_ARCH} go build -ldflags \"-s -w\" -o ../../dist/vydyvo-linux-${GO_ARCH} .)" >&2
  exit 1
fi

mkdir -p "${BIN_DIR}" "${APP_DIR}" "${ICON_PNG_DIR}" "${ICON_SVG_DIR}"

install -m 0755 "${BIN_SRC}" "${BIN_DIR}/vydyvo"

if [[ -f "${PROJECT_ROOT}/icons/icon-512.png" ]]; then
  install -m 0644 "${PROJECT_ROOT}/icons/icon-512.png" "${ICON_PNG_DIR}/vydyvo.png"
fi

if [[ -f "${PROJECT_ROOT}/icons/favicon.svg" ]]; then
  install -m 0644 "${PROJECT_ROOT}/icons/favicon.svg" "${ICON_SVG_DIR}/vydyvo.svg"
fi

cat > "${DESKTOP_FILE}" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Видиво
GenericName=Відеоплеєр
Comment=Український відеоплеєр із субтитрами, розділами та закладками
Exec=${BIN_DIR}/vydyvo %F
Icon=vydyvo
Terminal=false
Categories=AudioVideo;Video;Player;
Keywords=video;player;відео;плеєр;субтитри;видиво;
MimeType=video/mp4;video/webm;video/ogg;video/x-matroska;video/quicktime;video/mp2t;video/x-flv;video/x-f4v;video/x-msvideo;video/x-ms-wmv;video/x-ms-asf;video/mpeg;video/3gpp;video/3gpp2;application/vnd.rn-realmedia-vbr;application/mxf;video/x-dv;application/vnd.apple.mpegurl;application/dash+xml;audio/x-mpegurl;application/xspf+xml;audio/x-scpls;application/vnd.ms-wpl;application/x-cue;audio/mpeg;audio/flac;audio/ogg;audio/wav;audio/mp4;audio/aac;audio/opus;audio/x-ms-wma;audio/aiff;audio/x-ape;audio/wavpack;audio/ac3;audio/eac3;audio/vnd.dts;audio/amr;audio/x-caf;audio/x-matroska;
StartupNotify=true
StartupWMClass=vydyvo
EOF

chmod 0644 "${DESKTOP_FILE}"
refresh_desktop_caches

echo "Успішно встановлено «Видиво»!"
echo "  Бінарник: ${BIN_DIR}/vydyvo"
echo "  Ярлик:    ${DESKTOP_FILE}"
echo "  Іконка:   ${ICON_PNG_DIR}/vydyvo.png"

case ":${PATH}:" in
  *":${BIN_DIR}:"*)
    ;;
  *)
    echo ""
    echo "Підказка: ${BIN_DIR} не додано до \$PATH. Щоб запускати плеєр командою 'vydyvo' з термінала, додайте у ~/.bashrc або ~/.zshrc:"
    echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
    ;;
esac
