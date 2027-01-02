#!/usr/bin/env bash
# Збірка WebAssembly / WASI модуля «Видиво» v1.6.0 (GOOS=wasip1 GOARCH=wasm)
# Використання:
#   ./build-wasi.sh [--out <шлях_до_wasm>]

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
OUT_PATH="${SCRIPT_DIR}/dist/vydyvo-wasi.wasm"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out)
      OUT_PATH="${2:-}"
      if [[ -z "${OUT_PATH}" ]]; then
        echo "Помилка: вкажіть шлях після --out" >&2
        exit 1
      fi
      shift 2
      ;;
    -h|--help)
      echo "Використання: $0 [--out <path/to/vydyvo-wasi.wasm>]"
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $1" >&2
      exit 1
      ;;
  esac
done

mkdir -p "$(dirname -- "${OUT_PATH}")"

cd "${SCRIPT_DIR}"
CGO_ENABLED=0 GOOS=wasip1 GOARCH=wasm go build -ldflags "-s -w" -o "${OUT_PATH}" .
ls -lh "${OUT_PATH}"
echo "[OK] Зібрано WASI модуль: ${OUT_PATH}"
