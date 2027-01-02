#!/usr/bin/env bash
# Універсальна крос-компіляція «Видиво» v1.5.0 для 39 комбінацій ОС та архітектур CPU
# Використання:
#   ./build-all-eras.sh --check-only       — перевірити компіляцію всіх 39 цілей у /tmp і видалити тимчасові файли
#   ./build-all-eras.sh --dist <директорія> — зібрати й зберегти бінарники у вказану директорію

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"

MODE="check"
DIST_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check-only)
      MODE="check"
      shift
      ;;
    --dist)
      MODE="dist"
      DIST_DIR="${2:-}"
      if [[ -z "${DIST_DIR}" ]]; then
        echo "Помилка: вкажіть директорію після --dist" >&2
        exit 1
      fi
      shift 2
      ;;
    -h|--help)
      echo "Використання: $0 [--check-only | --dist <dir>]"
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $1" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "${SCRIPT_DIR}/web/index.html" ]]; then
  echo "Синхронізація веб-асетів у platforms/desktop-go/web..."
  node "${PROJECT_ROOT}/scripts/sync-web-assets.mjs" "${SCRIPT_DIR}/web"
fi

if [[ "${MODE}" == "check" ]]; then
  OUT_DIR="/tmp/vydyvo-cross-check"
  rm -rf "${OUT_DIR}"
  mkdir -p "${OUT_DIR}"
  trap 'rm -rf "${OUT_DIR}"' EXIT
else
  mkdir -p "${DIST_DIR}"
  OUT_DIR="$(cd -- "${DIST_DIR}" && pwd)"
fi

# Формат запису: "GOOS|GOARCH|GOARM|СУФІКС_АРТЕФАКТУ"
TARGETS=(
  # Windows (x64, ARM64, 32-bit x86)
  "windows|amd64||vydyvo-windows-amd64.exe"
  "windows|arm64||vydyvo-windows-arm64.exe"
  "windows|386||vydyvo-windows-386.exe"
  # macOS (Apple Silicon & Intel)
  "darwin|arm64||vydyvo-macos-arm64"
  "darwin|amd64||vydyvo-macos-amd64"
  # Linux (Desktop, Servers, Raspberry Pi, RISC-V, PowerPC, IBM Z, MIPS, LoongArch)
  "linux|amd64||vydyvo-linux-amd64"
  "linux|arm64||vydyvo-linux-arm64"
  "linux|386||vydyvo-linux-386"
  "linux|arm|7|vydyvo-linux-armv7"
  "linux|arm|6|vydyvo-linux-armv6"
  "linux|riscv64||vydyvo-linux-riscv64"
  "linux|ppc64le||vydyvo-linux-ppc64le"
  "linux|ppc64||vydyvo-linux-ppc64"
  "linux|s390x||vydyvo-linux-s390x"
  "linux|mips||vydyvo-linux-mips"
  "linux|mipsle||vydyvo-linux-mipsle"
  "linux|mips64||vydyvo-linux-mips64"
  "linux|mips64le||vydyvo-linux-mips64le"
  "linux|loong64||vydyvo-linux-loong64"
  # BSD (FreeBSD, OpenBSD, NetBSD, DragonFly BSD)
  "freebsd|amd64||vydyvo-freebsd-amd64"
  "freebsd|arm64||vydyvo-freebsd-arm64"
  "freebsd|386||vydyvo-freebsd-386"
  "freebsd|arm||vydyvo-freebsd-arm"
  "freebsd|riscv64||vydyvo-freebsd-riscv64"
  "openbsd|amd64||vydyvo-openbsd-amd64"
  "openbsd|arm64||vydyvo-openbsd-arm64"
  "openbsd|386||vydyvo-openbsd-386"
  "openbsd|arm||vydyvo-openbsd-arm"
  "netbsd|amd64||vydyvo-netbsd-amd64"
  "netbsd|arm64||vydyvo-netbsd-arm64"
  "netbsd|386||vydyvo-netbsd-386"
  "netbsd|arm||vydyvo-netbsd-arm"
  "dragonfly|amd64||vydyvo-dragonfly-amd64"
  # Enterprise & Classic Unix (Solaris, Illumos, AIX)
  "solaris|amd64||vydyvo-solaris-amd64"
  "illumos|amd64||vydyvo-illumos-amd64"
  "aix|ppc64||vydyvo-aix-ppc64"
  # Plan 9 from Bell Labs
  "plan9|amd64||vydyvo-plan9-amd64"
  "plan9|386||vydyvo-plan9-386"
  "plan9|arm||vydyvo-plan9-arm"
)

TOTAL="${#TARGETS[@]}"
PASSED=0
FAILED=0

echo "=== Видиво v1.6.0: Крос-компіляція ${TOTAL} цілей (${MODE}) ==="
cd "${SCRIPT_DIR}"

for entry in "${TARGETS[@]}"; do
  IFS='|' read -r goos goarch goarm artifact <<< "${entry}"
  out_file="${OUT_DIR}/${artifact}"

  ldflags="-s -w"
  if [[ "${goos}" == "windows" ]]; then
    ldflags="-H=windowsgui -s -w"
  fi

  label="${goos}/${goarch}"
  if [[ -n "${goarm}" ]]; then
    label="${label} (GOARM=${goarm})"
  fi

  if (
    export CGO_ENABLED=0 GOOS="${goos}" GOARCH="${goarch}"
    if [[ -n "${goarm}" ]]; then
      export GOARM="${goarm}"
    else
      unset GOARM || true
    fi
    go build -ldflags "${ldflags}" -o "${out_file}" .
  ); then
    size_h="$(du -h "${out_file}" | cut -f1)"
    printf "[OK]   %-28s -> %s (%s)\n" "${label}" "${artifact}" "${size_h}"
    PASSED=$((PASSED + 1))
    if [[ "${MODE}" == "check" ]]; then
      rm -f "${out_file}"
    fi
  else
    printf "[FAIL] %-28s -> %s\n" "${label}" "${artifact}" >&2
    FAILED=$((FAILED + 1))
  fi
done

echo "=== Підсумок: ${PASSED}/${TOTAL} успішно, ${FAILED} помилок ==="
if [[ "${FAILED}" -gt 0 ]]; then
  exit 1
fi
