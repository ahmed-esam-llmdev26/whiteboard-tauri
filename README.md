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
straight edge you can drag and rotate.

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

## Local search and lessons

Both run on the machine, with no API key and no telemetry.

**Search across every board.** Open Settings, then *Search all boards*: the app indexes every
board on first use, answers a query with the block it came from, and clicking a result opens
that board and moves the canvas to the block. Boards are cut into blocks (a text box, a quiz card, or a
cluster of notes that sit together), each block is embedded with `all-MiniLM-L6-v2` as a
quantised ONNX model on the CPU, and the vectors live in SQLite next to the boards. The
model is 22 MB and is fetched once, then everything works offline.

The in-app search is covered by `tests/search-ui.mjs`, which seeds a board, opens the panel,
searches, clicks the top result and asserts that the board and the camera moved to the block.
It runs in the workflow on every push.

Retrieval quality, measured by `node --experimental-sqlite scripts/rag-eval.mjs` over 8 sample
boards, 38 blocks and 15 questions whose answer block is known:

| Metric | Value |
| --- | --- |
| recall@5 | 1.000 |
| recall@3 | 1.000 |
| recall@1 | 0.867 |
| MRR | 0.922 |
| Index build | 99 ms |

The two questions that missed the top spot both returned the board title block first, which is
what a heading does to a short query. Search is exact cosine over every block: at this corpus
size it is faster and more accurate than an approximate index, and the interface takes an ANN
index when a corpus gets big enough to need one.

**Lesson from a board.** Open Settings, then *Generate lesson*. A small language model writes
the summary and the questions on this machine, and the panel shows what it wrote with a copy
button.

The model is [MiniCPM5-2B](https://huggingface.co/openbmb/MiniCPM5-2B-GGUF) in its `Q4_K_M`
GGUF build, 1.56 GB, Apache-2.0, run by [llama.cpp](https://github.com/ggml-org/llama.cpp). The
app downloads it once, behind a button that states the size, into its own data folder; after
that it works with the network off. A grammar constrains the reply to the lesson JSON, so the
model cannot answer with anything else.

| Model | Generation | Summary lines | Questions | Answers found on the board |
| --- | --- | --- | --- | --- |
| MiniCPM5-2B Q4_K_M | 20.9 s (20.1 tokens/s) | 11, all grounded | 5 | 5 of 5 |
| Built-in reader | instant | 6, all grounded | 5 | 5 of 5 |

Both columns are measured on the same eight boards in the workflow, on a `windows-latest` CPU
runner with no GPU. `scripts/lesson-llm-eval.mjs` scores the model reply with the same rules it
scores the reader with, and the model job fails if the reply is not JSON.

**Without the model.** `src/ai/lesson.mjs` is the reader: extraction, not generation. Every
summary line and every answer is a sentence that exists on the board, which is why it can be
checked. The panel uses it whenever the model is not installed, and says so in one line with
the download button next to it. `scripts/lesson-eval.mjs` asserts the grounding, and the
workflow fails if a line or an answer cannot be found on its board.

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
| Save an export | `save_file` opens the native save dialog, then writes the bytes the renderer hands it |
| Copy the board as an image | `copy_image` decodes the PNG and puts it on the clipboard |
| Print | `print_window` opens the WebView2 print dialog |
| Lesson model | `lesson_model_status`, `install_lesson_model` and `generate_lesson` in `src-tauri/src/lesson.rs`: download the runner and the model once, then run `llama-cli` with the same prompt and grammar the CI job uses |

## What CI checks

`.github/workflows/build.yml` runs on `windows-latest` for every push and every tag:

- builds the app with `tauri build`;
- launches the built exe with `--smoke-test`, which runs the shell's own jobs without a person
  in front of it: it checks the window exists, sends a stroke through the handwriting bridge,
  puts a PNG on the clipboard, and writes an export to a temp file. The job fails if any of
  them does not answer;
- starts the app again to record installer size, startup time and memory.

On `ubuntu-latest` the same workflow runs the local AI checks: retrieval quality, the search
panel and the lesson panel driven in a headless Chrome, and the lesson path with a model reply,
a missing model, a reply that is not JSON and a reply that does not hold up against the board.

A separate `lesson-model` job on `windows-latest` downloads llama.cpp and the 1.56 GB model,
writes a lesson for the sample boards, scores it and publishes the numbers in the job summary.
The smoke test covers the app's own model path with a stub runner and a placeholder model file,
so the download itself never has to run in that job.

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
| `src-tauri/src/lesson.rs` | The local lesson model: download, status, and the llama.cpp run |
| `src-tauri/tauri.conf.json` | Window, bundle targets, resources, icons |
| `src/ai/lesson.mjs` | The extractive reader that covers a board with no model |
| `src/ai/lesson-flow.mjs` | One path from a board to a lesson: model first, reader as the fallback |
| `scripts/lesson-grammar.gbnf` | The grammar that pins the model reply to the lesson JSON |
| `scripts/measure.ps1` | Size, startup and memory measurement used by the workflow |
| `.github/workflows/build.yml` | Build, smoke test, measurement, release |

## License

MIT. See [LICENSE](LICENSE).
