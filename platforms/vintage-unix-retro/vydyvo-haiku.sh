#!/bin/sh
# Видиво v1.6.0 — Нативний лаунчер для Haiku OS та BeOS
# 100% переносимий /bin/sh: MediaPlayer, WebPositive, ffmpeg, mpv, vlc

set -eu

VYDYVO_VERSION="1.6.0"
DEFAULT_LAN_URL="${VYDYVO_URL:-http://127.0.0.1:41731/}"

print_help() {
  cat <<'EOF'
Видиво v1.6.0 — Лаунчер для Haiku OS та BeOS

Використання:
  vydyvo-haiku.sh <файл_або_URL>   Відкрити у Haiku MediaPlayer (або mpv/vlc/ffplay)
  vydyvo-haiku.sh --web [URL]      Відкрити веб-плеєр у WebPositive (або /retro/)
  vydyvo-haiku.sh --ansi <файл>    Відтворити у терміналі Haiku через ffmpeg
  vydyvo-haiku.sh --version        Показати версію
  vydyvo-haiku.sh --help           Показати довідку
EOF
}

if [ $# -eq 0 ]; then
  print_help
  exit 0
fi

case "$1" in
  -h|--help)
    print_help
    exit 0
    ;;
  -v|--version)
    printf 'Видиво Haiku/BeOS Launcher v%s\n' "${VYDYVO_VERSION}"
    exit 0
    ;;
  --web)
    shift
    target_url="${1:-${DEFAULT_LAN_URL}}"
    if command -v WebPositive >/dev/null 2>&1; then
      exec WebPositive "${target_url}"
    fi
    if command -v open >/dev/null 2>&1; then
      exec open "${target_url}"
    fi
    printf 'Відкрийте у браузері Haiku/BeOS: %s\n' "${target_url}"
    exit 0
    ;;
  --ansi)
    shift
    if [ $# -eq 0 ]; then
      printf 'Помилка: вкажіть файл після --ansi\n' >&2
      exit 1
    fi
    if command -v ffmpeg >/dev/null 2>&1; then
      printf 'Видиво v%s [Haiku Terminal ffmpeg]: %s\n' "${VYDYVO_VERSION}" "$1"
      exec ffplay -autoexit "$1" 2>/dev/null || exec ffmpeg -hide_banner -i "$1" -f null -
    fi
    printf 'Помилка: встановіть ffmpeg (pkgman install ffmpeg).\n' >&2
    exit 1
    ;;
  *)
    target="$1"
    if [ -x "/boot/system/apps/MediaPlayer" ]; then
      exec /boot/system/apps/MediaPlayer "${target}"
    fi
    if command -v MediaPlayer >/dev/null 2>&1; then
      exec MediaPlayer "${target}"
    fi
    if command -v mpv >/dev/null 2>&1; then
      exec mpv "${target}"
    fi
    if command -v vlc >/dev/null 2>&1; then
      exec vlc "${target}"
    fi
    if command -v open >/dev/null 2>&1; then
      exec open "${target}"
    fi
    printf 'Помилка: не знайдено Haiku MediaPlayer, mpv або vlc.\n' >&2
    exit 1
    ;;
esac
