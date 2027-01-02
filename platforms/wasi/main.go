package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

const wasiVersion = "1.6.0"

type formatInfo struct {
	Extension string `json:"extension"`
	Category  string `json:"category"`
	Era       string `json:"era"`
	Engine    string `json:"engine"`
	MimeType  string `json:"mimeType"`
}

type playlistEntry struct {
	Title string `json:"title"`
	URL   string `json:"url"`
}

var formatCatalog = map[string]formatInfo{
	// 1983–1995 vintage browser-native & FFmpeg formats
	".mid":  {".mid", "audio", "1983", "WebAudio MIDI Synth", "audio/midi"},
	".midi": {".midi", "audio", "1983", "WebAudio MIDI Synth", "audio/midi"},
	".kar":  {".kar", "audio", "1983", "WebAudio MIDI Karaoke", "audio/midi"},
	".aiff": {".aiff", "audio", "1988", "Native WebAudio PCM / FFmpeg", "audio/aiff"},
	".aif":  {".aif", "audio", "1988", "Native WebAudio PCM / FFmpeg", "audio/aiff"},
	".au":   {".au", "audio", "1989", "Native WebAudio Sun AU / FFmpeg", "audio/basic"},
	".snd":  {".snd", "audio", "1989", "Native WebAudio Sun AU / FFmpeg", "audio/basic"},
	".voc":  {".voc", "audio", "1989", "Native WebAudio Creative VOC / FFmpeg", "audio/x-voc"},
	".fli":  {".fli", "video", "1989", "Native Canvas FLIC / FFmpeg", "video/x-fli"},
	".flc":  {".flc", "video", "1991", "Native Canvas FLIC / FFmpeg", "video/x-flc"},
	".wav":  {".wav", "audio", "1991", "HTML5 Native", "audio/wav"},
	".mov":  {".mov", "video", "1991", "HTML5 Native / FFmpeg", "video/quicktime"},
	".avi":  {".avi", "video", "1992", "FFmpeg Transcoder", "video/x-msvideo"},
	".mpg":  {".mpg", "video", "1993", "FFmpeg Transcoder", "video/mpeg"},
	".mpeg": {".mpeg", "video", "1993", "FFmpeg Transcoder", "video/mpeg"},
	".mp3":  {".mp3", "audio", "1993", "HTML5 Native", "audio/mpeg"},
	".smk":  {".smk", "video", "1994", "FFmpeg Transcoder", "video/x-smacker"},
	".bik":  {".bik", "video", "1999", "FFmpeg Transcoder", "video/x-bink"},
	".roq":  {".roq", "video", "1996", "FFmpeg Transcoder", "video/x-roq"},
	".vob":  {".vob", "video", "1996", "FFmpeg Transcoder", "video/dvd"},
	".wmv":  {".wmv", "video", "1999", "FFmpeg Transcoder", "video/x-ms-wmv"},
	".wma":  {".wma", "audio", "1999", "FFmpeg Audio (-vn)", "audio/x-ms-wma"},
	".rmvb": {".rmvb", "video", "2002", "FFmpeg Transcoder", "application/vnd.rn-realmedia-vbr"},
	".3gp":  {".3gp", "video", "2002", "FFmpeg Transcoder", "video/3gpp"},
	".mkv":  {".mkv", "video", "2002", "HTML5 Native / FFmpeg AC-3/DTS", "video/x-matroska"},
	".flv":  {".flv", "video", "2003", "mpegts.js / FFmpeg", "video/x-flv"},
	".flac": {".flac", "audio", "2001", "HTML5 Native", "audio/flac"},
	".mp4":  {".mp4", "video", "2001", "HTML5 Native", "video/mp4"},
	".ts":   {".ts", "stream", "1995", "mpegts.js / HLS", "video/mp2t"},
	".m3u8": {".m3u8", "stream", "2009", "hls.js / Safari Native HLS", "application/vnd.apple.mpegurl"},
	".webm": {".webm", "video", "2010", "HTML5 Native", "video/webm"},
	".mpd":  {".mpd", "stream", "2012", "dash.js (MPEG-DASH)", "application/dash+xml"},
	".opus": {".opus", "audio", "2012", "HTML5 Native", "audio/opus"},
	// Subtitles & Playlists
	".vtt":  {".vtt", "subtitle", "2010", "Vydyvo Subtitle Parser", "text/vtt"},
	".srt":  {".srt", "subtitle", "2000", "Vydyvo Subtitle Parser", "text/plain"},
	".ass":  {".ass", "subtitle", "2002", "Vydyvo Subtitle Parser", "text/plain"},
	".ssa":  {".ssa", "subtitle", "1999", "Vydyvo Subtitle Parser", "text/plain"},
	".ttml": {".ttml", "subtitle", "2010", "Vydyvo Subtitle Parser", "application/ttml+xml"},
	".lrc":  {".lrc", "subtitle", "1998", "Vydyvo Lyrics Engine", "text/plain"},
	".usf":  {".usf", "subtitle", "2003", "Vydyvo Subtitle Parser", "application/xml"},
	".pjs":  {".pjs", "subtitle", "2001", "Vydyvo Subtitle Parser", "text/plain"},
	".aqt":  {".aqt", "subtitle", "2001", "Vydyvo Subtitle Parser", "text/plain"},
	".m3u":  {".m3u", "playlist", "1996", "Vydyvo Playlist Parser", "audio/x-mpegurl"},
	".pls":  {".pls", "playlist", "1997", "Vydyvo Playlist Parser", "audio/x-scpls"},
	".xspf": {".xspf", "playlist", "2005", "Vydyvo Playlist Parser", "application/xspf+xml"},
	".b4s":  {".b4s", "playlist", "2002", "Vydyvo Playlist Parser", "application/xml"},
	".smil": {".smil", "playlist", "1998", "Vydyvo Playlist Parser", "application/smil+xml"},
}

