package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const (
	appVersion    = "1.6.0"
	preferredPort = 41731
)

//go:embed all:web
var embeddedWeb embed.FS

var mimeTypes = map[string]string{
	".html":        "text/html; charset=utf-8",
	".css":         "text/css; charset=utf-8",
	".js":          "text/javascript; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".json":        "application/json; charset=utf-8",
	".webmanifest": "application/manifest+json; charset=utf-8",
	".mp4":         "video/mp4",
	".m4v":         "video/mp4",
	".mov":         "video/quicktime",
	".qt":          "video/quicktime",
	".mkv":         "video/x-matroska",
	".mk3d":        "video/x-matroska",
	".webm":        "video/webm",
	".ogg":         "video/ogg",
	".ogv":         "video/ogg",
	".ogm":         "video/ogg",
	".m3u8":        "application/vnd.apple.mpegurl",
	".mpd":         "application/dash+xml",
	".m4s":         "video/iso.segment",
	".flv":         "video/x-flv",
	".f4v":         "video/x-f4v",
	".ts":          "video/mp2t",
	".m2ts":        "video/mp2t",
	".mts":         "video/mp2t",
	".avi":         "video/x-msvideo",
	".divx":        "video/x-msvideo",
	".xvid":        "video/x-msvideo",
	".wmv":         "video/x-ms-wmv",
	".asf":         "video/x-ms-asf",
	".vob":         "video/dvd",
	".ifo":         "application/octet-stream",
	".dat":         "video/mpeg",
	".svcd":        "video/mpeg",
	".evo":         "video/mpeg",
	".vro":         "video/mpeg",
	".mpg":         "video/mpeg",
	".mpeg":        "video/mpeg",
	".m1v":         "video/mpeg",
	".m2v":         "video/mpeg",
	".mp2v":        "video/mpeg",
	".mpe":         "video/mpeg",
	".mpv":         "video/mpeg",
	".3gp":         "video/3gpp",
	".3gpp":        "video/3gpp",
	".3g2":         "video/3gpp2",
	".rm":          "application/vnd.rn-realmedia",
	".rmvb":        "application/vnd.rn-realmedia-vbr",
	".rv":          "video/vnd.rn-realvideo",
	".mxf":         "application/mxf",
	".gxf":         "application/gxf",
	".dv":          "video/x-dv",
	".dif":         "video/x-dv",
	".wtv":         "video/x-ms-wtv",
	".dvr-ms":      "video/x-ms-dvr",
	".tivo":        "video/x-tivo",
	".rec":         "video/mp2t",
	".pvr":         "video/mp2t",
	".tod":         "video/mp2t",
	".amv":         "video/x-amv",
	".mtv":         "video/x-mtv",
	".nsv":         "video/x-nsv",
	".vivo":        "video/vnd.vivo",
	".viv":         "video/vnd.vivo",
	".smk":         "video/x-smacker",
	".bik":         "video/x-bink",
	".bk2":         "video/x-bink",
	".roq":         "video/x-roq",
	".fli":         "video/x-fli",
	".flc":         "video/x-flc",
	".swf":         "application/x-shockwave-flash",
	".ivf":         "video/x-ivf",
	".y4m":         "video/x-yuv4mpeg",
	".nut":         "video/x-nut",
	".mjpg":        "video/x-motion-jpeg",
	".mjpeg":       "video/x-motion-jpeg",
	".gif":         "image/gif",
	".apng":        "image/apng",
	".m3u":         "audio/x-mpegurl",
	".xspf":        "application/xspf+xml",
	".pls":         "audio/x-scpls",
	".asx":         "video/x-ms-asf",
	".wpl":         "application/vnd.ms-wpl",
	".b4s":         "application/xml; charset=utf-8",
	".smil":        "application/smil+xml; charset=utf-8",
	".cue":         "application/x-cue; charset=utf-8",
	".vtt":         "text/vtt; charset=utf-8",
	".srt":         "text/plain; charset=utf-8",
	".ass":         "text/plain; charset=utf-8",
	".ssa":         "text/plain; charset=utf-8",
	".sbv":         "text/plain; charset=utf-8",
	".ttml":        "application/ttml+xml; charset=utf-8",
	".dfxp":        "application/ttml+xml; charset=utf-8",
	".lrc":         "text/plain; charset=utf-8",
	".sub":         "text/plain; charset=utf-8",
	".smi":         "application/smil+xml; charset=utf-8",
	".sami":        "application/smil+xml; charset=utf-8",
	".stl":         "text/plain; charset=utf-8",
	".rt":          "text/vnd.rn-realtext; charset=utf-8",
	".jss":         "text/plain; charset=utf-8",
	".scc":         "text/plain; charset=utf-8",
	".usf":         "application/xml; charset=utf-8",
	".pjs":         "text/plain; charset=utf-8",
	".aqt":         "text/plain; charset=utf-8",
	".mpl":         "text/plain; charset=utf-8",
	".txt":         "text/plain; charset=utf-8",
	".mp3":         "audio/mpeg",
	".mp2":         "audio/mpeg",
	".mp1":         "audio/mpeg",
	".mpa":         "audio/mpeg",
	".flac":        "audio/flac",
	".wav":         "audio/wav",
	".m4a":         "audio/mp4",
	".m4b":         "audio/mp4",
	".m4r":         "audio/mp4",
	".aac":         "audio/aac",
	".opus":        "audio/opus",
	".oga":         "audio/ogg",
	".spx":         "audio/ogg",
	".wma":         "audio/x-ms-wma",
	".aiff":        "audio/aiff",
	".aif":         "audio/aiff",
	".aifc":        "audio/aiff",
	".au":          "audio/basic",
	".snd":         "audio/basic",
	".voc":         "audio/x-voc",
	".mid":         "audio/midi",
	".midi":        "audio/midi",
	".kar":         "audio/midi",
	".alac":        "audio/mp4",
	".ape":         "audio/x-ape",
	".wv":          "audio/wavpack",
	".wvc":         "audio/wavpack",
	".shn":         "audio/x-shorten",
	".ac3":         "audio/ac3",
	".eac3":        "audio/eac3",
	".ec3":         "audio/eac3",
	".dts":         "audio/vnd.dts",
	".dtshd":       "audio/vnd.dts.hd",
	".amr":         "audio/amr",
	".awb":         "audio/amr-wb",
	".caf":         "audio/x-caf",
	".mka":         "audio/x-matroska",
	".ra":          "audio/x-pn-realaudio",
	".rmj":         "audio/x-pn-realaudio",
	".dsf":         "audio/x-dsf",
	".dff":         "audio/x-dff",
	".mlp":         "audio/x-mlp",
	".thd":         "audio/x-truehd",
	".mpc":         "audio/x-musepack",
	".mp+":         "audio/x-musepack",
	".mpp":         "audio/x-musepack",
	".gsm":         "audio/x-gsm",
	".qcp":         "audio/qcelp",
	".tta":         "audio/x-tta",
	".tak":         "audio/x-tak",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".png":         "image/png",
	".svg":         "image/svg+xml",
	".ico":         "image/x-icon",
	".webp":        "image/webp",
}

