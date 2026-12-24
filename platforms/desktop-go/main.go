package main

import (
	"bytes"
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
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
	".webm":        "video/webm",
	".ogg":         "video/ogg",
	".ogv":         "video/ogg",
	".vtt":         "text/vtt; charset=utf-8",
	".srt":         "text/plain; charset=utf-8",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".png":         "image/png",
	".svg":         "image/svg+xml",
	".ico":         "image/x-icon",
}

func newWebHandler(webFS fs.FS) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		cleanPath := path.Clean("/" + r.URL.Path)
		if cleanPath == "/" {
			cleanPath = "/index.html"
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

	// 2. Перевірка Range-запиту відеопотоку (HTTP 206 Partial Content)
	mediaPath := "/media/carpathians-dawn.mp4"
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
		return fmt.Errorf("некоректний Content-Range: %q", contentRange)
	}
	if len(bodyRange) != 1024 {
		return fmt.Errorf("очікувалося 1024 байт у Range-відповіді, отримано %d", len(bodyRange))
	}
	fmt.Printf("[OK] GET %s (Range: bytes=0-1023) -> %d (%s, Content-Range: %s, %d bytes)\n",
		mediaPath, respRange.StatusCode, respRange.Header.Get("Content-Type"), contentRange, len(bodyRange))

	return nil
}

func appProfileDir() string {
	cacheDir, err := os.UserCacheDir()
	if err != nil || cacheDir == "" {
		cacheDir = os.TempDir()
	}
	dir := filepath.Join(cacheDir, "vydyvo-desktop-profile")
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
	case "linux":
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
		for _, p := range knownPaths {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p
			}
		}
	}
	return ""
}

func launchDesktopWindow(url string) (cmd *exec.Cmd, isAppWindow bool, err error) {
	if browser := findChromiumAppBrowser(); browser != "" {
		args := []string{
			"--app=" + url,
			"--window-size=1360,860",
			"--new-window",
			"--no-first-run",
			"--no-default-browser-check",
			"--user-data-dir=" + appProfileDir(),
		}
		if runtime.GOOS == "linux" {
			args = append(args, "--class=vydyvo")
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
		fallback = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		fallback = exec.Command("open", url)
	default:
		fallback = exec.Command("xdg-open", url)
	}
	if startErr := fallback.Start(); startErr != nil {
		return nil, false, startErr
	}
	return fallback, false, nil
}

func main() {
	headlessCheck := flag.Bool("headless-check", false, "Запустити сервер, перевірити HTTP 200 + Range 206 та завершити роботу")
	noOpen := flag.Bool("no-open", false, "Не відкривати вікно браузера автоматично")
	port := flag.Int("port", 0, "Локальний TCP-порт (0 — автоматичний вільний порт)")
	flag.Parse()

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("Не вдалося ініціалізувати вбудовані ресурси: %v", err)
	}

	listenAddr := fmt.Sprintf("127.0.0.1:%d", *port)
	listener, err := net.Listen("tcp", listenAddr)
	if err != nil {
		log.Fatalf("Не вдалося відкрити локальний порт %s: %v", listenAddr, err)
	}

	tcpAddr := listener.Addr().(*net.TCPAddr)
	baseURL := fmt.Sprintf("http://127.0.0.1:%d", tcpAddr.Port)

	server := &http.Server{
		Handler:           newWebHandler(webFS),
		ReadHeaderTimeout: 10 * time.Second,
	}

	serverErrCh := make(chan error, 1)
	go func() {
		if serveErr := server.Serve(listener); serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			serverErrCh <- serveErr
		}
		close(serverErrCh)
	}()

	fmt.Printf("Видиво запущено: %s\n", baseURL)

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
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)

	appClosedCh := make(chan struct{})
	if !*noOpen {
		startedAt := time.Now()
		cmd, isAppWindow, launchErr := launchDesktopWindow(baseURL)
		if launchErr != nil {
			log.Printf("Не вдалося автоматично відкрити вікно (%v). Відкрийте вручну: %s", launchErr, baseURL)
		} else if cmd != nil {
			go func() {
				_ = cmd.Wait()
				// Якщо --app вікно реально працювало (>= 2 с) і користувач його закрив, завершуємо сервер.
				if isAppWindow && time.Since(startedAt) >= 2*time.Second {
					close(appClosedCh)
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
