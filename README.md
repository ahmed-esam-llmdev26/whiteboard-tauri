<p align="center">
  <img src="docs/icon.png" width="96" alt="Whiteboard icon">
</p>

<h1 align="center">Whiteboard (Tauri 2)</h1>

<p align="center">
  An offline whiteboard for Windows with a Rust shell and the system webview, instead of a bundled Chromium.
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-0b6bcb">
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-2-24c8db">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-1.77%2B-b7410e">
  <img alt="React" src="https://img.shields.io/badge/React-18-149eca">
  <img alt="Installer" src="https://img.shields.io/badge/installer-4.4%20MB-2f855a">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-6b7280">
</p>

![The app on a lesson board](docs/screenshots/hero.png)

Microsoft retires the standalone Whiteboard apps in October 2026, and the web version wants
an account and a connection. This is the desktop app without either. It is a port of
[whiteboard-app](https://github.com/ahmed-esam-llmdev26/whiteboard-app) from Electron to
Tauri 2: the React app is the same, the shell is Rust, and the UI runs in the WebView2
runtime that already ships with Windows.

## What it does

**Ink.** Real pointer pressure, so a stroke thins where you press lighter. Three pen sizes,
a highlighter, a stroke eraser, a laser pointer, sixteen colours. Ink to shape turns a rough
drawing into a line, rectangle, triangle, diamond, ellipse or circle. A ruler gives you a
straight edge you can drag and rotate.

**Objects.** Sticky notes in the eight Microsoft colours, text with bold, italic, size,
bullets and alignment, eleven shapes, images, LaTeX equations, reaction stickers. Notes
shrink their text to fit. Objects rotate, lock, hide for staged reveals, and duplicate.

**Selection.** Click, marquee, Ctrl+click, or a lasso around loose content, with snapping
guides, resize handles, arrow-key nudging, align and distribute, and export of just the
selection.

**Presenting.** Staged reveals, step badges that renumber themselves, quiz cards with a
hidden answer, lesson packs that run several boards in order, a timer with a chime, read
aloud with the system voices, and board recording with the microphone.

**Files.** A gallery with live thumbnails, search and sort; autosave; version history with
30 snapshots and restore; export to PNG, transparent PNG, PDF and vector SVG; import PDF
pages; paste from the clipboard; print the board.

## Electron and Tauri, measured

Both shells were built and measured on the same machine, `windows-latest` on GitHub Actions,
by the workflow in `.github/workflows/build.yml`. Nothing in this table is estimated.

| | Electron 33 | Tauri 2 (WebView2) |
| --- | --- | --- |
| What you download | 98 MB zip, 369 MB unpacked | 4.4 MB setup.exe, 5.4 MB MSI |
| The app executable | 188.9 MB | 5.7 MB |
| Window ready, cold start | 332 ms | 675 ms |
| Memory, main process | 50.9 MB | 29.7 MB |
| Memory, every process the app runs | not measurable in CI (1 process seen) | 315.6 MB across 7 processes |

The memory rows come from the same script for both builds: it starts the exe, waits for the
window, lets it settle for eight seconds, then sums the working set of every process the app
runs. For Tauri that works: `whiteboard.exe` plus the `msedgewebview2.exe` processes, seven
in total. For Electron the script only ever saw the main process, so its total is not
quoted rather than quoted wrong. That gap is the next thing to fix in the measurement, and
until it is fixed the main-process row is the only memory figure that is like for like.

Startup varied between runs: Tauri showed its window in 507, 650 and 675 ms across three
runs, Electron in 274, 332 and 336 ms.

Two things to read carefully:

- **Startup went the wrong way.** Tauri took 675 ms to show a responsive window against
  Electron's 332 ms, cold, on the same runner. Launching WebView2 for the first time is not
  free and this build does nothing to warm it up.
- **The size difference is the real win.** 4.4 MB against 98 MB, because the webview is
  already on the machine instead of inside the installer.

## Build it

**In the cloud, with nothing installed.** Push a tag and the workflow builds both shells on
`windows-latest`, measures them, and attaches the installers to a GitHub release:

```bash
git tag v0.3.0
git push origin v0.3.0
```

Every push to `main` runs the same build and measurement without the release step, so the
numbers above can be reproduced from the Actions tab.

**On your machine.**

```bash
npm install
npm run tauri build    # MSI and NSIS installers in src-tauri/target/release/bundle
npm run tauri dev      # dev window against the Vite server
```

You need Rust 1.77 or newer with the MSVC build tools, Node 20 or newer, and WebView2 (on
Windows 11, and on Windows 10 that has kept up with updates). The installer embeds the
WebView2 bootstrapper for machines that do not have it yet.

## How the shell is wired

| Job | How |
| --- | --- |
| Window and tray | `tauri.conf.json`, plus a tray menu with Show and Quit in `src-tauri/src/lib.rs` |
| Handwriting to text | `recognize_ink` writes the strokes to a temp file and runs `ink-recognize.ps1` through PowerShell, which calls the Windows Ink recogniser. Offline |
| Save an export | `save_file` opens the native save dialog, then writes the bytes the renderer hands it |
| Copy the board as an image | `copy_image` decodes the PNG and puts it on the clipboard |
| Print | `print_window` opens the WebView2 print dialog |
| Everything else | The renderer: the same code that runs in a browser |

The renderer never talks to Tauri directly. `src/desktop/bridge.ts` is the only file that
knows a shell exists: it asks Electron first, then Tauri, then falls back to plain browser
behaviour, so one build runs in a tab, in Electron and in Tauri.

## Status and limitations

- **Handwriting to text is not tested on Windows.** The command, the script and the IPC path
  are written and the project builds, but no one has run recognition with a real pen yet. It
  reports "unavailable" instead of pretending when the recogniser cannot answer.
- **Printing and the tray menu** are wired and compile; they have not been exercised on
  Windows either.
- **Recording is WebM.** MP4 would need a transcoder.
- **Single user, offline.** No collaboration, no accounts, no network calls at runtime.
- The renderer already holds 60 fps while drawing on a board with 300 objects, so the move to
  Tauri is about size, memory and startup, not frame rate. An attempt to cache the settled
  part of a stroke and repaint only its tail measured about 20% slower in main-thread time on
  the machine I could measure with (software rasterisation, no GPU), so it is not in this
  build.

## Layout

| Path | What lives there |
| --- | --- |
| `src` | The React app: canvas, model, UI, storage, export, voice, recording |
| `src/desktop/bridge.ts` | The one file that knows whether a shell is present |
| `src-tauri/src/lib.rs` | Rust commands, tray, window setup |
| `src-tauri/ink-recognize.ps1` | The Windows Ink bridge script |
| `src-tauri/tauri.conf.json` | Window, bundle targets, resources, icons |
| `scripts/measure.ps1` | Size, startup and memory measurement used by the workflow |
| `.github/workflows/build.yml` | Builds and measures both shells, publishes a release on a tag |
| `desktop/` | The Electron shell, kept so the two can be compared side by side |

## License

MIT. See [LICENSE](LICENSE).