var videoTranscodeExts = map[string]bool{
	".avi":    true,
	".divx":   true,
	".xvid":   true,
	".wmv":    true,
	".asf":    true,
	".vob":    true,
	".ifo":    true,
	".dat":    true,
	".svcd":   true,
	".evo":    true,
	".vro":    true,
	".mpg":    true,
	".mpeg":   true,
	".mpe":    true,
	".m1v":    true,
	".m2v":    true,
	".mp2v":   true,
	".mpv":    true,
	".3gp":    true,
	".3g2":    true,
	".3gpp":   true,
	".rm":     true,
	".rmvb":   true,
	".rv":     true,
	".mxf":    true,
	".gxf":    true,
	".dv":     true,
	".dif":    true,
	".wtv":    true,
	".dvr-ms": true,
	".tivo":   true,
	".rec":    true,
	".pvr":    true,
	".amv":    true,
	".mtv":    true,
	".nsv":    true,
	".vivo":   true,
	".viv":    true,
	".smk":    true,
	".bik":    true,
	".bk2":    true,
	".roq":    true,
	".fli":    true,
	".flc":    true,
	".swf":    true,
	".ivf":    true,
	".y4m":    true,
	".nut":    true,
	".mjpg":   true,
	".mjpeg":  true,
	".tod":    true,
	".ogm":    true,
	".f4v":    true,
	".gif":    true,
	".apng":   true,
}

var audioTranscodeExts = map[string]bool{
	".wma":   true,
	".aiff":  true,
	".aif":   true,
	".aifc":  true,
	".au":    true,
	".snd":   true,
	".voc":   true,
	".alac":  true,
	".ape":   true,
	".wv":    true,
	".wvc":   true,
	".shn":   true,
	".tta":   true,
	".tak":   true,
	".ac3":   true,
	".eac3":  true,
	".ec3":   true,
	".dts":   true,
	".dtshd": true,
	".amr":   true,
	".awb":   true,
	".caf":   true,
	".mka":   true,
	".ra":    true,
	".rmj":   true,
	".dsf":   true,
	".dff":   true,
	".mlp":   true,
	".thd":   true,
	".mpc":   true,
	".mp+":   true,
	".mpp":   true,
	".spx":   true,
	".gsm":   true,
	".qcp":   true,
	".mp2":   true,
	".mp1":   true,
	".mpa":   true,
}

func isAudioTranscode(filePath string) bool {
	return audioTranscodeExts[strings.ToLower(filepath.Ext(filePath))]
}

