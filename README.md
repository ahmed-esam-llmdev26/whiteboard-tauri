<p align="center">
  <img src="docs/icon.png" width="96" alt="Whiteboard icon">
</p>

<h1 align="center">Whiteboard</h1>

<p align="center">
  An offline whiteboard for Windows. Pen-first ink, local boards, no account, 4.4 MB installer.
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

Microsoft retires the standalone Whiteboard apps in October 2026, and the web version wants an
account and a connection. This is the desktop app without either: it opens on a blank board,
writes to a local database, and never calls the network.

It is built with Tauri 2. The UI is React and canvas, the shell is Rust, and the app runs in
the WebView2 runtime that is already part of Windows, which is why the installer is 4.4 MB
instead of carrying a browser inside it.

## Features

**Ink.** Real pointer pressure, so a stroke thins where you press lighter. Three pen sizes, a
highlighter, a stroke eraser, a laser pointer, sixteen colours. Ink to shape turns a rough
drawing into a line, rectangle, triangle, diamond, ellipse or circle. A ruler gives you a
straight edge you can drag and rotate. Select ink and press Text to convert handwriting with
Windows Ink, offline.

**Objects.** Sticky notes in the eight Microsoft colours, text with bold, italic, size,
bullets and alignment, eleven shapes, images, LaTeX equations, reaction stickers. Notes
shrink their text to fit. Objects rotate, lock, hide for staged reveals, and duplicate.

**Selection.** Click, marquee, Ctrl+click, or a lasso around loose content, with snapping
guides, resize handles, arrow-key nudging, align and distribute, and export of just the
selection as its own PNG.

**Presenting.** Staged reveals, step badges that renumber themselves, quiz cards with a hidden
answer, lesson packs that run several boards in order, a timer with a chime, read aloud with
the system voices, and board recording with the microphone.

**Files.** A gallery with live thumbnails, search and sort; autosave 700 ms after the last
change; version history with 30 snapshots and restore; export to PNG, transparent PNG, PDF
and vector SVG; import PDF pages; paste an image or text from the clipboard.

## Requirements

- Windows 10 or 11, 64-bit.
- WebView2, which ships with Windows 11 and arrives with updates on Windows 10. The installer
  embeds the bootstrapper for machines that do not have it yet.
- To build it yourself: Node 20 or newer, Rust 1.77 or newer with the MSVC build tools.

## Build it

**In the cloud.** Push a tag and GitHub Actions builds the app on `windows-latest`, smoke
tests it, and attaches the installers to a release:

```bash
git tag v0.3.1
git push origin v0.3.1
```

Every push to `main` runs the same build, smoke test and measurement without the release
step.

**On your machine.**

```bash
npm install
npm run tauri build    # MSI and NSIS installers in src-tauri/target/release/bundle
```

## Run it

```bash
npm install
npm run tauri dev      # desktop window against the Vite dev server
npm run dev            # or just the UI in a browser, no shell
```

The renderer never talks to Tauri directly. `src/desktop/bridge.ts` is the only file that
knows a shell exists, and it falls back to plain browser behaviour when there is none, so the
same build runs in a tab and in the desktop window.

## What the Rust side does

| Job | How |
| --- | --- |
| Window and tray | `tauri.conf.json`, plus a tray menu with Show and Quit in `src-tauri/src/lib.rs` |
| Handwriting to text | `recognize_ink` writes the strokes to a temp file and runs `ink-recognize.ps1` through PowerShell, which calls the Windows Ink recogniser. Offline |
| Save an export | `save_file` opens the native save dialog, then writes the bytes the renderer hands it |
| Copy the board as an image | `copy_image` decodes the PNG and puts it on the clipboard |
| Print | `print_window` opens the WebView2 print dialog |

## What CI checks

`.github/workflows/build.yml` runs on `windows-latest` for every push and every tag:

- builds the app with `tauri build`;
- launches the built exe with `--smoke-test`, which runs the shell's own jobs without a person
  in front of it: it checks the window exists, sends a stroke through the Windows Ink bridge,
  puts a PNG on the clipboard, and writes an export to a temp file. The job fails if any of
  them does not answer;
- starts the app again to record installer size, startup time and memory.

The smoke report from the latest run is in the job summary of the Actions tab.

## Installers

Every tagged build publishes its installers on the [releases page](https://github.com/ahmed-esam-llmdev26/whiteboard-tauri/releases):

- `Whiteboard_<version>_x64-setup.exe` — the installer.
- `Whiteboard_<version>_x64_en-US.msi` — the same build as an MSI.

## Layout

| Path | What lives there |
| --- | --- |
| `src` | The React app: canvas, model, UI, storage, export, voice, recording |
| `src/desktop/bridge.ts` | The one file that knows whether a shell is present |
| `src-tauri/src/lib.rs` | Rust commands, tray, window setup, smoke test |
| `src-tauri/ink-recognize.ps1` | The Windows Ink bridge script |
| `src-tauri/tauri.conf.json` | Window, bundle targets, resources, icons |
| `scripts/measure.ps1` | Size, startup and memory measurement used by the workflow |
| `.github/workflows/build.yml` | Build, smoke test, measurement, release |

## License

MIT. See [LICENSE](LICENSE).
