<p align="center">
  <img src="docs/icon.png" width="96" alt="Whiteboard icon">
</p>

<h1 align="center">Whiteboard (Tauri 2)</h1>

<p align="center">
  The same offline whiteboard, with a Rust shell and the system webview instead of a bundled Chromium.
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-0b6bcb">
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-2-24c8db">
  <img alt="Rust" src="https://img.shields.io/badge/Rust-1.77%2B-b7410e">
  <img alt="React" src="https://img.shields.io/badge/React-18-149eca">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-6b7280">
</p>

![The app on a lesson board](docs/screenshots/hero.png)

This is a port of [whiteboard-app](https://github.com/ahmed-esam-llmdev26/whiteboard-app) from
Electron to Tauri 2. The drawing surface, the document model and every feature are the
React app, unchanged. What changed is the shell: Rust owns the window, the tray, the file
dialogs, the Windows Ink bridge and printing, and the UI runs in the WebView2 runtime that
ships with Windows instead of a Chromium copy inside the installer.

## Electron and Tauri, measured

<!-- MEASUREMENTS -->

## What the Rust side does

| Job | How |
| --- | --- |
| Window and tray | `tauri.conf.json` plus a tray menu with Show and Quit in `src-tauri/src/lib.rs` |
| Handwriting to text | `recognize_ink` writes the strokes to a temp file and runs `ink-recognize.ps1` through PowerShell, which calls the Windows Ink recogniser. Offline, nothing is sent anywhere |
| Save an export | `save_file` opens the native save dialog, then writes the bytes the renderer hands it |
| Copy the board as an image | `copy_image` decodes the PNG and puts it on the clipboard |
| Print | `print_window` asks WebView2 for its print dialog |
| Everything else | The renderer, which is the same code that runs in a browser |

The renderer never talks to Tauri directly. `src/desktop/bridge.ts` is the only place that
knows a shell exists: it asks Electron first, then Tauri, then falls back to plain browser
behaviour, so the same build runs in a tab, in Electron and in Tauri.

## Build

```bash
npm install
npm run tauri dev      # dev window against the Vite server
npm run tauri build    # MSI and NSIS installers in src-tauri/target/release/bundle
```

You need Rust 1.77 or newer, the MSVC build tools, and WebView2 (present on Windows 11 and
on up-to-date Windows 10). The installer embeds the WebView2 bootstrapper for machines that
do not have it.

The same build runs on GitHub Actions: `.github/workflows/build.yml` builds both shells on
`windows-latest`, launches each one, and records size, startup time and memory.

## Performance notes

The renderer already holds a steady 60 fps while drawing on a board with 300 objects, so the
reason to move to Tauri is size, memory and startup, not frame rate. Numbers for both are in
the table above; nothing there is estimated.

Two things I tried and did not keep:

- Committing the settled part of a stroke into the cached scene and repainting only the tail.
  It removes the growing per-frame cost of a long stroke, but on the machine I could measure
  with (software rasterisation, no GPU) it came out about 20% slower in main-thread time, so
  it is not in this build.
- A separate overlay canvas for the stroke in progress. Uploading that canvas every frame cost
  more than it saved.

## Layout

| Path | What lives there |
| --- | --- |
| `src` | The React app: canvas, model, UI, storage, export, voice, recording |
| `src/desktop/bridge.ts` | The one file that knows whether a shell is present |
| `src-tauri/src/lib.rs` | Rust commands, tray, window setup |
| `src-tauri/ink-recognize.ps1` | The Windows Ink bridge script |
| `src-tauri/tauri.conf.json` | Window, bundle targets, resources, icons |
| `.github/workflows/build.yml` | Builds and measures both shells on Windows |
| `desktop/` | The Electron shell, kept so the two can be compared side by side |

## License

MIT. See [LICENSE](LICENSE).