func isTranscodeNeeded(filePath string) bool {
	ext := strings.ToLower(filepath.Ext(filePath))
	return videoTranscodeExts[ext] || audioTranscodeExts[ext]
}

type activityStreamWriter struct {
	w            http.ResponseWriter
	flusher      http.Flusher
	lastActivity *atomic.Int64
}

func (a *activityStreamWriter) Write(p []byte) (int, error) {
	if a.lastActivity != nil {
		a.lastActivity.Store(time.Now().Unix())
	}
	n, err := a.w.Write(p)
	if a.flusher != nil && n > 0 {
		a.flusher.Flush()
	}
	return n, err
}

type externalRegistry struct {
	mu    sync.RWMutex
	files map[string]string
}

func newExternalRegistry() *externalRegistry {
	return &externalRegistry{files: make(map[string]string)}
}

func (reg *externalRegistry) register(filePath string) (id string, title string, err error) {
	st, err := os.Stat(filePath)
	if err != nil {
		return "", "", err
	}
	if st.IsDir() {
		return "", "", fmt.Errorf("шлях є директорією: %s", filePath)
	}

	raw := make([]byte, 12)
	if _, err := rand.Read(raw); err != nil {
		return "", "", err
	}
	id = hex.EncodeToString(raw)

	reg.mu.Lock()
	reg.files[id] = filePath
	reg.mu.Unlock()

	base := filepath.Base(filePath)
	ext := filepath.Ext(base)
	name := strings.TrimSuffix(base, ext)
	name = strings.NewReplacer("_", " ", "-", " ").Replace(name)
	name = strings.TrimSpace(name)
	if name == "" {
		name = base
	}
	return id, name, nil
}

func (reg *externalRegistry) lookup(id string) (string, bool) {
	reg.mu.RLock()
	defer reg.mu.RUnlock()
	p, ok := reg.files[id]
	return p, ok
}

func normalizeCLIFilePath(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || strings.HasPrefix(trimmed, "-") {
		return ""
	}
	if strings.HasPrefix(strings.ToLower(trimmed), "file://") {
		if u, err := url.Parse(trimmed); err == nil && u.Scheme == "file" {
			decoded, err := url.PathUnescape(u.Path)
			if err != nil {
				decoded = u.Path
			}
			// На Windows file:///C:/video.mp4 має початковий слеш перед літерою диска
			if runtime.GOOS == "windows" && len(decoded) >= 3 && decoded[0] == '/' && decoded[2] == ':' {
				decoded = decoded[1:]
			}
			trimmed = filepath.FromSlash(decoded)
		}
	}
	abs, err := filepath.Abs(trimmed)
	if err != nil {
		return trimmed
	}
	return abs
}

