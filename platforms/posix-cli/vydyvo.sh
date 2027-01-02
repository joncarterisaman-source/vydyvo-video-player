#!/bin/sh
# Видиво v1.5.0 — Універсальний POSIX CLI / Термінальний медіаплеєр
# 100% переносимий /bin/sh (без bash-isms) для Termux (Android), Cygwin, MSYS2,
# WSL, Haiku, Solaris, AIX, BusyBox/Alpine, Linux, macOS та *BSD.

set -eu

VYDYVO_VERSION="1.5.0"
DEFAULT_RETRO_URL="${VYDYVO_RETRO_URL:-http://127.0.0.1:41731/retro/}"

print_help() {
  cat <<'EOF'
Видиво v1.5.0 — Універсальний POSIX CLI та термінальний відеоплеєр

Використання:
  vydyvo.sh <файл_або_URL>      Відтворити відео/аудіо через mpv, vlc або ffplay
  vydyvo.sh --ansi <файл>       Відтворити відео прямо у VT100/ANSI терміналі (ffmpeg / mpv)
  vydyvo.sh --retro [URL]       Відкрити ретро-інтерфейс /retro/ у lynx, links, elinks або w3m
  vydyvo.sh --version           Показати версію
  vydyvo.sh --help              Показати цю довідку

Змінні середовища:
  VYDYVO_RETRO_URL   Адреса ретро-сервера за замовчуванням (http://127.0.0.1:41731/retro/)
  VYDYVO_ANSI_COLS   Ширина кадру для --ansi (за замовчуванням 80)
  VYDYVO_ANSI_ROWS   Висота кадру для --ansi (за замовчуванням 24)
EOF
}

play_standard() {
  target="$1"
  if command -v mpv >/dev/null 2>&1; then
    printf 'Видиво v%s [mpv]: %s\n' "${VYDYVO_VERSION}" "${target}"
    exec mpv --title="Видиво — ${target}" "${target}"
  fi
  if command -v vlc >/dev/null 2>&1; then
    printf 'Видиво v%s [vlc]: %s\n' "${VYDYVO_VERSION}" "${target}"
    exec vlc --play-and-exit "${target}"
  fi
  if command -v ffplay >/dev/null 2>&1; then
    printf 'Видиво v%s [ffplay]: %s\n' "${VYDYVO_VERSION}" "${target}"
    exec ffplay -autoexit -window_title "Видиво — ${target}" "${target}"
  fi
  if command -v vydyvo >/dev/null 2>&1; then
    printf 'Видиво v%s [vydyvo]: %s\n' "${VYDYVO_VERSION}" "${target}"
    exec vydyvo "${target}"
  fi
  printf 'Помилка: не знайдено mpv, vlc, ffplay або vydyvo у PATH.\n' >&2
  exit 1
}

play_ansi() {
  target="$1"
  cols="${VYDYVO_ANSI_COLS:-80}"
  rows="${VYDYVO_ANSI_ROWS:-24}"

  if [ -z "${target}" ]; then
    printf 'Помилка: вкажіть шлях до файлу або URL після --ansi\n' >&2
    exit 1
  fi

  # 1. Якщо є ffmpeg — рендеримо відео у VT100/ANSI терміналі (24-bit TrueColor або ASCII)
  if command -v ffmpeg >/dev/null 2>&1; then
    printf 'Видиво v%s [ANSI/VT100 ffmpeg]: %s (Ctrl+C — вихід)\n' "${VYDYVO_VERSION}" "${target}"
    if command -v awk >/dev/null 2>&1 && command -v od >/dev/null 2>&1; then
      trap 'printf "\033[0m\033[?25h\n"; exit 0' INT TERM
      printf '\033[?25l\033[2J'
      ffmpeg -hide_banner -loglevel error -re -i "${target}" \
        -vf "scale=${cols}:${rows},fps=10" -f rawvideo -pix_fmt gray pipe:1 | \
        od -An -v -t u1 | \
        awk -v cols="${cols}" -v rows="${rows}" '
          BEGIN {
            chars = " .:-=+*#%@"
            nchars = length(chars)
            frame_size = cols * rows
            pos = 0
            out = ""
          }
          {
            for (i = 1; i <= NF; i++) {
              v = $i + 0
              idx = int(v * (nchars - 1) / 255) + 1
              out = out substr(chars, idx, 1)
              pos++
              if (pos % cols == 0) {
                out = out "\n"
              }
              if (pos >= frame_size) {
                printf "\033[H%s", out
                fflush()
                pos = 0
                out = ""
              }
            }
          }
          END {
            printf "\033[0m\033[?25h\n"
          }
        '
      printf '\033[0m\033[?25h\n'
      return 0
    fi
  fi

  # 2. Фолбек на вбудований TUI бінарника vydyvo або mpv --vo=tct
  if command -v vydyvo >/dev/null 2>&1; then
    exec vydyvo --tui "${target}"
  fi
  if command -v mpv >/dev/null 2>&1; then
    exec mpv --vo=tct --really-quiet "${target}"
  fi

  printf 'Помилка: для режиму --ansi встановіть ffmpeg або mpv.\n' >&2
  exit 1
}

open_retro() {
  retro_url="${1:-${DEFAULT_RETRO_URL}}"
  for browser in lynx links elinks w3m; do
    if command -v "${browser}" >/dev/null 2>&1; then
      printf 'Видиво v%s [Retro/%s]: %s\n' "${VYDYVO_VERSION}" "${browser}" "${retro_url}"
      exec "${browser}" "${retro_url}"
    fi
  done
  printf 'Помилка: не знайдено текстового браузера (lynx, links, elinks або w3m).\n' >&2
  printf 'Відкрийте вручну: %s\n' "${retro_url}" >&2
  exit 1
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
    printf 'Видиво POSIX CLI v%s\n' "${VYDYVO_VERSION}"
    exit 0
    ;;
  --ansi)
    shift
    if [ $# -eq 0 ]; then
      printf 'Помилка: вкажіть файл або URL після --ansi\n' >&2
      exit 1
    fi
    play_ansi "$1"
    ;;
  --retro)
    shift
    if [ $# -gt 0 ]; then
      open_retro "$1"
    else
      open_retro "${DEFAULT_RETRO_URL}"
    fi
    ;;
  -*)
    printf 'Невідомий прапорець: %s\n' "$1" >&2
    print_help >&2
    exit 1
    ;;
  *)
    play_standard "$1"
    ;;
esac
