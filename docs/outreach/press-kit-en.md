# English Press Kit & Community Launch Copy — Vydyvo («Видиво») v1.0.0

This document provides verified project facts, technical highlights, and ready-to-publish, non-promotional launch submissions for **Show HN (Hacker News)**, **Product Hunt**, **AlternativeTo**, and **FOSS / Linux publications** (e.g., It's FOSS, OMG! Linux, LinuxLinks, GamingOnLinux / FOSS Weekly).

> **Communication Standard:** Honest, technically accurate, zero hype, zero fake upvotes or astroturfing. Lead with verifiable engineering decisions and an instant browser demo that requires no account or installation.

---

## 1. Project Fact Sheet

| Field | Details |
|---|---|
| **Name** | Vydyvo (Ukrainian: *Видиво*) |
| **Tagline** | Open-source, Ukrainian-first cross-platform video player (zero-dependency web core + native Go, Kotlin, SwiftUI & Electron wrappers) |
| **Current Release** | `v1.0.0` (released December 24, 2026) |
| **Platforms** | Web / PWA (iOS/iPadOS Safari incl. iPhone 11, Android, Desktop), Android 7.0+ (`.apk`), Windows 10/11 (Go portable `.exe`, Electron NSIS/Portable), Linux (`x86_64` & `arm64`: Go binary, `.AppImage`, `.deb`), iOS / iPadOS 15.0+ (SwiftUI source & XcodeGen) |
| **Tech Stack** | Zero-runtime-dependency ES Modules JS / HTML5 / CSS3 core; embedded local `HTTP 206 Partial Content` servers in Go 1.22 (`embed.FS`), Kotlin (Android API 24–35), Swift 5.9 (iOS 15+), and Electron 35 |
| **License** | MIT (open source; verify root `LICENSE` file is committed before launch) |
| **Accessibility** | WCAG 2.1 AA compliant, subtitle contrast up to `19.34:1`, dark / light / system themes, `≥ 40 px` touch targets, keyboard-only navigation, ARIA live announcements |
| **Testing** | 10 unit tests (Node Test Runner) + 25 Playwright/Chrome E2E tests (0 console/page/HTTP errors) |
| **Live Web / PWA Player** | https://joncarterisaman-source.github.io/vydyvo-video-player/ |
| **Official Website** | https://joncarterisaman-source.github.io/vydyvo-video-player/website/ |
| **GitHub Repository** | https://github.com/joncarterisaman-source/vydyvo-video-player |
| **Releases & Binaries** | https://github.com/joncarterisaman-source/vydyvo-video-player/releases |

---

## 2. Show HN (Hacker News) Submission

> **HN Guidelines Reminder:** Keep the title factual and under 80 characters, link directly to the live player or GitHub repo, and post a grounded, technical top-level comment immediately after submitting. Never ask anyone to upvote.

**Title (option A — link to GitHub repo):**
`Show HN: Vydyvo – Ukrainian open-source video player (zero-dep JS + Go/Kotlin/Swift)`

**Title (option B — link to live Web/PWA demo):**
`Show HN: Vydyvo – Zero-dependency cross-platform video player with Cyrillic hotkeys`

**URL:**
`https://github.com/joncarterisaman-source/vydyvo-video-player`
*(or `https://joncarterisaman-source.github.io/vydyvo-video-player/`)*

**Author's First Comment:**
```text
Hi HN,

I built Vydyvo («Видиво»), an open-source, Ukrainian-first cross-platform video player that runs as an offline-capable PWA and ships native/desktop wrappers for Android, Windows, Linux, and iOS/iPadOS.

Live demo (works immediately with 3 bundled 720p videos, no sign-up):
https://joncarterisaman-source.github.io/vydyvo-video-player/

Website:
https://joncarterisaman-source.github.io/vydyvo-video-player/website/

Releases (APK, Go single-file binaries, AppImage, deb, Windows NSIS/Portable):
https://github.com/joncarterisaman-source/vydyvo-video-player/releases

A few engineering decisions I'd love feedback on:

1. Zero runtime dependencies in the web core: Everything — state management, player controller, DOM rendering (zero innerHTML / eval), and client-side SRT-to-WebVTT conversion with UTF-8 Cyrillic support — is plain ES Modules JS + HTML5 + CSS3.

2. Physical keyboard layout independence (`event.code`): A recurring annoyance for Ukrainian users is that media shortcuts stop working whenever the Cyrillic (ЙЦУКЕН) keyboard layout is active. Binding to physical key codes makes Play/Pause, J/K/L, frame stepping (`,` / `.`), subtitles, and fullscreen work identically in both Ukrainian and English layouts.

3. Offline byte-range seeking via tiny embedded HTTP 206 servers: Instead of relying on `file://` quirks, the Go desktop launcher (~15 MB single binary using `embed.FS`), Kotlin Android app (~12 MB APK), and SwiftUI iOS wrapper each serve bundled/local media over localhost with `HTTP 206 Partial Content` support.

4. Precision A–B loop & accessibility: Switched the A–B loop check from `timeupdate` (~250ms drift) to `requestAnimationFrame`, cutting overshoot to milliseconds. Tested to WCAG 2.1 AA (up to 19.34:1 subtitle contrast, >=40px tap targets, ARIA live announcements, full keyboard navigation) with 10 unit tests and 25 Playwright E2E tests.

Limitations / next steps:
- Playback codecs depend on the underlying OS/browser media engine (so exotic MKV codecs that Chromium/WebKit don't decode natively won't play).
- iOS builds are currently unsigned IPAs (sideload or Xcode build), while Safari "Add to Home Screen" PWA provides instant zero-App-Store installation (tested on iPhone 11 and iPad with safe-area insets).

Happy to answer any questions about the architecture, accessibility choices, or cross-platform packaging!
```

---

## 3. Product Hunt Submission

**Name:** Vydyvo

**Tagline (≤ 60 chars):**
`Open-source Ukrainian video player for Web, Mobile & Desktop` *(60 chars)*

**Links:**
- Primary URL: `https://joncarterisaman-source.github.io/vydyvo-video-player/website/`
- Live App / PWA: `https://joncarterisaman-source.github.io/vydyvo-video-player/`
- GitHub: `https://github.com/joncarterisaman-source/vydyvo-video-player`

**Short Description (≤ 260 chars):**
> Vydyvo («Видиво») is a free, open-source, Ukrainian-first video player with zero trackers. Play local files or URLs with instant SRT/VTT subtitles, A–B loops, frame stepping, timestamp bookmarks, and layout-independent hotkeys on Web/PWA, Android, iOS, Windows & Linux.

**Topics / Categories:**
`Open Source`, `Video`, `Productivity`, `Accessibility`, `Developer Tools`

**Gallery Media (use from `proof/`):**
1. `proof/01-desktop-dark-playing.png` — Dark theme desktop playback with Ukrainian WebVTT subtitles
2. `proof/02-desktop-light-settings.png` — Light theme ("Warm Alabaster") with settings popover & A–B loop controls
3. `proof/03-desktop-shortcuts-dialog.png` — Dual-layout keyboard shortcuts modal
4. `proof/05-iphone11-portrait.png` — iPhone 11 PWA portrait view with safe-area support
5. `proof/06-ipad-portrait.png` — iPad portrait view

**Maker's First Comment:**
```text
Hey Product Hunt! 👋

We built Vydyvo («Видиво») because watching videos, studying lectures, or reviewing local clips in Ukrainian shouldn't mean fighting half-translated interfaces or hotkeys that break every time you switch to a Cyrillic keyboard layout.

What makes Vydyvo different:
- Zero-dependency web core (no ads, no telemetry, no accounts)
- Works immediately in your browser or installs offline as a PWA (including iPhone 11 & iPad via Safari)
- Ready-to-run downloads for Android (.apk), Windows (portable .exe & installer), and Linux (Go binary, .AppImage, .deb)
- Built-in SRT-to-WebVTT converter with proper UTF-8 Cyrillic rendering
- High-precision A–B loop, frame-by-frame stepping, timestamp bookmarks with notes & Undo, and PNG frame snapshots
- WCAG 2.1 AA accessible (dark/light/system themes, high-contrast subtitles up to 19.34:1, keyboard-first UX)

You can try it live in 10 seconds with 3 bundled Ukrainian HD clips:
https://joncarterisaman-source.github.io/vydyvo-video-player/

All source code and releases are open on GitHub:
https://github.com/joncarterisaman-source/vydyvo-video-player

We'd love your honest feedback on features, codec edge cases, or platforms you'd like improved in v1.1!
```

---

## 4. AlternativeTo Listing Draft

- **Application Name:** Vydyvo
- **Official Website:** `https://joncarterisaman-source.github.io/vydyvo-video-player/website/`
- **Web App URL:** `https://joncarterisaman-source.github.io/vydyvo-video-player/`
- **Source Code:** `https://github.com/joncarterisaman-source/vydyvo-video-player`
- **License / Cost:** Free, Open Source (MIT)
- **Platforms:** Web, Progressive Web App (PWA), Android, Windows, Linux, iPhone, iPad
- **Category:** Video & Movies → Video Players
- **Tags:** `video-player`, `open-source`, `pwa`, `subtitles`, `webvtt`, `srt`, `accessibility`, `ukrainian`, `a-b-loop`, `offline`
- **Description:**
  > Vydyvo («Видиво») is an open-source, cross-platform video player designed with a Ukrainian interface, accessibility (WCAG 2.1 AA), and offline usability in mind. Built around a zero-dependency HTML5/ES-JavaScript core wrapped in lightweight native shells (Go, Kotlin, SwiftUI, and Electron), it supports local video files (MP4, WebM, MOV, MKV, OGG) and direct HTTP(S) streams. Key features include client-side SRT-to-WebVTT subtitle conversion with UTF-8 Cyrillic support, customizable high-contrast subtitles, physical-key shortcuts that work across Ukrainian (ЙЦУКЕН) and English (QWERTY) layouts, precision A–B segment looping, frame-by-frame stepping, chapter navigation, timecode bookmarks with notes and Undo, PNG frame snapshots, Picture-in-Picture, and dark/light/system themes.
- **Suggested Alternatives Relationship:** Lightweight, web/PWA-first and accessibility-focused alternative to VLC media player, mpv, IINA, and browser-based players.

---

## 5. Pitch Email for FOSS & Linux Blogs (It's FOSS, OMG! Linux, LinuxLinks, FOSS Force)

**Subject:** Open-source tip: Vydyvo v1.0 – Lightweight cross-platform video player with Go binaries, AppImage & .deb

Hello [Editor / Publication Team],

I'm reaching out to share a new open-source project that might fit your Linux/FOSS software coverage: **Vydyvo (`v1.0.0`)**, a lightweight, privacy-respecting video player built with a zero-dependency web core and native desktop/mobile wrappers.

**Highlights for Linux & FOSS readers:**
- **Multiple native-friendly Linux packages:** Ships both as a standalone ~15 MB Go binary (`vydyvo-linux-amd64` / `arm64`, using `embed.FS` and an embedded HTTP 206 server with a `.desktop` installer script) and as Electron `.AppImage` and `.deb` packages (`x86_64` and `arm64`) with video MIME associations.
- **Also runs everywhere else:** Windows (portable Go `.exe` + NSIS installer), Android (`vydyvo-android.apk`), iOS/iPadOS (SwiftUI source + Safari PWA), and directly in any modern browser.
- **Thoughtful UX & Accessibility:** WCAG 2.1 AA compliant, dark/light/system themes, high-contrast customizable subtitles (client-side `.srt` → WebVTT conversion), precision `requestAnimationFrame` A–B loop, frame-by-frame stepping, timecode bookmarks with Undo, and physical `event.code` shortcuts that work regardless of active keyboard layout (Ukrainian ЙЦУКЕН or English QWERTY).
- **Zero telemetry, fully verifiable:** Clean modular codebase (no `innerHTML`/`eval`) backed by 10 unit tests and 25 Playwright E2E tests.

**Links:**
- GitHub Repository: https://github.com/joncarterisaman-source/vydyvo-video-player
- Releases (Linux Go/AppImage/deb, Windows, Android): https://github.com/joncarterisaman-source/vydyvo-video-player/releases
- Live Browser / PWA Demo: https://joncarterisaman-source.github.io/vydyvo-video-player/
- Project Website: https://joncarterisaman-source.github.io/vydyvo-video-player/website/

Screenshots (desktop dark/light themes, keyboard shortcuts, mobile/iPad) are in the repository's `proof/` folder. Let me know if you'd like any extra details!

Best regards,
[Your Name]
[Contact Email / GitHub Handle]