func newWebHandler(webFS fs.FS, externals *externalRegistry, lastActivity *atomic.Int64) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if lastActivity != nil {
			lastActivity.Store(time.Now().Unix())
		}

		if r.URL.Path == "/__ping" {
			w.Header().Set("Cache-Control", "no-store")
			w.WriteHeader(http.StatusNoContent)
			return
		}

		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		// Потокова віддача локальних відеофайлів, переданих через CLI або «Відкрити за допомогою»
		if strings.HasPrefix(r.URL.Path, "/__external/") {
			rest := strings.TrimPrefix(r.URL.Path, "/__external/")
			id := strings.SplitN(rest, "/", 2)[0]
			filePath, ok := externals.lookup(id)
			if !ok {
				http.NotFound(w, r)
				return
			}
			f, err := os.Open(filePath)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			defer f.Close()
			info, err := f.Stat()
			if err != nil || info.IsDir() {
				http.NotFound(w, r)
				return
			}
			ext := strings.ToLower(filepath.Ext(filePath))
			if ct, ok := mimeTypes[ext]; ok {
				w.Header().Set("Content-Type", ct)
			}
			w.Header().Set("Cache-Control", "no-cache")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			http.ServeContent(w, r, info.Name(), info.ModTime(), f)
			return
		}

		// Потоковий локальний транскодинг екзотичних відео- та аудіоконтейнерів (або MKV з AC-3/DTS) через системний ffmpeg
		if strings.HasPrefix(r.URL.Path, "/__transcode/") {
			rest := strings.TrimPrefix(r.URL.Path, "/__transcode/")
			id := strings.SplitN(rest, "/", 2)[0]
			filePath, ok := externals.lookup(id)
			if !ok {
				http.NotFound(w, r)
				return
			}
			info, err := os.Stat(filePath)
			if err != nil || info.IsDir() {
				http.NotFound(w, r)
				return
			}
			ffmpegPath, err := exec.LookPath("ffmpeg")
			if err != nil {
				http.Error(w, "ffmpeg not found", http.StatusServiceUnavailable)
				return
			}

			audioOnly := isAudioTranscode(filePath)
			if audioOnly {
				w.Header().Set("Content-Type", "audio/mp4")
			} else {
				w.Header().Set("Content-Type", "video/mp4")
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			if r.Method == http.MethodHead {
				w.WriteHeader(http.StatusOK)
				return
			}

			ctx, cancel := context.WithCancel(r.Context())
			defer cancel()

			var ffmpegArgs []string
			if audioOnly {
				ffmpegArgs = []string{
					"-hide_banner",
					"-loglevel", "error",
					"-i", filePath,
					"-vn",
					"-c:a", "aac",
					"-b:a", "160k",
					"-movflags", "frag_keyframe+empty_moov",
					"-f", "mp4",
					"pipe:1",
				}
			} else {
				ffmpegArgs = []string{
					"-hide_banner",
					"-loglevel", "error",
					"-i", filePath,
					"-c:v", "libx264",
					"-preset", "ultrafast",
					"-pix_fmt", "yuv420p",
					"-c:a", "aac",
					"-b:a", "160k",
					"-movflags", "frag_keyframe+empty_moov",
					"-f", "mp4",
					"pipe:1",
				}
			}

			cmd := exec.CommandContext(ctx, ffmpegPath, ffmpegArgs...)
			cmd.Stderr = io.Discard

			stdout, err := cmd.StdoutPipe()
			if err != nil {
				http.Error(w, "Internal Server Error", http.StatusInternalServerError)
				return
			}
			if err := cmd.Start(); err != nil {
				http.Error(w, "Internal Server Error", http.StatusInternalServerError)
				return
			}

			w.WriteHeader(http.StatusOK)
			flusher, _ := w.(http.Flusher)
			dst := &activityStreamWriter{
				w:            w,
				flusher:      flusher,
				lastActivity: lastActivity,
			}

			_, _ = io.Copy(dst, stdout)
			cancel()
			_ = cmd.Wait()
			return
		}

		cleanPath := path.Clean("/" + r.URL.Path)
		if cleanPath == "/" {
			cleanPath = "/index.html"
		} else if cleanPath == "/favicon.ico" {
			cleanPath = "/icons/vydyvo.ico"
		}
		relPath := strings.TrimPrefix(cleanPath, "/")

		if relPath == "" || strings.HasPrefix(relPath, "..") || strings.Contains(relPath, "/../") {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}

		file, err := webFS.Open(relPath)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer file.Close()

		info, err := file.Stat()
		if err != nil {
			http.Error(w, "Internal Server Error", http.StatusInternalServerError)
			return
		}
		if info.IsDir() {
			indexPath := path.Join(relPath, "index.html")
			file.Close()
			file, err = webFS.Open(indexPath)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			defer file.Close()
			info, err = file.Stat()
			if err != nil || info.IsDir() {
				http.NotFound(w, r)
				return
			}
			relPath = indexPath
		}

		ext := strings.ToLower(path.Ext(relPath))
		if ct, ok := mimeTypes[ext]; ok {
			w.Header().Set("Content-Type", ct)
		}
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Content-Type-Options", "nosniff")

		rs, ok := file.(io.ReadSeeker)
		if !ok {
			data, readErr := io.ReadAll(file)
			if readErr != nil {
				http.Error(w, "Internal Server Error", http.StatusInternalServerError)
				return
			}
			rs = bytes.NewReader(data)
		}

		http.ServeContent(w, r, info.Name(), info.ModTime(), rs)
	})
}

func checkRangeRequest(client *http.Client, baseURL, mediaPath string) error {
	reqRange, err := http.NewRequest(http.MethodGet, baseURL+mediaPath, nil)
	if err != nil {
		return fmt.Errorf("помилка створення Range-запиту: %w", err)
	}
	reqRange.Header.Set("Range", "bytes=0-1023")

	respRange, err := client.Do(reqRange)
	if err != nil {
		return fmt.Errorf("помилка запиту Range на %s: %w", mediaPath, err)
	}
	bodyRange, err := io.ReadAll(respRange.Body)
	respRange.Body.Close()
	if err != nil {
		return fmt.Errorf("помилка читання Range-відповіді: %w", err)
	}
	if respRange.StatusCode != http.StatusPartialContent {
		return fmt.Errorf("очікувався HTTP 206 на %s, отримано %d", mediaPath, respRange.StatusCode)
	}
	contentRange := respRange.Header.Get("Content-Range")
	if !strings.HasPrefix(contentRange, "bytes 0-1023/") {
		return fmt.Errorf("некоректний Content-Range на %s: %q", mediaPath, contentRange)
	}
	if len(bodyRange) != 1024 {
		return fmt.Errorf("очікувалося 1024 байт у Range-відповіді на %s, отримано %d", mediaPath, len(bodyRange))
	}
	fmt.Printf("[OK] GET %s (Range: bytes=0-1023) -> %d (%s, Content-Range: %s, %d bytes)\n",
		mediaPath, respRange.StatusCode, respRange.Header.Get("Content-Type"), contentRange, len(bodyRange))
	return nil
}

