#!/usr/bin/env python3
"""
Видиво v1.6.0 — Універсальний Python 3 HTTP-сервер без зовнішніх залежностей (0 pip!).
Працює на будь-якій системі з Python 3: IRIX, OpenVMS, z/OS, Haiku, Maemo, MeeGo,
Sailfish OS, Termux, Raspberry Pi, Windows 7+, macOS, Linux та *BSD.

Підтримує:
  - HTTP 206 Partial Content (плавне перемотування відео/аудіо)
  - On-the-fly FFmpeg транскодинг /__transcode/<path> (відео H.264+AAC і аудіо -vn AAC)
  - --lan / --bind 0.0.0.0 із виводом LAN-адрес для /, /legacy/ та /retro/
  - /__ping (HTTP 204) та /favicon.ico -> icons/vydyvo.ico
"""

import argparse
import http.server
import os
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import urllib.parse

VERSION = "1.6.0"

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    # Відео та потоки (1989–2027)
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
    ".ogg": "video/ogg",
    ".ogv": "video/ogg",
    ".ogm": "video/ogg",
    ".mov": "video/quicktime",
    ".qt": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".avi": "video/x-msvideo",
    ".divx": "video/x-msvideo",
    ".xvid": "video/x-msvideo",
    ".wmv": "video/x-ms-wmv",
    ".asf": "video/x-ms-asf",
    ".vob": "video/dvd",
    ".mpg": "video/mpeg",
    ".mpeg": "video/mpeg",
    ".m2v": "video/mpeg",
    ".3gp": "video/3gpp",
    ".3g2": "video/3gpp2",
    ".rm": "application/vnd.rn-realmedia",
    ".rmvb": "application/vnd.rn-realmedia-vbr",
    ".mxf": "application/mxf",
    ".dv": "video/x-dv",
    ".wtv": "video/x-ms-wtv",
    ".dvr-ms": "video/x-ms-dvr",
    ".smk": "video/x-smacker",
    ".bik": "video/x-bink",
    ".bk2": "video/x-bink",
    ".roq": "video/x-roq",
    ".fli": "video/x-fli",
    ".flc": "video/x-flc",
    ".swf": "application/x-shockwave-flash",
    ".m3u8": "application/vnd.apple.mpegurl; charset=utf-8",
    ".mpd": "application/dash+xml",
    ".m4s": "video/iso.segment",
    ".flv": "video/x-flv",
    ".f4v": "video/x-f4v",
    ".ts": "video/mp2t",
    ".m2ts": "video/mp2t",
    ".mts": "video/mp2t",
    # Аудіо (1983–2027)
    ".mp3": "audio/mpeg",
    ".mp2": "audio/mpeg",
    ".flac": "audio/flac",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".opus": "audio/opus",
    ".oga": "audio/ogg",
    ".spx": "audio/ogg",
    ".wma": "audio/x-ms-wma",
    ".aiff": "audio/aiff",
    ".aif": "audio/aiff",
    ".aifc": "audio/aiff",
    ".au": "audio/basic",
    ".snd": "audio/basic",
    ".voc": "audio/x-voc",
    ".mid": "audio/midi",
    ".midi": "audio/midi",
    ".kar": "audio/midi",
    ".alac": "audio/mp4",
    ".ape": "audio/x-ape",
    ".wv": "audio/wavpack",
    ".ac3": "audio/ac3",
    ".eac3": "audio/eac3",
    ".dts": "audio/vnd.dts",
    ".amr": "audio/amr",
    ".caf": "audio/x-caf",
    ".mka": "audio/x-matroska",
    ".dsf": "audio/x-dsf",
    ".dff": "audio/x-dff",
    # Плейлисти та субтитри
    ".m3u": "audio/x-mpegurl; charset=utf-8",
    ".xspf": "application/xspf+xml; charset=utf-8",
    ".pls": "audio/x-scpls; charset=utf-8",
    ".asx": "video/x-ms-asf; charset=utf-8",
    ".wpl": "application/vnd.ms-wpl; charset=utf-8",
    ".b4s": "application/xml; charset=utf-8",
    ".smil": "application/smil+xml; charset=utf-8",
    ".cue": "text/plain; charset=utf-8",
    ".vtt": "text/vtt; charset=utf-8",
    ".srt": "text/plain; charset=utf-8",
    ".ass": "text/plain; charset=utf-8",
    ".ssa": "text/plain; charset=utf-8",
    ".sbv": "text/plain; charset=utf-8",
    ".ttml": "application/ttml+xml; charset=utf-8",
    ".dfxp": "application/ttml+xml; charset=utf-8",
    ".lrc": "text/plain; charset=utf-8",
    ".sub": "text/plain; charset=utf-8",
    ".smi": "application/smil+xml; charset=utf-8",
    ".sami": "application/smil+xml; charset=utf-8",
    ".stl": "text/plain; charset=utf-8",
    ".rt": "text/vnd.rn-realtext; charset=utf-8",
    ".jss": "text/plain; charset=utf-8",
    ".scc": "text/plain; charset=utf-8",
    ".usf": "application/xml; charset=utf-8",
    ".pjs": "text/plain; charset=utf-8",
    ".aqt": "text/plain; charset=utf-8",
    # Зображення
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}

