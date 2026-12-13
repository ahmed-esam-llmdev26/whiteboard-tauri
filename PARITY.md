# Parity notes

What this build matches from Microsoft Whiteboard, what it does differently on purpose, and what is still open.
Reference: the three 1920x1080 product shots saved as `wb-2.png`, `wb-12.png`, `wb-22.png`, plus a 2x crop of the
chrome (`ref-chrome.png`). Those are the only images of the real app available on this machine; the app itself cannot
be run here, and the support-page images are `.webp` that does not decode.

## Matched

| Area | What was measured | What the build does |
| --- | --- | --- |
| Top bar | 42-44 px tall, white, hairline under it | 42 px, white, 1 px hairline |
| Top bar order | grid, undo, redo, divider, title | same order, same spacing |
| Left rail | 40 px wide, icon buttons ~32 px | 40 px rail, 32 px buttons |
| Create panel | white card, 2-column grid, icon above label, coloured glyphs | same card, same grid, same glyph treatment (reference shows 6 items; this build has 9 because Documents, Equations and Ruler are extra) |
| Canvas | warm off-white board, dot/grid/line backgrounds | four backgrounds, same dot pitch |
| Type | 12-13 px UI, 600 weight titles | 12/13 px ramp, 600 titles |
| Depth | Fluent single shadow, 8 px radius | `--wb-shadow`, 8 px radius |
| Notes | yellow note, dark text, 220 px wide | same |
| Selection | blue outline with 4 corner handles and a rotate knob above | same, handles are 9 px hit targets, knob 11 px |

## Behaviour matched (not just layout)

- Hover and pressed states on every control, one shared 120 ms transition.
- One tooltip layer for the whole app, 450 ms delay, takes over `title`, restores it on leave.
- Focus rings only for keyboard focus (`:focus-visible`), reduced-motion honoured.
- Cursor per tool: pen dot, eraser disc, crosshair for shapes, grab while space-panning.
- Empty board shows a title and a hint instead of a blank canvas.
- Progressive reveal: stage an object, present, reveal next.
- Ruler constrains ink: points are projected onto the ruler line (measured 0.00 px deviation while the pointer
  wandered 34 px).
- Snapping: dragging an object near another aligns exactly to its edge (measured note.x -> 60.0 against rect.x 60.0).

## Deliberately different

- **Ink toolbar position.** It sits at the top centre. None of the three reference shots shows the toolbar (no pen is
  selected in any of them), so there is no measurement to follow. It was moved to the bottom centre at one point on my
  recollection of the product; that was not evidence, so it was moved back.
- **Colour picker.** One chip that opens a 16-swatch popover rather than a full palette panel. Same colours, less chrome.
- **Shape insertion.** Picking a shape arms it, then you drag it out at size, which matches Microsoft. A plain click
  with a shape armed still places a default-size one. Shift constrains closed shapes to a square.
- **Create panel contents.** Nine items instead of six: Documents (PDF insert), Equations (LaTeX) and Ruler are extra
  entry points that this build supports and the reference shot does not show.
- **No collaboration.** Single user, nothing leaves the device. No avatars, cursors or comments.
- **Recording.** Session recording to a local blob with playback and download, rather than Microsoft's cloud stream.

## Still open

1. Handwriting-to-text needs the Windows Ink bridge; only the Windows machine can confirm that path. The browser
   fallback says so and leaves the ink untouched.
3. Note templates beyond a 4x4 grid.

## Performance

Headless, 2200 objects, requestAnimationFrame sampler:

| | before | after |
| --- | --- | --- |
| draw, p50 | 50 ms | 16.7 ms |
| draw, frames over 32 ms | 55 | 0 |
| pan, p50 | 16.7 ms | 16.7 ms |
| pan, frames over 32 ms | 42 | 1 |
| pan, worst frame | 116.7 ms | 33.3 ms |

The cause was a full document repaint on every pointer event. The board now paints into a scene cache keyed on the
snapshot, zoom, size, presentation state and loaded assets; panning blits that cache and repaints 140 ms after the
movement settles.