func runHeadlessCheck(baseURL string) error {
	client := &http.Client{Timeout: 5 * time.Second}

	// 1. Перевірка головної сторінки (HTTP 200)
	respRoot, err := client.Get(baseURL + "/")
	if err != nil {
		return fmt.Errorf("помилка запиту GET /: %w", err)
	}
	bodyRoot, err := io.ReadAll(respRoot.Body)
	respRoot.Body.Close()
	if err != nil {
		return fmt.Errorf("помилка читання /: %w", err)
	}
	if respRoot.StatusCode != http.StatusOK {
		return fmt.Errorf("очікувався HTTP 200 на /, отримано %d", respRoot.StatusCode)
	}
	if !strings.Contains(string(bodyRoot), "Видиво") {
		return errors.New("відповідь / не містить очікуваний заголовок «Видиво»")
	}
	fmt.Printf("[OK] GET / -> %d (%s, %d bytes)\n", respRoot.StatusCode, respRoot.Header.Get("Content-Type"), len(bodyRoot))

	// 2. Перевірка Range-запиту MP4 та WebM (HTTP 206 Partial Content)
	if err := checkRangeRequest(client, baseURL, "/media/carpathians-dawn.mp4"); err != nil {
		return err
	}
	if err := checkRangeRequest(client, baseURL, "/media/carpathians-dawn.webm"); err != nil {
		return err
	}

	// 3. Перевірка /__ping (HTTP 204)
	respPing, err := client.Get(baseURL + "/__ping")
	if err != nil {
		return fmt.Errorf("помилка запиту GET /__ping: %w", err)
	}
	respPing.Body.Close()
	if respPing.StatusCode != http.StatusNoContent {
		return fmt.Errorf("очікувався HTTP 204 на /__ping, отримано %d", respPing.StatusCode)
	}
	fmt.Printf("[OK] GET /__ping -> %d\n", respPing.StatusCode)

	return nil
}

func appProfileDir() string {
	var baseDir string
	if runtime.GOOS == "linux" {
		if xdgData := os.Getenv("XDG_DATA_HOME"); xdgData != "" {
			baseDir = filepath.Join(xdgData, "vydyvo")
		} else if home, err := os.UserHomeDir(); err == nil && home != "" {
			baseDir = filepath.Join(home, ".local", "share", "vydyvo")
		}
	}
	if baseDir == "" {
		if cfgDir, err := os.UserConfigDir(); err == nil && cfgDir != "" {
			baseDir = filepath.Join(cfgDir, "vydyvo")
		} else if cacheDir, err := os.UserCacheDir(); err == nil && cacheDir != "" {
			baseDir = filepath.Join(cacheDir, "vydyvo")
		} else {
			baseDir = filepath.Join(os.TempDir(), "vydyvo")
		}
	}
	dir := filepath.Join(baseDir, "profile")
	_ = os.MkdirAll(dir, 0o700)
	return dir
}

func findChromiumAppBrowser() string {
	switch runtime.GOOS {
	case "windows":
		candidates := []string{"msedge", "chrome"}
		for _, bin := range candidates {
			if p, err := exec.LookPath(bin); err == nil {
				return p
			}
		}
		pf86 := os.Getenv("ProgramFiles(x86)")
		pf := os.Getenv("ProgramFiles")
		localAppData := os.Getenv("LOCALAPPDATA")
		knownPaths := []string{
			filepath.Join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
		}
		for _, p := range knownPaths {
			if p == "" {
				continue
			}
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p
			}
		}
	case "linux", "freebsd", "openbsd", "netbsd", "dragonfly", "solaris", "illumos":
		candidates := []string{
			"google-chrome",
			"google-chrome-stable",
			"chromium",
			"chromium-browser",
			"brave-browser",
			"microsoft-edge",
			"microsoft-edge-stable",
		}
		for _, bin := range candidates {
			if p, err := exec.LookPath(bin); err == nil {
				return p
			}
		}
	case "darwin":
		knownPaths := []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
		}
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			knownPaths = append(knownPaths,
				filepath.Join(home, "Applications", "Google Chrome.app", "Contents", "MacOS", "Google Chrome"),
				filepath.Join(home, "Applications", "Microsoft Edge.app", "Contents", "MacOS", "Microsoft Edge"),
				filepath.Join(home, "Applications", "Brave Browser.app", "Contents", "MacOS", "Brave Browser"),
				filepath.Join(home, "Applications", "Chromium.app", "Contents", "MacOS", "Chromium"),
			)
		}
		for _, p := range knownPaths {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p
			}
		}
	}
	return ""
}