AUDIO_TRANSCODE_EXTS = {
    ".wma", ".aiff", ".aif", ".aifc", ".au", ".snd", ".voc", ".alac", ".ape",
    ".wv", ".wvc", ".shn", ".tta", ".tak", ".ac3", ".eac3", ".ec3", ".dts",
    ".dtshd", ".amr", ".awb", ".caf", ".mka", ".ra", ".rmj", ".dsf", ".dff",
    ".mlp", ".thd", ".mpc", ".mp+", ".mpp", ".spx", ".gsm", ".qcp", ".mp2",
    ".mp1", ".mpa",
}

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


def detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def default_web_root() -> str:
    here = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(here, "..", ".."))
    if os.path.isfile(os.path.join(repo_root, "index.html")):
        return repo_root
    return os.getcwd()


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def make_handler(web_root: str):
    root_abs = os.path.abspath(web_root)
    media_abs = os.path.abspath(os.path.join(root_abs, "media"))

    class VydyvoHandler(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            sys.stderr.write("[vydyvo] %s - %s\n" % (self.address_string(), fmt % args))

        def do_HEAD(self):
            self._handle_request(head_only=True)

        def do_GET(self):
            self._handle_request(head_only=False)

        def _send_simple(self, status: int, body: str = "", content_type: str = "text/plain; charset=utf-8"):
            data = body.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Connection", "close")
            self.end_headers()
            if data:
                self.wfile.write(data)

        def _handle_transcode(self, rel_path: str, head_only: bool):
            clean = rel_path.lstrip("/")
            if clean.startswith("media/"):
                clean = clean[len("media/"):]
            target = os.path.abspath(os.path.join(media_abs, clean))
            if not target.startswith(media_abs + os.sep) or not os.path.isfile(target):
                self._send_simple(404, "Not Found")
                return

            ffmpeg_bin = shutil.which("ffmpeg")
            if not ffmpeg_bin:
                self._send_simple(503, "FFmpeg unavailable")
                return

            ext = os.path.splitext(target)[1].lower()
            audio_only = ext in AUDIO_TRANSCODE_EXTS
            content_type = "audio/mp4" if audio_only else "video/mp4"

            if head_only:
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                return

            if audio_only:
                cmd = [
                    ffmpeg_bin, "-hide_banner", "-loglevel", "error", "-i", target,
                    "-vn", "-c:a", "aac", "-b:a", "160k",
                    "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1",
                ]
            else:
                cmd = [
                    ffmpeg_bin, "-hide_banner", "-loglevel", "error", "-i", target,
                    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "160k",
                    "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1",
                ]

            proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            try:
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Connection", "close")
                self.end_headers()

                assert proc.stdout is not None
                while True:
                    chunk = proc.stdout.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                try:
                    proc.kill()
                except OSError:
                    pass
                try:
                    proc.wait(timeout=3)
                except Exception:
                    pass

        def _handle_request(self, head_only: bool):
            parsed = urllib.parse.urlsplit(self.path)
            pathname = urllib.parse.unquote(parsed.path)

            if pathname == "/__ping":
                self.send_response(204)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", "0")
                self.send_header("Connection", "close")
                self.end_headers()
                return

            if pathname.startswith("/__transcode/"):
                self._handle_transcode(pathname[len("/__transcode/"):], head_only)
                return

            if pathname == "/favicon.ico":
                pathname = "/icons/vydyvo.ico"
            if pathname.endswith("/"):
                pathname += "index.html"

            rel = pathname.lstrip("/")
            resolved = os.path.abspath(os.path.join(root_abs, rel))
            if resolved != root_abs and not resolved.startswith(root_abs + os.sep):
                self._send_simple(403, "Forbidden")
                return

            if os.path.isdir(resolved):
                resolved = os.path.join(resolved, "index.html")
            if not os.path.isfile(resolved):
                self._send_simple(404, "Not Found")
                return

            size = os.path.getsize(resolved)
            ext = os.path.splitext(resolved)[1].lower()
            content_type = MIME_TYPES.get(ext, "application/octet-stream")
            range_header = self.headers.get("Range")

            start = 0
            end = size - 1 if size > 0 else 0
            status = 200

            if range_header and size > 0:
                m = RANGE_RE.match(range_header.strip())
                if not m:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.send_header("Connection", "close")
                    self.end_headers()
                    return
                s_str, e_str = m.group(1), m.group(2)
                if s_str == "" and e_str != "":
                    suffix = int(e_str)
                    start = max(0, size - suffix)
                    end = size - 1
                else:
                    start = int(s_str) if s_str else 0
                    end = min(int(e_str), size - 1) if e_str else size - 1
                if start >= size or start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.send_header("Connection", "close")
                    self.end_headers()
                    return
                status = 206

            length = 0 if size == 0 else (end - start + 1)
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Connection", "close")
            if status == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()

            if head_only or length == 0:
                return

            try:
                with open(resolved, "rb") as fh:
                    fh.seek(start)
                    remaining = length
                    while remaining > 0:
                        chunk = fh.read(min(65536, remaining))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        remaining -= len(chunk)
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass

    return VydyvoHandler


def main() -> int:
    parser = argparse.ArgumentParser(
        description=f"Видиво v{VERSION} — Універсальний Python 3 HTTP-сервер (HTTP 206 + FFmpeg + LAN)"
    )
    parser.add_argument("--version", action="store_true", help="Показати версію та вийти")
    parser.add_argument("--lan", action="store_true", help="Слухати на всіх інтерфейсах (0.0.0.0) і показати LAN URL")
    parser.add_argument("--bind", default="127.0.0.1", help="IP-адреса прив'язки (за замовчуванням 127.0.0.1)")
    parser.add_argument("--port", type=int, default=4173, help="TCP-порт (за замовчуванням 4173)")
    parser.add_argument("--root", default=default_web_root(), help="Коренева директорія веб-файлів «Видиво»")
    args = parser.parse_args()

    if args.version:
        print(f"Видиво Python Universal Server v{VERSION} (Python {sys.version.split()[0]})")
        return 0

    bind_host = "0.0.0.0" if args.lan and args.bind in ("127.0.0.1", "localhost", "") else args.bind
    handler = make_handler(args.root)
    httpd = ThreadingHTTPServer((bind_host, args.port), handler)
    actual_port = httpd.server_address[1]

    print(f"Видиво v{VERSION} (Python Universal) запущено: http://127.0.0.1:{actual_port}/")
    if args.lan or bind_host in ("0.0.0.0", "::"):
        lan_ip = detect_lan_ip()
        print("Мережеві адреси LAN (IRIX, OpenVMS, z/OS, Haiku, Win9x/XP, Smart TV, консолі):")
        print(f"  Сучасний: http://{lan_ip}:{actual_port}/")
        print(f"  Legacy:   http://{lan_ip}:{actual_port}/legacy/")
        print(f"  Retro:    http://{lan_ip}:{actual_port}/retro/")

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
