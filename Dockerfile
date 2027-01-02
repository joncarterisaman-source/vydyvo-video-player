# Видиво v1.5.0 — Multi-stage Docker-образ для NAS (Synology / TrueNAS / Unraid / Proxmox / Kubernetes)
# Підтримує сучасний режим (/), Legacy (/legacy/), Retro (/retro/) та on-the-fly FFmpeg-транскодер

FROM node:22-alpine AS web-sync
WORKDIR /src
COPY index.html manifest.webmanifest sw.js ./
COPY styles ./styles
COPY src ./src
COPY icons ./icons
COPY media ./media
COPY vendor ./vendor
COPY scripts/sync-web-assets.mjs ./scripts/sync-web-assets.mjs
# Копіюємо legacy та retro, якщо вони присутні в репозиторії, і синхронізуємо веб-ядро
RUN node scripts/sync-web-assets.mjs platforms/desktop-go/web

FROM golang:1.24-alpine AS go-builder
WORKDIR /build/platforms/desktop-go
COPY platforms/desktop-go/go.mod ./
COPY platforms/desktop-go/*.go ./
COPY --from=web-sync /src/platforms/desktop-go/web ./web
RUN CGO_ENABLED=0 go build -ldflags "-s -w" -o /out/vydyvo .

FROM alpine:3.21
LABEL org.opencontainers.image.title="Видиво (Vydyvo)" \
      org.opencontainers.image.description="Український кросплатформенний відео- та аудіоплеєр (сучасний, legacy, retro + FFmpeg)" \
      org.opencontainers.image.version="1.5.0" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.source="https://github.com/joncarterisaman-source/vydyvo-video-player"

RUN apk add --no-cache ffmpeg ca-certificates tzdata && \
    adduser -D -u 10001 vydyvo

COPY --from=go-builder /out/vydyvo /usr/local/bin/vydyvo

USER vydyvo
EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:4173/__ping || exit 1

ENTRYPOINT ["/usr/local/bin/vydyvo"]
CMD ["--lan", "--port", "4173", "--no-open"]