func launchDesktopWindow(targetURL string) (cmd *exec.Cmd, isAppWindow bool, err error) {
	if browser := findChromiumAppBrowser(); browser != "" {
		args := []string{
			"--app=" + targetURL,
			"--window-size=1360,860",
			"--new-window",
			"--no-first-run",
			"--no-default-browser-check",
			"--user-data-dir=" + appProfileDir(),
		}
		if runtime.GOOS == "linux" {
			args = append(args, "--class=vydyvo", "--ozone-platform-hint=auto")
		}
		c := exec.Command(browser, args...)
		if startErr := c.Start(); startErr == nil {
			return c, true, nil
		}
	}

	// Graceful fallback на системний браузер
	var fallback *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		fallback = exec.Command("rundll32", "url.dll,FileProtocolHandler", targetURL)
	case "darwin":
		fallback = exec.Command("open", targetURL)
	case "plan9":
		fallback = exec.Command("plumb", targetURL)
	default:
		fallback = exec.Command("xdg-open", targetURL)
	}
	if startErr := fallback.Start(); startErr != nil {
		return nil, false, startErr
	}
	return fallback, false, nil
}

func discoverLANIPv4() []string {
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return nil
	}
	seen := make(map[string]bool)
	var ips []string
	for _, a := range addrs {
		ipNet, ok := a.(*net.IPNet)
		if !ok || ipNet.IP == nil || ipNet.IP.IsLoopback() {
			continue
		}
		v4 := ipNet.IP.To4()
		if v4 == nil {
			continue
		}
		s := v4.String()
		if !seen[s] {
			seen[s] = true
			ips = append(ips, s)
		}
	}
	return ips
}

func bindLocalListener(bindHost string, requestedPort int, headlessCheck bool) (net.Listener, error) {
	if bindHost == "" {
		bindHost = "127.0.0.1"
	}
	if requestedPort > 0 {
		return net.Listen("tcp", net.JoinHostPort(bindHost, fmt.Sprintf("%d", requestedPort)))
	}
	if !headlessCheck {
		// Пріоритетний фіксований порт 41731 для збереження localStorage між запусками
		if l, err := net.Listen("tcp", net.JoinHostPort(bindHost, fmt.Sprintf("%d", preferredPort))); err == nil {
			return l, nil
		}
	}
	// Фолбек на довільний вільний порт, якщо 41731 зайнятий іншим екземпляром
	return net.Listen("tcp", net.JoinHostPort(bindHost, "0"))
}

func runTerminalPlayer(target string) error {
	trimmed := strings.TrimSpace(target)
	if trimmed == "" {
		return errors.New("вкажіть шлях до відео/аудіофайлу або URL для режиму --tui")
	}

	fmt.Printf("╔══════════════════════════════════════════════════════════════╗\n")
	fmt.Printf("║  Видиво v%s — Термінальний плеєр (%s/%s)\n", appVersion, runtime.GOOS, runtime.GOARCH)
	fmt.Printf("║  Джерело: %s\n", trimmed)
	fmt.Printf("║  Керування: Ctrl+C — зупинити відтворення                    ║\n")
	fmt.Printf("╚══════════════════════════════════════════════════════════════╝\n")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	sigCh := make(chan os.Signal, 1)
	notifyShutdownSignals(sigCh)
	go func() {
		<-sigCh
		cancel()
	}()

	// 1. Для відеофайлів пробуємо нативний ANSI-рендер прямо у VT100/xterm/SSH/tmux через ffmpeg
	if ffmpegPath, err := exec.LookPath("ffmpeg"); err == nil && !isAudioTranscode(trimmed) {
		const (
			cols = 80
			rows = 40 // 20 рядків термінала з напівблоками ▀ (2 пікселі по вертикалі)
		)
		frameBytes := cols * rows * 3
		cmd := exec.CommandContext(
			ctx,
			ffmpegPath,
			"-hide_banner",
			"-loglevel", "error",
			"-re",
			"-i", trimmed,
			"-vf", fmt.Sprintf("scale=%d:%d,fps=12", cols, rows),
			"-f", "rawvideo",
			"-pix_fmt", "rgb24",
			"pipe:1",
		)
		stdout, pipeErr := cmd.StdoutPipe()
		if pipeErr == nil {
			cmd.Stderr = io.Discard
			if startErr := cmd.Start(); startErr == nil {
				fmt.Print("\x1b[?25l\x1b[2J")
				defer fmt.Print("\x1b[0m\x1b[?25h\n")

				buf := make([]byte, frameBytes)
				var sb strings.Builder
				sb.Grow(cols * (rows / 2) * 24)
				framesRendered := 0
				for {
					if _, readErr := io.ReadFull(stdout, buf); readErr != nil {
						break
					}
					sb.Reset()
					sb.WriteString("\x1b[H")
					for y := 0; y < rows; y += 2 {
						topRow := y * cols * 3
						botRow := (y + 1) * cols * 3
						for x := 0; x < cols; x++ {
							ti := topRow + x*3
							bi := botRow + x*3
							fmt.Fprintf(&sb, "\x1b[38;2;%d;%d;%d;48;2;%d;%d;%dm▀",
								buf[ti], buf[ti+1], buf[ti+2],
								buf[bi], buf[bi+1], buf[bi+2],
							)
						}
						sb.WriteString("\x1b[0m\n")
					}
					fmt.Fprintf(&sb, "Видиво v%s TUI | Кадр: %d | Ctrl+C — вихід\x1b[K", appVersion, framesRendered+1)
					_, _ = os.Stdout.WriteString(sb.String())
					framesRendered++
				}
				_ = cmd.Wait()
				if framesRendered > 0 || ctx.Err() != nil {
					return nil
				}
			}
		}
	}

	// 2. Фолбек на зовнішні CLI-плеєри (mpv / vlc / ffplay)
	type cliCandidate struct {
		bin  string
		args []string
	}
	candidates := []cliCandidate{
		{bin: "mpv", args: []string{"--vo=tct", "--really-quiet", trimmed}},
		{bin: "vlc", args: []string{"-I", "rc", "--play-and-exit", trimmed}},
		{bin: "ffplay", args: []string{"-autoexit", "-loglevel", "warning", trimmed}},
	}
	for _, c := range candidates {
		if binPath, err := exec.LookPath(c.bin); err == nil {
			cmd := exec.CommandContext(ctx, binPath, c.args...)
			cmd.Stdin = os.Stdin
			cmd.Stdout = os.Stdout
			cmd.Stderr = os.Stderr
			return cmd.Run()
		}
	}

	return errors.New("не знайдено жодного термінального рушія (ffmpeg, mpv, vlc або ffplay). Встановіть ffmpeg або mpv")
}