var srtTimeRe = regexp.MustCompile(`(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})`)

func printUsage() {
	fmt.Printf("Видиво WASI v%s — Універсальний WebAssembly CLI (Wasmtime / Wasmer / WasmEdge / Wazero / Node WASI)\n\n", wasiVersion)
	fmt.Println("Команди:")
	fmt.Println("  info                      Показати версію та статистику підтримуваних форматів (1983–2027)")
	fmt.Println("  inspect <file>            Визначити епоху, категорію, MIME-тип і рушій відтворення файлу")
	fmt.Println("  parse-playlist [file|-]   Розібрати плейлист M3U/M3U8/PLS у JSON")
	fmt.Println("  srt2vtt [file|-]          Конвертувати субтитри SubRip (.srt) у WebVTT (.vtt)")
}

func openInput(arg string) (io.ReadCloser, error) {
	if arg == "" || arg == "-" {
		return io.NopCloser(os.Stdin), nil
	}
	return os.Open(arg)
}

func cmdInspect(target string) {
	ext := strings.ToLower(filepath.Ext(target))
	info, ok := formatCatalog[ext]
	if !ok {
		info = formatInfo{
			Extension: ext,
			Category:  "media",
			Era:       "1983–2027",
			Engine:    "FFmpeg Universal Transcoder",
			MimeType:  "application/octet-stream",
		}
	}
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	_ = enc.Encode(info)
}

func cmdParsePlaylist(arg string) error {
	r, err := openInput(arg)
	if err != nil {
		return err
	}
	defer r.Close()

	var entries []playlistEntry
	plsFiles := make(map[string]string)
	plsTitles := make(map[string]string)
	var plsOrder []string

	scanner := bufio.NewScanner(r)
	pendingTitle := ""
	isPLS := false

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		if strings.EqualFold(line, "[playlist]") {
			isPLS = true
			continue
		}
		if isPLS {
			eq := strings.IndexByte(line, '=')
			if eq <= 0 {
				continue
			}
			key := strings.ToLower(strings.TrimSpace(line[:eq]))
			val := strings.TrimSpace(line[eq+1:])
			if strings.HasPrefix(key, "file") {
				idx := strings.TrimPrefix(key, "file")
				plsFiles[idx] = val
				plsOrder = append(plsOrder, idx)
			} else if strings.HasPrefix(key, "title") {
				idx := strings.TrimPrefix(key, "title")
				plsTitles[idx] = val
			}
			continue
		}
		if strings.HasPrefix(line, "#EXTINF:") {
			if comma := strings.IndexByte(line, ','); comma >= 0 {
				pendingTitle = strings.TrimSpace(line[comma+1:])
			}
			continue
		}
		if strings.HasPrefix(line, "#") {
			continue
		}
		title := pendingTitle
		if title == "" {
			title = filepath.Base(line)
		}
		entries = append(entries, playlistEntry{Title: title, URL: line})
		pendingTitle = ""
	}
	if err := scanner.Err(); err != nil {
		return err
	}

	if isPLS {
		for _, idx := range plsOrder {
			u := plsFiles[idx]
			t := plsTitles[idx]
			if t == "" {
				t = filepath.Base(u)
			}
			entries = append(entries, playlistEntry{Title: t, URL: u})
		}
	}

	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(entries)
}

func cmdSrt2Vtt(arg string) error {
	r, err := openInput(arg)
	if err != nil {
		return err
	}
	defer r.Close()

	data, err := io.ReadAll(r)
	if err != nil {
		return err
	}
	text := strings.TrimPrefix(string(data), "\xef\xbb\xbf")
	text = strings.ReplaceAll(text, "\r\n", "\n")
	text = strings.ReplaceAll(text, "\r", "\n")
	converted := srtTimeRe.ReplaceAllString(text, "$1.$2 --> $3.$4")

	fmt.Println("WEBVTT")
	fmt.Println()
	fmt.Print(strings.TrimLeft(converted, "\n"))
	if !strings.HasSuffix(converted, "\n") {
		fmt.Println()
	}
	return nil
}

func main() {
	if len(os.Args) < 2 {
		printUsage()
		return
	}

	switch os.Args[1] {
	case "-h", "--help", "help":
		printUsage()
	case "-v", "--version", "version", "info":
		fmt.Printf("Видиво WASI v%s (wasip1/wasm) | 150+ форматів (1983–2027) | %d еталонних профілів у каталозі\n", wasiVersion, len(formatCatalog))
	case "inspect":
		if len(os.Args) < 3 {
			fmt.Fprintln(os.Stderr, "Помилка: вкажіть ім'я файлу після inspect")
			os.Exit(1)
		}
		cmdInspect(os.Args[2])
	case "parse-playlist":
		arg := "-"
		if len(os.Args) >= 3 {
			arg = os.Args[2]
		}
		if err := cmdParsePlaylist(arg); err != nil {
			fmt.Fprintf(os.Stderr, "Помилка розбору плейлиста: %v\n", err)
			os.Exit(1)
		}
	case "srt2vtt":
		arg := "-"
		if len(os.Args) >= 3 {
			arg = os.Args[2]
		}
		if err := cmdSrt2Vtt(arg); err != nil {
			fmt.Fprintf(os.Stderr, "Помилка конвертації SRT->VTT: %v\n", err)
			os.Exit(1)
		}
	default:
		fmt.Fprintf(os.Stderr, "Невідома команда: %s\n", os.Args[1])
		printUsage()
		os.Exit(1)
	}
}