func main() {
	showVersion := flag.Bool("version", false, "Показати версію «Видиво» та платформу")
	headlessCheck := flag.Bool("headless-check", false, "Запустити сервер, перевірити HTTP 200 + Range 206 та завершити роботу")
	noOpen := flag.Bool("no-open", false, "Не відкривати вікно браузера автоматично")
	keepAlive := flag.Bool("keep-alive", false, "Не завершувати сервер автоматично за відсутності активності у fallback-браузері")
	lanMode := flag.Bool("lan", false, "Слухати на всіх мережевих інтерфейсах (0.0.0.0) і показати LAN URL (сучасний, /legacy/, /retro/)")
	bindHost := flag.String("bind", "127.0.0.1", "IP-адреса прив'язки HTTP-сервера (напр. 127.0.0.1 або 0.0.0.0)")
	tuiFile := flag.String("tui", "", "Відтворити відео/аудіо безпосередньо в терміналі (VT100/xterm/SSH/tmux)")
	terminalFile := flag.String("terminal", "", "Синонім --tui: консольний режим відтворення відео/аудіо")
	port := flag.Int("port", 0, "Локальний TCP-порт (0 — пріоритет 41731 із фолбеком на вільний порт)")
	flag.Parse()

	if *showVersion {
		fmt.Printf("Видиво v%s (%s/%s)\n", appVersion, runtime.GOOS, runtime.GOARCH)
		return
	}

	tuiTarget := strings.TrimSpace(*tuiFile)
	if tuiTarget == "" {
		tuiTarget = strings.TrimSpace(*terminalFile)
	}
	if tuiTarget != "" {
		if err := runTerminalPlayer(tuiTarget); err != nil {
			fmt.Fprintf(os.Stderr, "[Видиво TUI] Помилка: %v\n", err)
			os.Exit(1)
		}
		return
	}

	effectiveBind := strings.TrimSpace(*bindHost)
	if *lanMode && (effectiveBind == "" || effectiveBind == "127.0.0.1" || effectiveBind == "localhost") {
		effectiveBind = "0.0.0.0"
	}
	if effectiveBind == "" {
		effectiveBind = "127.0.0.1"
	}
	isPublicLAN := *lanMode || effectiveBind == "0.0.0.0" || effectiveBind == "::"
	if isPublicLAN {
		*keepAlive = true
	}

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("Не вдалося ініціалізувати вбудовані ресурси: %v", err)
	}

	externals := newExternalRegistry()
	_, ffmpegAvailable := exec.LookPath("ffmpeg")
	hasFFmpeg := ffmpegAvailable == nil
	var initialOpenPath string
	var initialOpenTitle string
	var initialTranscodePath string
	for _, rawArg := range flag.Args() {
		normalized := normalizeCLIFilePath(rawArg)
		if normalized == "" {
			continue
		}
		if id, title, regErr := externals.register(normalized); regErr == nil {
			if initialOpenPath == "" {
				if hasFFmpeg {
					initialTranscodePath = "/__transcode/" + id
				}
				if hasFFmpeg && isTranscodeNeeded(normalized) {
					initialOpenPath = "/__transcode/" + id
				} else {
					initialOpenPath = "/__external/" + id
				}
				initialOpenTitle = title
			}
		} else {
			log.Printf("Не вдалося відкрити файл %q: %v", rawArg, regErr)
		}
	}

	listener, err := bindLocalListener(effectiveBind, *port, *headlessCheck)
	if err != nil {
		log.Fatalf("Не вдалося відкрити локальний порт: %v", err)
	}

	tcpAddr := listener.Addr().(*net.TCPAddr)
	baseURL := fmt.Sprintf("http://127.0.0.1:%d", tcpAddr.Port)

	var lastActivity atomic.Int64
	lastActivity.Store(time.Now().Unix())

	server := &http.Server{
		Handler:           newWebHandler(webFS, externals, &lastActivity),
		ReadHeaderTimeout: 10 * time.Second,
	}

	serverErrCh := make(chan error, 1)
	go func() {
		if serveErr := server.Serve(listener); serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			serverErrCh <- serveErr
		}
		close(serverErrCh)
	}()

	launchURL := baseURL + "/"
	if initialOpenPath != "" {
		q := url.Values{}
		q.Set("open", initialOpenPath)
		q.Set("title", initialOpenTitle)
		if initialTranscodePath != "" {
			q.Set("transcode", initialTranscodePath)
		}
		launchURL = baseURL + "/?" + q.Encode()
	}

	fmt.Printf("Видиво v%s запущено: %s\n", appVersion, launchURL)
	if isPublicLAN {
		lanIPs := discoverLANIPv4()
		if len(lanIPs) == 0 {
			lanIPs = []string{"127.0.0.1"}
		}
		fmt.Println("Мережеві адреси LAN (для Smart TV, консолей, старих ПК і мобільних пристроїв):")
		for _, ip := range lanIPs {
			fmt.Printf("  Сучасний: http://%s:%d/\n", ip, tcpAddr.Port)
			fmt.Printf("  Legacy:   http://%s:%d/legacy/\n", ip, tcpAddr.Port)
			fmt.Printf("  Retro:    http://%s:%d/retro/\n", ip, tcpAddr.Port)
		}
	}

	shutdown := func() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_ = server.Shutdown(ctx)
	}

	if *headlessCheck {
		checkErr := runHeadlessCheck(baseURL)
		shutdown()
		if checkErr != nil {
			fmt.Fprintf(os.Stderr, "[FAIL] %v\n", checkErr)
			os.Exit(1)
		}
		fmt.Println("[PASS] Усі перевірки --headless-check успішно пройдено.")
		return
	}

	sigCh := make(chan os.Signal, 1)
	notifyShutdownSignals(sigCh)

	appClosedCh := make(chan struct{})
	var closeOnce sync.Once
	triggerShutdown := func() {
		closeOnce.Do(func() {
			close(appClosedCh)
		})
	}

	startIdleMonitor := func(idleTimeout time.Duration) {
		if *keepAlive {
			return
		}
		go func() {
			ticker := time.NewTicker(15 * time.Second)
			defer ticker.Stop()
			for range ticker.C {
				idleFor := time.Since(time.Unix(lastActivity.Load(), 0))
				if idleFor >= idleTimeout {
					triggerShutdown()
					return
				}
			}
		}()
	}

	if !*noOpen {
		startedAt := time.Now()
		cmd, isAppWindow, launchErr := launchDesktopWindow(launchURL)
		if launchErr != nil {
			log.Printf("Не вдалося автоматично відкрити вікно (%v). Відкрийте вручну: %s", launchErr, launchURL)
			startIdleMonitor(5 * time.Minute)
		} else if cmd != nil {
			if !isAppWindow {
				// У fallback-браузері (Firefox / xdg-open / rundll32) процес запускача одразу завершується;
				// м'яко зупиняємо сервер після тривалої неактивності, щоб не лишати зомбі-процесів.
				startIdleMonitor(5 * time.Minute)
			}
			go func() {
				_ = cmd.Wait()
				if isAppWindow && time.Since(startedAt) >= 2*time.Second {
					triggerShutdown()
				} else if isAppWindow {
					// Вікно передало керування вже відкритому профілю — переходимо на моніторинг активності.
					startIdleMonitor(5 * time.Minute)
				}
			}()
		}
	}

	select {
	case <-sigCh:
	case <-appClosedCh:
	case serveErr := <-serverErrCh:
		if serveErr != nil {
			log.Fatalf("Помилка локального HTTP-сервера: %v", serveErr)
		}
	}

	shutdown()
}
