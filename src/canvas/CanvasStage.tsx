import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardStore } from '../model/store';
import { InkStroke, NOTE_COLORS, Obj, Point, ShapeName, ShapeObj, TextObj, Tool } from '../model/types';
import { Camera, MAX_ZOOM, MIN_ZOOM, boardToScreen, screenToBoard, zoomAt } from './camera';
import { drawBoard, drawOverlayObject, drawSelection, findQueryKey, measureTextHeight, setFindQuery as setRenderFindQuery, setOnImageLoad } from './renderer';
import { makeStroke, toolToInk } from './ink';
import { distanceToSegment, hitsObject, objectBounds, objectCentre, objectRotation, pointInPolygon, rotatePoint, traceShape } from './geometry';
import { recognizeStroke } from './recognize';
import { onBus } from '../model/bus';
import { exportBoardPng } from '../export/png';
import { audioNotes } from '../storage';
import { isVoiceRecording, startVoiceNote, stopVoiceNote } from '../record/voice';
import { voiceBadgeCentre, VOICE_BADGE } from './renderer';
import { setOnEquationLoad } from './equation';
import { registerCanvas } from './registry';
import { recognizeInk, takeInkTextNotice } from '../desktop/ink';
import { newId } from '../model/store';

type Props = {
    store: BoardStore;
    tool: Tool;
    color: string;
    size: number;
    rulerOn: boolean;
    presenting: boolean;
    pendingShape: ShapeName | null;
    onShapePlaced: () => void;
    onEditEquation: (id: string) => void;
    onPenSeen: () => void;
};

type Drag =
    | { mode: 'pan'; startX: number; startY: number; camera: Camera }
    | { mode: 'ink'; stroke: InkStroke; pointerId: number; snapped: boolean }
    | { mode: 'erase'; pointerId: number; erased: Set<string> }
    | { mode: 'laser'; points: { x: number; y: number; t: number }[] }
    | { mode: 'move'; pointerId: number; ids: string[]; start: Point; snapshot: Obj[] }
    | { mode: 'marquee'; start: Point; current: Point }
    | { mode: 'lasso'; points: Point[] }
    | { mode: 'ruler-move'; grab: Point; origin: { ax: number; ay: number; bx: number; by: number } }
    | { mode: 'ruler-end'; end: 'a' | 'b' }
    | { mode: 'rotate'; id: string; startAngle: number; baseRotation: number; centre: Point; snapshot: Obj }
    | { mode: 'resize'; id: string; handle: string; start: Point; snapshot: Obj }
    | { mode: 'shape-draw'; name: ShapeName; start: Point; current: Point; square: boolean }
    | null;

type Editor = { id: string; value: string; left: number; top: number; width: number; height: number; fontSize: number; field?: 'question' | 'answer' };

const SNAP_PX = 6;

export function CanvasStage({ store, tool, color, size, rulerOn, presenting, pendingShape, onShapePlaced, onEditEquation, onPenSeen }: Props) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const cacheRef = useRef<HTMLCanvasElement | null>(null);
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
    const dragRef = useRef<Drag>(null);
    const selectedRef = useRef<string[]>([]);
    const dirtyRef = useRef(true);
    const spaceRef = useRef(false);
    const lastPenRef = useRef(0);
    const centredRef = useRef(false);
    const guidesRef = useRef<{ v: number | null; h: number | null }>({ v: null, h: null });
    const rulerRef = useRef<{ ax: number; ay: number; bx: number; by: number } | null>(null);
    const clipboardRef = useRef<Obj[]>([]);
    const [zoomLabel, setZoomLabel] = useState(100);
    const [selection, setSelection] = useState<{ ids: string[]; left: number; top: number }>({ ids: [], left: 0, top: 0 });
    const [menu, setMenu] = useState<{ x: number; y: number; ids: string[]; locked: boolean } | null>(null);
    const [editor, setEditor] = useState<Editor | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const sceneRef = useRef<string | null>(null);
    const sceneCamRef = useRef<{ x: number; y: number } | null>(null);
    const settleRef = useRef<number | null>(null);
    const assetsRef = useRef(0);
    const [converting, setConverting] = useState(false);
    const [voiceTarget, setVoiceTarget] = useState<string | null>(null);
    const [playingVoice, setPlayingVoice] = useState<string | null>(null);
    const [findOpen, setFindOpen] = useState(false);
    const [findQuery, setFindQuery] = useState('');
    const [findIndex, setFindIndex] = useState(0);
    const editorRef = useRef<Editor | null>(null);
    editorRef.current = editor;

    const invalidate = useCallback(() => { dirtyRef.current = true; }, []);

    const syncSelection = useCallback((ids: string[]) => {
        selectedRef.current = ids;
        const objects = ids.map((id) => store.doc.objects.find((item) => item.id === id)).filter(Boolean) as Obj[];
        if (!objects.length) { setSelection({ ids: [], left: 0, top: 0 }); return; }
        let box = objectBounds(objects[0]);
        for (const object of objects.slice(1)) {
            const next = objectBounds(object);
            box = {
                x: Math.min(box.x, next.x), y: Math.min(box.y, next.y),
                w: Math.max(box.x + box.w, next.x + next.w) - Math.min(box.x, next.x),
                h: Math.max(box.y + box.h, next.y + next.h) - Math.min(box.y, next.y),
            };
        }
        const screen = boardToScreen(cameraRef.current, box.x + box.w / 2, box.y);
        setSelection({ ids, left: screen.x, top: screen.y });
    }, [store]);

    /** Corner and rotate handles for one object, already turned by the object's own rotation. */
    const selectionHandles = (object: Obj) => {
        const box = objectBounds(object);
        const rotation = objectRotation(object);
        const centre = objectCentre(object);
        const corners: [string, number, number][] = [['nw', box.x, box.y], ['ne', box.x + box.w, box.y], ['sw', box.x, box.y + box.h], ['se', box.x + box.w, box.y + box.h]]
            .map(([name, x, y]) => {
                const point = rotatePoint(x as number, y as number, centre.x, centre.y, rotation);
                return [name, point.x, point.y] as [string, number, number];
            });
        const above = rotatePoint(centre.x, box.y - 30 / cameraRef.current.zoom, centre.x, centre.y, rotation);
        return { corners, above, centre, rotation, box };
    };

    /** Replaces the selected ink (or the newest stroke) with the shape it looks like. */
    const inkToShape = useCallback(() => {
        const selected = selectedRef.current;
        const chosen = store.doc.objects.filter((object): object is InkStroke => object.kind === 'ink' && selected.includes(object.id));
        const candidates = chosen.length
            ? chosen
            : (() => {
                const all = store.doc.objects.filter((object): object is InkStroke => object.kind === 'ink');
                return all.length ? [all[all.length - 1]] : [];
            })();
        if (!candidates.length) return;
        const replacements = new Map<string, ShapeObj>();
        for (const stroke of candidates) {
            const shape = recognizeStroke(stroke.points);
            if (!shape) continue;
            const box = objectBounds(stroke);
            replacements.set(stroke.id, {
                id: stroke.id, kind: 'shape', shape,
                x: box.x, y: box.y, w: box.w, h: box.h,
                stroke: stroke.color, fill: null,
                lineWidth: Math.max(1.5, stroke.size),
                createdAt: Date.now(),
            });
        }
        if (!replacements.size) return;
        store.transaction('Ink to shape', () => {
            store.doc.objects = store.doc.objects.map((object) => replacements.get(object.id) ?? object);
        });
        syncSelection([...replacements.keys()]);
        invalidate();
    }, [store, syncSelection, invalidate]);

    useEffect(() => onBus('ink-to-shape', inkToShape), [inkToShape]);


    /** Pins objects to the canvas, or lets them go again. One undo step either way. */
    const setLocked = useCallback((ids: string[], locked: boolean) => {
        if (!ids.length) return;
        const set = new Set(ids);
        store.transaction(locked ? 'Lock' : 'Unlock', () => {
            store.doc.objects = store.doc.objects.map((object) => set.has(object.id) ? { ...object, locked } : object);
        });
        invalidate();
    }, [store, invalidate]);

    /** Stages objects for progressive reveal, or takes them back out of the sequence. */
    const setHidden = useCallback((ids: string[], hidden: boolean) => {
        if (!ids.length) return;
        const set = new Set(ids);
        store.transaction(hidden ? 'Hide' : 'Show', () => {
            store.doc.objects = store.doc.objects.map((object) => set.has(object.id) ? { ...object, hidden } : object);
        });
        invalidate();
    }, [store, invalidate]);

    const unlockAll = useCallback(() => {
        if (!store.doc.objects.some((object) => object.locked)) return;
        store.transaction('Unlock all', () => {
            store.doc.objects = store.doc.objects.map((object) => object.locked ? { ...object, locked: false } : object);
        });
        invalidate();
    }, [store, invalidate]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 7000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    /** Replaces the selected ink with a text object, read by Windows Ink. */
    const convertSelectionToText = useCallback(async () => {
        const ids = selection.ids;
        const strokes = store.doc.objects.filter((object): object is InkStroke => ids.includes(object.id) && object.kind === 'ink');
        if (!strokes.length) return;
        setConverting(true);
        const result = await recognizeInk(strokes);
        setConverting(false);
        if (result.status !== 'text') {
            setNotice(result.status === 'empty'
                ? 'Nothing was recognised, so the ink is unchanged. Try writing larger, one word at a time.'
                : takeInkTextNotice()
                    ? 'Handwriting recognition is not available on this device, so the ink stays as ink.'
                    : 'Could not read that handwriting, so the ink is unchanged.');
            return;
        }
        let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
        for (const stroke of strokes) {
            for (const point of stroke.points) {
                if (point.x < left) left = point.x;
                if (point.y < top) top = point.y;
                if (point.x > right) right = point.x;
                if (point.y > bottom) bottom = point.y;
            }
        }
        const pen = strokes.find((stroke) => stroke.tool === 'pen');
        const text: Obj = {
            id: newId(), kind: 'text',
            x: left, y: top, w: Math.max(180, right - left + 40),
            text: result.text, color: pen?.color ?? '#1f1f1f', fontSize: 24, createdAt: Date.now(),
        };
        const set = new Set(ids);
        store.transaction('Handwriting to text', () => {
            store.doc.objects = [...store.doc.objects.filter((object) => !set.has(object.id)), text];
        });
        syncSelection([text.id]);
        invalidate();
    }, [selection.ids, store, syncSelection, invalidate]);

    /** Screen-space ruler: a bar with ticks and two round grab handles. */
    const drawRuler = (ctx: CanvasRenderingContext2D) => {
        const ruler = rulerRef.current;
        if (!ruler || !rulerOn) return;
        const camera = cameraRef.current;
        const a = boardToScreen(camera, ruler.ax, ruler.ay);
        const b = boardToScreen(camera, ruler.bx, ruler.by);
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 8) return;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const thickness = 46;
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.roundRect(0, -thickness / 2, length, thickness, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,108,189,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const step = 24 * camera.zoom;
        if (step > 5) {
            ctx.strokeStyle = 'rgba(15,108,189,0.5)';
            ctx.lineWidth = 1;
            for (let distance = step; distance < length; distance += step) {
                const major = Math.round(distance / step) % 5 === 0;
                ctx.beginPath();
                ctx.moveTo(distance, -thickness / 2);
                ctx.lineTo(distance, -thickness / 2 + (major ? 16 : 9));
                ctx.stroke();
            }
        }
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f6cbd';
        ctx.lineWidth = 1.5;
        for (const point of [a, b]) {
            ctx.beginPath();
            ctx.arc(point.x, point.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    };

    const rulerHit = (point: Point): 'a' | 'b' | 'body' | null => {
        const ruler = rulerRef.current;
        if (!ruler || !rulerOn) return null;
        const reach = 14 / cameraRef.current.zoom;
        if (Math.hypot(point.x - ruler.ax, point.y - ruler.ay) <= reach) return 'a';
        if (Math.hypot(point.x - ruler.bx, point.y - ruler.by) <= reach) return 'b';
        return distanceToSegment(point.x, point.y, ruler.ax, ruler.ay, ruler.bx, ruler.by) <= 24 / cameraRef.current.zoom ? 'body' : null;
    };

    /** Straight projection onto the ruler, clamped to its ends. */
    const projectOnRuler = (point: Point): Point => {
        const ruler = rulerRef.current;
        if (!ruler) return point;
        const dx = ruler.bx - ruler.ax;
        const dy = ruler.by - ruler.ay;
        const lengthSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((point.x - ruler.ax) * dx + (point.y - ruler.ay) * dy) / lengthSq));
        return { x: ruler.ax + dx * t, y: ruler.ay + dy * t, p: point.p };
    };

    /** A stroke only rides the ruler when it starts on it. */
    const startOnRuler = (point: Point): boolean => {
        const ruler = rulerRef.current;
        if (!ruler || !rulerOn) return false;
        return distanceToSegment(point.x, point.y, ruler.ax, ruler.ay, ruler.bx, ruler.by) <= 30 / cameraRef.current.zoom;
    };

    const paint = useCallback(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        if (!cacheRef.current) cacheRef.current = document.createElement('canvas');
        const cache = cacheRef.current;
        const dpr = window.devicePixelRatio || 1;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';
            cache.width = canvas.width;
            cache.height = canvas.height;
            dirtyRef.current = true;
        }
        if (!centredRef.current && width > 0 && height > 0) {
            centredRef.current = true;
            cameraRef.current = { ...cameraRef.current, x: width / 2, y: height / 2 };
        }
        const ctx = canvas.getContext('2d');
        const cacheCtx = cache.getContext('2d');
        if (!ctx || !cacheCtx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // The document is expensive to draw, so it lives on the cache canvas and is only
        // repainted when the document, the camera or the viewport really changed. A stroke in
        // progress is drawn on top of the cached scene, which keeps drawing at frame rate.
        const camera = cameraRef.current;
        // The board id belongs in the key: a different board starts at the same snapshot number.
        const sceneKey = [store.doc.id, store.getSnapshot(), camera.zoom, width, height, presenting, assetsRef.current, findQueryKey()].join('|');
        const rebuilt = sceneKey !== sceneRef.current || sceneCamRef.current === null;
        if (rebuilt) {
            sceneRef.current = sceneKey;
            sceneCamRef.current = { x: camera.x, y: camera.y };
            drawBoard(cacheCtx, store.doc, camera, width, height, { hideHidden: presenting });
        }
        // Panning only shifts the picture, so the cached scene is blitted at an offset and
        // repainted cleanly once the movement settles. Zoom and document edits repaint at once.
        const shiftX = camera.x - (sceneCamRef.current?.x ?? camera.x);
        const shiftY = camera.y - (sceneCamRef.current?.y ?? camera.y);
        ctx.clearRect(0, 0, width, height);
        if (!rebuilt && (shiftX !== 0 || shiftY !== 0)) {
            ctx.save();
            ctx.fillStyle = store.doc.background.kind === 'none' ? 'rgba(0,0,0,0)' : '#faf9f8';
            ctx.fillRect(0, 0, width, height);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(cache, Math.round(shiftX * dpr), Math.round(shiftY * dpr));
            ctx.restore();
            if (settleRef.current) window.clearTimeout(settleRef.current);
            settleRef.current = window.setTimeout(() => {
                settleRef.current = null;
                sceneRef.current = '';
                dirtyRef.current = true;
            }, 140);
        } else {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(cache, 0, 0);
            ctx.restore();
        }

        const drag = dragRef.current;
        if (drag && drag.mode === 'ink') drawOverlayObject(ctx, drag.stroke, cameraRef.current);
        if (drag && drag.mode === 'laser') {
            const now = performance.now();
            const fresh = drag.points.filter((point) => now - point.t < 700);
            drag.points = fresh;
            if (fresh.length > 1) {
                ctx.save();
                ctx.strokeStyle = 'rgba(232,17,35,0.55)';
                ctx.lineWidth = 6;
                ctx.lineCap = 'round';
                ctx.beginPath();
                fresh.forEach((point, index) => {
                    if (index === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
                });
                ctx.stroke();
                ctx.restore();
            }
        }
        const ids = selectedRef.current;
        if (ids.length) {
            let box: { x: number; y: number; w: number; h: number } | null = null;
            for (const id of ids) {
                const object = store.doc.objects.find((item) => item.id === id);
                if (!object) continue;
                const next = objectBounds(object);
                box = box
                    ? {
                        x: Math.min(box.x, next.x), y: Math.min(box.y, next.y),
                        w: Math.max(box.x + box.w, next.x + next.w) - Math.min(box.x, next.x),
                        h: Math.max(box.y + box.h, next.y + next.h) - Math.min(box.y, next.y),
                    }
                    : next;
            }
            const singleSelected = ids.length === 1 ? store.doc.objects.find((item) => item.id === ids[0]) : null;
            if (box) {
                drawSelection(ctx, box, cameraRef.current, singleSelected ? objectRotation(singleSelected) : 0);
                const locked = ids.some((id) => store.doc.objects.find((item) => item.id === id)?.locked);
                if (locked) {
                    const corner = boardToScreen(cameraRef.current, box.x + box.w, box.y);
                    ctx.save();
                    ctx.fillStyle = '#1b1b1b';
                    ctx.beginPath();
                    ctx.roundRect(corner.x + 6, corner.y - 8, 16, 14, 3);
                    ctx.fill();
                    ctx.strokeStyle = '#1b1b1b';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(corner.x + 14, corner.y - 8, 5, Math.PI, 0);
                    ctx.stroke();
                    ctx.restore();
                }
            }
            const only = ids.length === 1 ? store.doc.objects.find((item) => item.id === ids[0]) : null;
            if (only && only.kind !== 'ink' && !only.locked) {
                const handles = selectionHandles(only);
                ctx.save();
                ctx.fillStyle = '#ffffff';
                ctx.strokeStyle = '#0f6cbd';
                ctx.lineWidth = 1.5;
                for (const [, bx, by] of handles.corners) {
                    const screen = boardToScreen(cameraRef.current, bx, by);
                    ctx.beginPath();
                    ctx.rect(screen.x - 4, screen.y - 4, 8, 8);
                    ctx.fill();
                    ctx.stroke();
                }
                const knob = boardToScreen(cameraRef.current, handles.above.x, handles.above.y);
                const topPoint = rotatePoint(handles.centre.x, handles.box.y, handles.centre.x, handles.centre.y, handles.rotation);
                const top = boardToScreen(cameraRef.current, topPoint.x, topPoint.y);
                ctx.beginPath();
                ctx.moveTo(top.x, top.y);
                ctx.lineTo(knob.x, knob.y);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(knob.x, knob.y, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }
        }
        const marquee = dragRef.current;
        if (marquee && marquee.mode === 'marquee') {
            const box = {
                x: Math.min(marquee.start.x, marquee.current.x), y: Math.min(marquee.start.y, marquee.current.y),
                w: Math.abs(marquee.current.x - marquee.start.x), h: Math.abs(marquee.current.y - marquee.start.y),
            };
            drawSelection(ctx, box, cameraRef.current);
        }
        const guides = guidesRef.current;
        if (guides.v !== null || guides.h !== null) {
            ctx.save();
            ctx.strokeStyle = '#0f6cbd';
            ctx.lineWidth = 1;
            if (guides.v !== null) {
                const x = boardToScreen(cameraRef.current, guides.v, 0).x;
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
            }
            if (guides.h !== null) {
                const y = boardToScreen(cameraRef.current, 0, guides.h).y;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
            }
            ctx.restore();
        }
        const drafting = dragRef.current;
        if (drafting && drafting.mode === 'shape-draw') {
            let dx = drafting.current.x - drafting.start.x;
            let dy = drafting.current.y - drafting.start.y;
            const isLine = drafting.name === 'line' || drafting.name === 'arrow' || drafting.name === 'doubleArrow';
            if (drafting.square && !isLine) {
                const side = Math.max(Math.abs(dx), Math.abs(dy));
                dx = Math.sign(dx || 1) * side;
                dy = Math.sign(dy || 1) * side;
            }
            const draft: ShapeObj = {
                id: 'draft', kind: 'shape', shape: drafting.name,
                x: Math.min(drafting.start.x, drafting.start.x + dx),
                y: Math.min(drafting.start.y, drafting.start.y + dy),
                w: Math.abs(dx), h: Math.abs(dy),
                stroke: color, fill: null, lineWidth: 2, createdAt: 0,
            };
            ctx.save();
            ctx.translate(cameraRef.current.x, cameraRef.current.y);
            ctx.scale(cameraRef.current.zoom, cameraRef.current.zoom);
            const path = new Path2D();
            traceShape(path, draft);
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.stroke(path);
            ctx.restore();
            drawSelection(ctx, { x: draft.x, y: draft.y, w: draft.w, h: draft.h }, cameraRef.current);
        }
        const loop = dragRef.current;
        if (loop && loop.mode === 'lasso' && loop.points.length > 1) {
            ctx.save();
            ctx.beginPath();
            const first = boardToScreen(cameraRef.current, loop.points[0].x, loop.points[0].y);
            ctx.moveTo(first.x, first.y);
            for (const sample of loop.points.slice(1)) {
                const screen = boardToScreen(cameraRef.current, sample.x, sample.y);
                ctx.lineTo(screen.x, screen.y);
            }
            ctx.closePath();
            ctx.fillStyle = 'rgba(15,108,189,0.08)';
            ctx.fill();
            ctx.strokeStyle = '#0f6cbd';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.restore();
        }
        drawRuler(ctx);
    }, [store, rulerOn, presenting]);

    useEffect(() => {
        let frame = 0;
        const loop = () => {
            const drag = dragRef.current;
            const animating = drag && drag.mode === 'laser' && drag.points.length > 0;
            if (dirtyRef.current || animating) {
                dirtyRef.current = false;
                paint();
            }
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [paint]);

    useEffect(() => {
        registerCanvas(canvasRef.current);
        return () => registerCanvas(null);
    }, []);

    useEffect(() => {
        const unsubscribe = store.subscribe(() => invalidate());
        setOnImageLoad(() => { assetsRef.current += 1; invalidate(); });
        setOnEquationLoad(() => { assetsRef.current += 1; invalidate(); });
        invalidate();
        return unsubscribe;
    }, [store, invalidate]);

    // First time the ruler is switched on, lay it across the middle of the view.
    useEffect(() => {
        if (!rulerOn) { invalidate(); return; }
        if (!rulerRef.current) {
            const container = containerRef.current;
            const width = container?.clientWidth ?? 1000;
            const height = container?.clientHeight ?? 700;
            const camera = cameraRef.current;
            const centreX = (width / 2 - camera.x) / camera.zoom;
            const centreY = (height / 2 - camera.y) / camera.zoom;
            rulerRef.current = { ax: centreX - 300, ay: centreY - 150, bx: centreX + 300, by: centreY - 150 };
        }
        invalidate();
    }, [rulerOn, invalidate]);

    const pointFromEvent = (event: PointerEvent | React.PointerEvent): Point => {
        const rect = containerRef.current?.getBoundingClientRect();
        const sx = event.clientX - (rect?.left ?? 0);
        const sy = event.clientY - (rect?.top ?? 0);
        const board = screenToBoard(cameraRef.current, sx, sy);
        const pressure = event.pointerType === 'pen' ? Math.max(0.02, event.pressure || 0.5) : 0.5;
        return { x: board.x, y: board.y, p: pressure };
    };

    const eraseAt = (drag: { mode: 'erase'; erased: Set<string> }, point: Point) => {
        const reach = 8 / cameraRef.current.zoom;
        for (const object of store.doc.objects) {
            if (drag.erased.has(object.id) || object.locked) continue;
            if (hitsObject(object, point.x, point.y, reach)) drag.erased.add(object.id);
        }
        invalidate();
    };

    /** Nudges a move so the dragged content lines up with other objects, and returns the guides to draw. */
    const snapMove = (ids: string[], dx: number, dy: number, snapshot: Obj[]) => {
        const threshold = SNAP_PX / cameraRef.current.zoom;
        const moving = snapshot.map((object) => objectBounds(object));
        const movingLeft = Math.min(...moving.map((box) => box.x)) + dx;
        const movingRight = Math.max(...moving.map((box) => box.x + box.w)) + dx;
        const movingTop = Math.min(...moving.map((box) => box.y)) + dy;
        const movingBottom = Math.max(...moving.map((box) => box.y + box.h)) + dy;
        const verticals = [movingLeft, (movingLeft + movingRight) / 2, movingRight];
        const horizontals = [movingTop, (movingTop + movingBottom) / 2, movingBottom];
        let bestX: { delta: number; guide: number } | null = null;
        let bestY: { delta: number; guide: number } | null = null;
        for (const object of store.doc.objects) {
            if (ids.includes(object.id)) continue;
            const box = objectBounds(object);
            const edgesX = [box.x, box.x + box.w / 2, box.x + box.w];
            const edgesY = [box.y, box.y + box.h / 2, box.y + box.h];
            for (const edge of edgesX) for (const value of verticals) {
                const delta = edge - value;
                if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) bestX = { delta, guide: edge };
            }
            for (const edge of edgesY) for (const value of horizontals) {
                const delta = edge - value;
                if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) bestY = { delta, guide: edge };
            }
        }
        guidesRef.current = { v: bestX?.guide ?? null, h: bestY?.guide ?? null };
        return { dx: dx + (bestX?.delta ?? 0), dy: dy + (bestY?.delta ?? 0) };
    };

    const openEditor = (object: Obj, field?: 'question' | 'answer') => {
        const bounds = objectBounds(object);
        const topLeft = boardToScreen(cameraRef.current, bounds.x, bounds.y);
        const zoom = cameraRef.current.zoom;
        const text = object.kind === 'quiz'
            ? (field === 'answer' ? object.answer : object.question)
            : object.kind === 'note' || object.kind === 'text' ? object.text : '';
        const fontSize = object.kind === 'text' ? object.fontSize : 14;
        setEditor({
            id: object.id,
            field,
            value: text,
            left: topLeft.x,
            top: topLeft.y,
            width: bounds.w * zoom,
            height: bounds.h * zoom,
            fontSize: fontSize * zoom,
        });
    };

    /** Objects whose text contains the find query, in document order. */
    const findHits = (() => {
        const needle = findQuery.trim().toLowerCase();
        if (!needle) return [] as string[];
        return store.doc.objects.filter((object) => {
            if (object.kind === 'note' || object.kind === 'text') return object.text.toLowerCase().includes(needle);
            if (object.kind === 'equation') return object.latex.toLowerCase().includes(needle);
            return false;
        }).map((object) => object.id);
    })();

    useEffect(() => {
        setRenderFindQuery(findOpen ? findQuery : '');
        sceneRef.current = null;
        invalidate();
    }, [findOpen, findQuery, invalidate]);

    const jumpToHit = (ids: string[], index: number) => {
        if (!ids.length) return;
        const id = ids[((index % ids.length) + ids.length) % ids.length];
        const object = store.doc.objects.find((item) => item.id === id);
        if (!object) return;
        const box = objectBounds(object);
        const container = containerRef.current;
        const width = container?.clientWidth ?? 1000;
        const height = container?.clientHeight ?? 700;
        const zoom = cameraRef.current.zoom;
        cameraRef.current = { x: width / 2 - (box.x + box.w / 2) * zoom, y: height / 2 - (box.y + box.h / 2) * zoom, zoom };
        syncSelection([id]);
        invalidate();
    };

    // Search results ask the canvas to bring one object into view.
    useEffect(() => onBus('focus-object', (id) => {
        if (typeof id === 'string') jumpToHit([id], 0);
    }), [jumpToHit]);

    /** Text objects carry their measured height so the selection box follows the wrapped lines. */
    const patchText = (object: TextObj, patch: Partial<TextObj>) => {
        const next: TextObj = { ...object, ...patch };
        store.updateObject(object.id, { ...patch, h: measureTextHeight(next) });
    };

    const commitEditor = () => {
        const current = editorRef.current;
        setEditor(null);
        if (!current) return;
        const object = store.doc.objects.find((item) => item.id === current.id);
        if (!object) return;
        if (object.kind === 'quiz') {
            const field = current.field === 'answer' ? 'answer' : 'question';
            if (object[field] !== current.value) store.updateObject(object.id, { [field]: current.value });
        } else if (object.kind === 'text' && object.text !== current.value) {
            patchText(object, { text: current.value });
        } else if (object.kind === 'note' && object.text !== current.value) {
            store.updateObject(current.id, { text: current.value });
        }
    };

    const onPointerDown = (event: React.PointerEvent) => {
        setMenu(null);
        if (event.button === 2) return;
        if (editor) commitEditor();
        const target = event.currentTarget as HTMLElement;
        target.setPointerCapture(event.pointerId);
        if (event.pointerType === 'pen') { lastPenRef.current = performance.now(); onPenSeen(); }
        if (event.pointerType === 'touch' && performance.now() - lastPenRef.current < 1500) return;

        if (event.button === 1 || spaceRef.current) {
            dragRef.current = { mode: 'pan', startX: event.clientX, startY: event.clientY, camera: { ...cameraRef.current } };
            return;
        }
        const point = pointFromEvent(event);
        if (pendingShape) {
            dragRef.current = { mode: 'shape-draw', name: pendingShape, start: point, current: point, square: event.shiftKey };
            invalidate();
            return;
        }
        if (tool === 'select' && rulerOn) {
            const handle = rulerHit(point);
            if (handle === 'a' || handle === 'b') {
                dragRef.current = { mode: 'ruler-end', end: handle };
                invalidate();
                return;
            }
            if (handle === 'body' && rulerRef.current) {
                dragRef.current = { mode: 'ruler-move', grab: point, origin: { ...rulerRef.current } };
                return;
            }
        }
        if (tool === 'lasso') {
            dragRef.current = { mode: 'lasso', points: [point] };
            invalidate();
            return;
        }
        const ink = toolToInk(tool);
        if (ink) {
            const snapped = startOnRuler(point);
            const start = snapped ? projectOnRuler(point) : point;
            const stroke = makeStroke(crypto.randomUUID(), ink, color, size, event.pointerType === 'pen', start);
            dragRef.current = { mode: 'ink', stroke, pointerId: event.pointerId, snapped };
            invalidate();
            return;
        }
        if (tool === 'eraser') {
            const drag = { mode: 'erase' as const, pointerId: event.pointerId, erased: new Set<string>() };
            dragRef.current = drag;
            eraseAt(drag, point);
            return;
        }
        if (tool === 'laser') {
            dragRef.current = { mode: 'laser', points: [{ x: event.clientX, y: event.clientY, t: performance.now() }] };
            return;
        }
        const single = selectedRef.current.length === 1 ? store.doc.objects.find((item) => item.id === selectedRef.current[0]) : null;
        if (single && single.kind !== 'ink' && !single.locked) {
            const handles = selectionHandles(single);
            const reach = 9 / cameraRef.current.zoom;
            const knobReach = 11 / cameraRef.current.zoom;
            if (Math.hypot(point.x - handles.above.x, point.y - handles.above.y) <= knobReach) {
                const startAngle = Math.atan2(point.y - handles.centre.y, point.x - handles.centre.x);
                dragRef.current = { mode: 'rotate', id: single.id, startAngle, baseRotation: handles.rotation, centre: { ...handles.centre, p: 0.5 }, snapshot: single };
                return;
            }
            const corner = handles.corners.find(([, cx, cy]) => Math.abs(point.x - cx) <= reach && Math.abs(point.y - cy) <= reach);
            if (corner) {
                dragRef.current = { mode: 'resize', id: single.id, handle: corner[0], start: point, snapshot: single };
                return;
            }
        }
        const top = [...store.doc.objects].reverse().find((object) => hitsObject(object, point.x, point.y, 6 / cameraRef.current.zoom));
        if (top && top.audioId) {
            const badge = voiceBadgeCentre(top);
            if (Math.hypot(point.x - badge.x, point.y - badge.y) <= VOICE_BADGE) {
                void playVoiceNote(top);
                return;
            }
        }
        if (top && top.kind === 'quiz' && !top.locked) {
            const footerTop = top.y + top.h - 34;
            if (point.y >= footerTop) {
                store.updateObject(top.id, { revealed: !top.revealed });
                syncSelection([top.id]);
                invalidate();
                return;
            }
        }
        const hit = top;
        const additive = event.ctrlKey || event.metaKey || event.shiftKey;
        if (hit) {
            const already = selectedRef.current.includes(hit.id);
            const ids = additive
                ? (already ? selectedRef.current.filter((id) => id !== hit.id) : [...selectedRef.current, hit.id])
                : (already ? selectedRef.current : [hit.id]);
            syncSelection(ids);
            const anyLocked = ids.some((id) => store.doc.objects.find((item) => item.id === id)?.locked);
            if (!anyLocked) {
                dragRef.current = { mode: 'move', pointerId: event.pointerId, ids, start: point, snapshot: store.doc.objects.filter((object) => ids.includes(object.id)) };
            } else {
                dragRef.current = null;
            }
        } else {
            if (!additive) syncSelection([]);
            dragRef.current = { mode: 'marquee', start: point, current: point };
        }
        invalidate();
    };

    const onPointerMove = (event: React.PointerEvent) => {
        const drag = dragRef.current;
        if (!drag) return;
        if (drag.mode === 'pan') {
            cameraRef.current = { ...cameraRef.current, x: drag.camera.x + (event.clientX - drag.startX), y: drag.camera.y + (event.clientY - drag.startY) };
            invalidate();
            return;
        }
        if (drag.mode === 'laser') {
            drag.points.push({ x: event.clientX, y: event.clientY, t: performance.now() });
            return;
        }
        if (drag.mode === 'shape-draw') {
            drag.current = pointFromEvent(event);
            drag.square = event.shiftKey;
            invalidate();
            return;
        }
        if (drag.mode === 'ruler-move' || drag.mode === 'ruler-end' || drag.mode === 'lasso') {
            const current = pointFromEvent(event);
            const ruler = rulerRef.current;
            if (drag.mode === 'ruler-move' && ruler) {
                const dx = current.x - drag.grab.x;
                const dy = current.y - drag.grab.y;
                rulerRef.current = { ax: drag.origin.ax + dx, ay: drag.origin.ay + dy, bx: drag.origin.bx + dx, by: drag.origin.by + dy };
            } else if (drag.mode === 'ruler-end' && ruler) {
                rulerRef.current = drag.end === 'a'
                    ? { ...ruler, ax: current.x, ay: current.y }
                    : { ...ruler, bx: current.x, by: current.y };
            } else if (drag.mode === 'lasso') {
                const last = drag.points[drag.points.length - 1];
                if (Math.hypot(current.x - last.x, current.y - last.y) > 1.5 / cameraRef.current.zoom) drag.points.push(current);
            }
            invalidate();
            return;
        }
        const samples = typeof event.nativeEvent.getCoalescedEvents === 'function' ? event.nativeEvent.getCoalescedEvents() : [];
        const events = samples.length ? samples : [event.nativeEvent];
        if (drag.mode === 'ink') {
            for (const sample of events) {
                const raw = pointFromEvent(sample as PointerEvent);
                const point = drag.snapped ? projectOnRuler(raw) : raw;
                const last = drag.stroke.points[drag.stroke.points.length - 1];
                if (Math.hypot(point.x - last.x, point.y - last.y) < 0.6 / cameraRef.current.zoom) continue;
                drag.stroke.points.push(point);
            }
            invalidate();
            return;
        }
        const point = pointFromEvent(event);
        if (drag.mode === 'marquee') { drag.current = point; invalidate(); return; }
        if (drag.mode === 'rotate') {
            const angle = Math.atan2(point.y - drag.centre.y, point.x - drag.centre.x);
            let rotation = drag.baseRotation + (angle - drag.startAngle);
            if (event.shiftKey) rotation = Math.round(rotation / (Math.PI / 12)) * (Math.PI / 12);
            store.doc.objects = store.doc.objects.map((object) => object.id === drag.id ? { ...object, rotation } as Obj : object);
            invalidate();
            return;
        }
        if (drag.mode === 'resize') {
            const source = drag.snapshot;
            if (source.kind === 'reaction') {
                const delta = Math.max(point.x - drag.start.x, point.y - drag.start.y);
                const size = Math.max(24, source.size + delta);
                store.doc.objects = store.doc.objects.map((object) => object.id === drag.id ? { ...source, size } : object);
                invalidate();
                return;
            }
            if (source.kind === 'note' || source.kind === 'shape' || source.kind === 'image' || source.kind === 'equation') {
                // Work in the object's own frame so resizing a turned object still feels square to it.
                const rotation = objectRotation(source);
                const centre = objectCentre(source);
                const from = rotation ? rotatePoint(drag.start.x, drag.start.y, centre.x, centre.y, -rotation) : drag.start;
                const to = rotation ? rotatePoint(point.x, point.y, centre.x, centre.y, -rotation) : point;
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                let { x, y, w, h } = source;
                if (drag.handle.includes('w')) { x = source.x + dx; w = source.w - dx; }
                if (drag.handle.includes('n')) { y = source.y + dy; h = source.h - dy; }
                if (drag.handle.includes('e')) { w = source.w + dx; }
                if (drag.handle.includes('s')) { h = source.h + dy; }
                if (w < 24) { w = 24; }
                if (h < 24) { h = 24; }
                if (rotation) {
                    const shift = { x: centre.x - (x + w / 2), y: centre.y - (y + h / 2) };
                    x += shift.x;
                    y += shift.y;
                }
                store.doc.objects = store.doc.objects.map((object) => object.id === drag.id ? { ...source, x, y, w, h } : object);
                invalidate();
            }
            return;
        }
        if (drag.mode === 'erase') { eraseAt(drag, point); return; }
        if (drag.mode === 'move') {
            const rawDx = point.x - drag.start.x;
            const rawDy = point.y - drag.start.y;
            const { dx, dy } = snapMove(drag.ids, rawDx, rawDy, drag.snapshot);
            const sources = new Map(drag.snapshot.map((object) => [object.id, object]));
            store.doc.objects = store.doc.objects.map((object) => {
                const source = sources.get(object.id);
                if (!source) return object;
                if (source.kind === 'ink') {
                    return { ...source, points: source.points.map((sample) => ({ x: sample.x + dx, y: sample.y + dy, p: sample.p })) };
                }
                return { ...source, x: source.x + dx, y: source.y + dy };
            });
            invalidate();
        }
    };

    const onPointerUp = () => {
        const drag = dragRef.current;
        dragRef.current = null;
        guidesRef.current = { v: null, h: null };
        if (!drag) return;
        if (drag.mode === 'ink') {
            if (drag.stroke.points.length > 1) store.addObject(drag.stroke);
        } else if (drag.mode === 'erase') {
            if (drag.erased.size) store.removeObjects([...drag.erased]);
        } else if (drag.mode === 'resize') {
            const after = store.doc.objects.find((item) => item.id === drag.id);
            const before = drag.snapshot;
            const beforeBox = objectBounds(before);
            const afterBox = after ? objectBounds(after) : null;
            const changed = Boolean(afterBox
                && (Math.abs(afterBox.w - beforeBox.w) > 0.5 || Math.abs(afterBox.h - beforeBox.h) > 0.5
                    || Math.abs(afterBox.x - beforeBox.x) > 0.5 || Math.abs(afterBox.y - beforeBox.y) > 0.5));
            if (after && changed) {
                store.push({
                    label: 'Resize',
                    undo: () => { store.doc.objects = store.doc.objects.map((item) => item.id === before.id ? before : item); },
                    redo: () => { store.doc.objects = store.doc.objects.map((item) => item.id === after.id ? after : item); },
                });
                syncSelection([drag.id]);
            }
        } else if (drag.mode === 'shape-draw') {
            const isLine = drag.name === 'line' || drag.name === 'arrow' || drag.name === 'doubleArrow';
            let dx = drag.current.x - drag.start.x;
            let dy = drag.current.y - drag.start.y;
            if (drag.square && !isLine) {
                const side = Math.max(Math.abs(dx), Math.abs(dy));
                dx = Math.sign(dx || 1) * side;
                dy = Math.sign(dy || 1) * side;
            }
            const tiny = Math.abs(dx) < 8 && Math.abs(dy) < 8;
            const shape: ShapeObj = tiny
                ? {
                    id: crypto.randomUUID(), kind: 'shape', shape: drag.name,
                    x: Math.round(drag.start.x), y: Math.round(drag.start.y) - (isLine ? 0 : 80),
                    w: isLine ? 260 : 240, h: isLine ? 0 : 160,
                    stroke: color, fill: null, lineWidth: 2, createdAt: Date.now(),
                }
                : {
                    id: crypto.randomUUID(), kind: 'shape', shape: drag.name,
                    x: Math.round(Math.min(drag.start.x, drag.start.x + dx)),
                    y: Math.round(Math.min(drag.start.y, drag.start.y + dy)),
                    w: Math.round(Math.abs(dx)), h: Math.round(Math.abs(dy)),
                    stroke: color, fill: null, lineWidth: 2, createdAt: Date.now(),
                };
            store.addObject(shape);
            syncSelection([shape.id]);
            onShapePlaced();
        } else if (drag.mode === 'marquee') {
            const box = {
                x: Math.min(drag.start.x, drag.current.x), y: Math.min(drag.start.y, drag.current.y),
                w: Math.abs(drag.current.x - drag.start.x), h: Math.abs(drag.current.y - drag.start.y),
            };
            if (box.w > 4 && box.h > 4) {
                const inside = store.doc.objects.filter((object) => {
                    if (object.locked) return false;
                    const bounds = objectBounds(object);
                    return bounds.x >= box.x && bounds.y >= box.y && bounds.x + bounds.w <= box.x + box.w && bounds.y + bounds.h <= box.y + box.h;
                }).map((object) => object.id);
                syncSelection(inside);
            }
        } else if (drag.mode === 'rotate') {
            const after = store.doc.objects.find((item) => item.id === drag.id);
            const before = drag.snapshot;
            if (after && before && objectRotation(after) !== objectRotation(before)) {
                store.push({
                    label: 'Rotate',
                    undo: () => { store.doc.objects = store.doc.objects.map((item) => item.id === before.id ? before : item); },
                    redo: () => { store.doc.objects = store.doc.objects.map((item) => item.id === after.id ? after : item); },
                });
                syncSelection([drag.id]);
            }
        } else if (drag.mode === 'lasso') {
            if (drag.points.length > 2) {
                const inside = store.doc.objects.filter((object) => {
                    if (object.locked) return false;
                    const box = objectBounds(object);
                    const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
                    if (pointInPolygon(centre, drag.points)) return true;
                    if (object.kind === 'ink') return object.points.some((sample) => pointInPolygon(sample, drag.points));
                    return pointInPolygon({ x: box.x, y: box.y }, drag.points)
                        && pointInPolygon({ x: box.x + box.w, y: box.y + box.h }, drag.points);
                }).map((object) => object.id);
                syncSelection(inside);
            }
        } else if (drag.mode === 'ruler-move' || drag.mode === 'ruler-end') {
            // The ruler is a drawing aid, not board content, so nothing enters the undo history.
        } else if (drag.mode === 'move') {
            const moved = drag.snapshot.some((before) => {
                const after = store.doc.objects.find((item) => item.id === before.id);
                if (!after) return false;
                if (before.kind === 'ink' && after.kind === 'ink') return before.points[0].x !== after.points[0].x || before.points[0].y !== after.points[0].y;
                if (before.kind !== 'ink' && after.kind !== 'ink') return before.x !== after.x || before.y !== after.y;
                return true;
            });
            if (moved) {
                const beforeObjs = drag.snapshot;
                const afterObjs = store.doc.objects.filter((item) => drag.ids.includes(item.id));
                store.push({
                    label: 'Move',
                    undo: () => { store.doc.objects = store.doc.objects.map((item) => beforeObjs.find((before) => before.id === item.id) ?? item); },
                    redo: () => { store.doc.objects = store.doc.objects.map((item) => afterObjs.find((after) => after.id === item.id) ?? item); },
                });
                syncSelection(drag.ids);
            }
        }
        invalidate();
    };

    const onContextMenu = (event: React.MouseEvent) => {
        event.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        const x = event.clientX - (rect?.left ?? 0);
        const y = event.clientY - (rect?.top ?? 0);
        const point = screenToBoard(cameraRef.current, x, y);
        const hit = [...store.doc.objects].reverse().find((object) => hitsObject(object, point.x, point.y, 6 / cameraRef.current.zoom));
        const ids = hit ? (selectedRef.current.includes(hit.id) ? selectedRef.current : [hit.id]) : [];
        if (hit && !selectedRef.current.includes(hit.id)) syncSelection(ids);
        const locked = ids.length > 0 && ids.every((id) => store.doc.objects.find((item) => item.id === id)?.locked === true);
        const anyLocked = store.doc.objects.some((object) => object.locked);
        if (!ids.length && !anyLocked) { setMenu(null); return; }
        setMenu({ x, y, ids, locked });
    };

    const onDoubleClick = (event: React.MouseEvent) => {
        const point = pointFromEvent(event as unknown as React.PointerEvent);
        const hit = [...store.doc.objects].reverse().find((object) => hitsInside(object, point));
        if (hit && !hit.locked && (hit.kind === 'note' || hit.kind === 'text')) openEditor(hit);
        if (hit && !hit.locked && hit.kind === 'quiz') openEditor(hit, point.y > hit.y + hit.h * 0.6 ? 'answer' : 'question');
        if (hit && !hit.locked && hit.kind === 'equation') onEditEquation(hit.id);
    };

    const hitsInside = (object: Obj, point: Point) => {
        const bounds = objectBounds(object);
        return point.x >= bounds.x && point.x <= bounds.x + bounds.w && point.y >= bounds.y && point.y <= bounds.y + bounds.h;
    };

    useEffect(() => {
        (window as unknown as { __wbCamera?: () => typeof cameraRef.current }).__wbCamera = () => cameraRef.current;
    }, []);

    const cloneWithOffset = (chosen: Obj[], dx: number, dy: number): Obj[] => chosen.map((object) => {
        const copy = JSON.parse(JSON.stringify(object)) as Obj;
        copy.id = crypto.randomUUID();
        copy.locked = false;
        copy.createdAt = Date.now();
        if (copy.kind === 'ink') copy.points = copy.points.map((sample) => ({ ...sample, x: sample.x + dx, y: sample.y + dy }));
        else { copy.x += dx; copy.y += dy; }
        return copy;
    });

    const shiftObject = (object: Obj, dx: number, dy: number): Obj => {
        if (object.kind === 'ink') return { ...object, points: object.points.map((sample) => ({ ...sample, x: sample.x + dx, y: sample.y + dy })) };
        return { ...object, x: object.x + dx, y: object.y + dy };
    };

    const alignSelection = (mode: 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom') => {
        const chosen = store.doc.objects.filter((object) => selectedRef.current.includes(object.id) && !object.locked);
        if (chosen.length < 2) return;
        const boxes = chosen.map((object) => ({ object, box: objectBounds(object) }));
        const minX = Math.min(...boxes.map((item) => item.box.x));
        const maxX = Math.max(...boxes.map((item) => item.box.x + item.box.w));
        const minY = Math.min(...boxes.map((item) => item.box.y));
        const maxY = Math.max(...boxes.map((item) => item.box.y + item.box.h));
        store.transaction('Align', () => {
            store.doc.objects = store.doc.objects.map((object) => {
                const item = boxes.find((entry) => entry.object.id === object.id);
                if (!item) return object;
                const { box } = item;
                let dx = 0;
                let dy = 0;
                if (mode === 'left') dx = minX - box.x;
                if (mode === 'right') dx = maxX - (box.x + box.w);
                if (mode === 'centre') dx = (minX + maxX) / 2 - (box.x + box.w / 2);
                if (mode === 'top') dy = minY - box.y;
                if (mode === 'bottom') dy = maxY - (box.y + box.h);
                if (mode === 'middle') dy = (minY + maxY) / 2 - (box.y + box.h / 2);
                return Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? object : shiftObject(object, dx, dy);
            });
        });
        invalidate();
    };

    /** Equal gaps between the selected objects, first and last held in place. */
    const distributeSelection = (axis: 'horizontal' | 'vertical') => {
        const chosen = store.doc.objects.filter((object) => selectedRef.current.includes(object.id) && !object.locked);
        if (chosen.length < 3) return;
        const boxes = chosen
            .map((object) => ({ object, box: objectBounds(object) }))
            .sort((a, b) => axis === 'horizontal' ? a.box.x - b.box.x : a.box.y - b.box.y);
        const first = boxes[0].box;
        const last = boxes[boxes.length - 1].box;
        const span = axis === 'horizontal' ? (last.x + last.w) - first.x : (last.y + last.h) - first.y;
        const total = boxes.reduce((sum, item) => sum + (axis === 'horizontal' ? item.box.w : item.box.h), 0);
        const gap = (span - total) / (boxes.length - 1);
        const moves = new Map<string, number>();
        let cursor = axis === 'horizontal' ? first.x : first.y;
        boxes.forEach((item) => {
            const current = axis === 'horizontal' ? item.box.x : item.box.y;
            moves.set(item.object.id, cursor - current);
            cursor += (axis === 'horizontal' ? item.box.w : item.box.h) + gap;
        });
        store.transaction('Distribute', () => {
            store.doc.objects = store.doc.objects.map((object) => {
                const delta = moves.get(object.id);
                if (delta === undefined || Math.abs(delta) < 0.01) return object;
                return axis === 'horizontal' ? shiftObject(object, delta, 0) : shiftObject(object, 0, delta);
            });
        });
        invalidate();
    };

    const toggleVoiceNote = async (object: Obj) => {
        if (isVoiceRecording()) {
            const result = await stopVoiceNote();
            setVoiceTarget(null);
            if (!result || !result.blob.size) { setNotice('Nothing was recorded.'); return; }
            const id = crypto.randomUUID();
            await audioNotes.save({ id, blob: result.blob, mime: result.mime, duration: result.duration, createdAt: Date.now() });
            store.updateObject(object.id, { audioId: id, audioDuration: Math.round(result.duration * 10) / 10 });
            setNotice('Voice note saved on the object.');
            invalidate();
            return;
        }
        if (object.audioId) { playVoiceNote(object); return; }
        const started = await startVoiceNote();
        if (!started) { setNotice('No microphone was available for the voice note.'); return; }
        setVoiceTarget(object.id);
        setNotice('Recording a voice note. Press the same button to stop.');
    };

    const playVoiceNote = async (object: Obj) => {
        if (!object.audioId) return;
        if (playingVoice === object.id) { setPlayingVoice(null); return; }
        const stored = await audioNotes.get(object.audioId);
        if (!stored) { setNotice('That voice note is missing.'); return; }
        const url = URL.createObjectURL(stored.blob);
        const player = new Audio(url);
        setPlayingVoice(object.id);
        player.onended = () => { URL.revokeObjectURL(url); setPlayingVoice(null); };
        void player.play().catch(() => { URL.revokeObjectURL(url); setPlayingVoice(null); });
    };

    const exportSelection = () => {
        const chosen = store.doc.objects.filter((object) => selectedRef.current.includes(object.id));
        if (!chosen.length) return;
        exportBoardPng({ ...store.doc, objects: chosen }, store.doc.name + '-selection.png');
    };

    const duplicateSelection = () => {
        const chosen = store.doc.objects.filter((object) => selectedRef.current.includes(object.id));
        if (!chosen.length) return;
        const copies = cloneWithOffset(chosen, 24, 24);
        store.addObjects(copies);
        syncSelection(copies.map((copy) => copy.id));
    };

    useEffect(() => {
        const down = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
            if (event.code === 'Space') spaceRef.current = true;
            if (event.altKey && event.key.toLowerCase() === 'b') {
                event.preventDefault();
                inkToShape();
                return;
            }
            const mod = event.ctrlKey || event.metaKey;
            if (mod && event.key.toLowerCase() === 'f') {
                event.preventDefault();
                setFindOpen(true);
                return;
            }
            if (mod && event.key.toLowerCase() === 'z') {
                event.preventDefault();
                if (event.shiftKey) store.redo(); else store.undo();
            } else if (mod && event.key.toLowerCase() === 'y') {
                event.preventDefault();
                store.redo();
            } else if (mod && event.key.toLowerCase() === 'd') {
                event.preventDefault();
                duplicateSelection();
            } else if (mod && event.key.toLowerCase() === 'c') {
                clipboardRef.current = store.doc.objects.filter((object) => selectedRef.current.includes(object.id)).map((object) => JSON.parse(JSON.stringify(object)) as Obj);
            } else if (mod && event.key.toLowerCase() === 'v') {
                event.preventDefault();
                if (clipboardRef.current.length) {
                    const copies = cloneWithOffset(clipboardRef.current, 24, 24);
                    store.addObjects(copies);
                    syncSelection(copies.map((copy) => copy.id));
                }
            } else if (event.key === 'Delete' || event.key === 'Backspace') {
                const removable = selectedRef.current.filter((id) => !store.doc.objects.find((item) => item.id === id)?.locked);
                if (removable.length) { store.removeObjects(removable); syncSelection([]); }
            } else if (selectedRef.current.length && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                event.preventDefault();
                const step = event.shiftKey ? 10 : 1;
                const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
                const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
                const ids = selectedRef.current;
                const objects = store.doc.objects.map((object) => {
                    if (!ids.includes(object.id) || object.locked) return object;
                    if (object.kind === 'ink') return { ...object, points: object.points.map((sample) => ({ x: sample.x + dx, y: sample.y + dy, p: sample.p })) };
                    if (event.altKey) {
                        const box = objectBounds(object);
                        const cx = box.x + box.w / 2;
                        const cy = box.y + box.h / 2;
                        const angle = (dx + dy) * 0.02;
                        const cos = Math.cos(angle); const sin = Math.sin(angle);
                        const nx = cx + (object.x - cx) * cos - (object.y - cy) * sin;
                        const ny = cy + (object.x - cx) * sin + (object.y - cy) * cos;
                        return { ...object, x: nx, y: ny };
                    }
                    return { ...object, x: object.x + dx, y: object.y + dy };
                });
                store.doc.objects = objects;
                invalidate();
            } else if (mod && event.shiftKey && (event.key === ']' || event.key === '[')) {
                event.preventDefault();
                const ids = selectedRef.current;
                if (!ids.length) return;
                const front = event.key === ']';
                const moving = store.doc.objects.filter((object) => ids.includes(object.id));
                const rest = store.doc.objects.filter((object) => !ids.includes(object.id));
                store.doc.objects = front ? [...rest, ...moving] : [...moving, ...rest];
                invalidate();
            } else if (event.key === 'Escape') {
                if (findOpen) { setFindOpen(false); return; }
                if (pendingShape) onShapePlaced();
                setMenu(null);
                syncSelection([]);
                invalidate();
            }
        };
        const up = (event: KeyboardEvent) => { if (event.code === 'Space') spaceRef.current = false; };
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
    }, [store, invalidate, syncSelection, inkToShape, pendingShape, onShapePlaced]);

    const onWheel = (event: React.WheelEvent) => {
        if (event.ctrlKey || event.metaKey) {
            const rect = containerRef.current?.getBoundingClientRect();
            cameraRef.current = zoomAt(cameraRef.current, event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0), event.deltaY < 0 ? 1.08 : 0.92);
        } else {
            cameraRef.current = { ...cameraRef.current, x: cameraRef.current.x - event.deltaX, y: cameraRef.current.y - event.deltaY };
        }
        setZoomLabel(Math.round(cameraRef.current.zoom * 100));
        invalidate();
    };

    const zoomBy = (factor: number) => {
        const container = containerRef.current;
        if (!container) return;
        cameraRef.current = zoomAt(cameraRef.current, container.clientWidth / 2, container.clientHeight / 2, factor);
        setZoomLabel(Math.round(cameraRef.current.zoom * 100));
        invalidate();
    };

    const eraserCursor = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26'><circle cx='13' cy='13' r='9.5' fill='white' fill-opacity='0.65' stroke='%231b1b1b' stroke-width='1.4'/></svg>") 13 13, cell`;
    const penCursor = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18'><circle cx='9' cy='9' r='1.6' fill='%231b1b1b'/><circle cx='9' cy='9' r='6.5' fill='none' stroke='%231b1b1b' stroke-width='1' stroke-opacity='0.45'/></svg>") 9 9, crosshair`;
    const cursor = spaceRef.current
        ? 'grab'
        : pendingShape ? 'crosshair'
        : tool === 'select' ? 'default'
        : tool === 'eraser' ? eraserCursor
        : tool === 'pen' || tool === 'highlighter' ? penCursor
        : 'crosshair';
    const selectedNote = selection.ids.length === 1 ? store.doc.objects.find((item) => item.id === selection.ids[0]) : null;
    const selectionLocked = selection.ids.length > 0 && selection.ids.every((id) => store.doc.objects.find((item) => item.id === id)?.locked === true);
    const selectionHidden = selection.ids.length > 0 && selection.ids.every((id) => store.doc.objects.find((item) => item.id === id)?.hidden === true);
    const selectionIsInk = selection.ids.length > 0 && selection.ids.every((id) => store.doc.objects.find((item) => item.id === id)?.kind === 'ink');
    const anyLocked = store.doc.objects.some((object) => object.locked);

    return <div ref={containerRef} className="wb-stage" onWheel={onWheel}>
        <canvas
            ref={canvasRef}
            className="wb-canvas"
            style={{ cursor, touchAction: 'none' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={onDoubleClick}
            onContextMenu={onContextMenu}
        />
        {editor && <textarea
            className="wb-text-editor"
            autoFocus
            value={editor.value}
            style={{ left: editor.left, top: editor.top, width: editor.width, height: editor.height, fontSize: editor.fontSize }}
            onChange={(event) => setEditor({ ...editor, value: event.target.value })}
            onBlur={commitEditor}
            onKeyDown={(event) => { if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) commitEditor(); }}
        />}
        {selection.ids.length > 0 && selectedNote && !editor && <div className="wb-object-menu" style={{ left: selection.left, top: Math.max(8, selection.top - 74) }}>
            {!selectionLocked && selectedNote.kind === 'note' && NOTE_COLORS.map((swatch) => <button
                key={swatch}
                type="button"
                className={'wb-swatch' + (selectedNote.color === swatch ? ' is-active' : '')}
                style={{ background: swatch }}
                title={swatch}
                onClick={() => { store.updateObject(selectedNote.id, { color: swatch } as Partial<Obj>); invalidate(); }}
            />)}
            {!selectionLocked && selectedNote && selectedNote.kind === 'text' && <>
                <button
                    type="button"
                    className={'wb-object-lock' + (selectedNote.bold ? ' is-on' : '')}
                    title="Bold"
                    style={{ fontWeight: 700 }}
                    onClick={() => patchText(selectedNote, { bold: !selectedNote.bold })}
                >B</button>
                <button
                    type="button"
                    className={'wb-object-lock' + (selectedNote.italic ? ' is-on' : '')}
                    title="Italic"
                    style={{ fontStyle: 'italic' }}
                    onClick={() => patchText(selectedNote, { italic: !selectedNote.italic })}
                >I</button>
                <button
                    type="button"
                    className="wb-object-lock"
                    title="Smaller text"
                    onClick={() => patchText(selectedNote, { fontSize: Math.max(10, selectedNote.fontSize - 2) })}
                >A−</button>
                <button
                    type="button"
                    className="wb-object-lock"
                    title="Larger text"
                    onClick={() => patchText(selectedNote, { fontSize: Math.min(96, selectedNote.fontSize + 2) })}
                >A+</button>
                <button
                    type="button"
                    className={'wb-object-lock' + (selectedNote.bullet ? ' is-on' : '')}
                    title="Bulleted list"
                    onClick={() => patchText(selectedNote, { bullet: !selectedNote.bullet })}
                >•</button>
                <button
                    type="button"
                    className="wb-object-lock"
                    title={'Align: ' + (selectedNote.align ?? 'left')}
                    onClick={() => {
                        const next = selectedNote.align === 'center' ? 'right' : selectedNote.align === 'right' ? 'left' : 'center';
                        patchText(selectedNote, { align: next });
                    }}
                >{selectedNote.align === 'center' ? '≡' : selectedNote.align === 'right' ? '⇥' : '⇤'}</button>
            </>}
            <button
                type="button"
                className="wb-object-lock"
                title="Export the selection as a PNG"
                onClick={exportSelection}
            >Export</button>
            <button
                type="button"
                className={'wb-object-lock' + (voiceTarget === selectedNote?.id ? ' is-on' : '')}
                title={selectedNote?.audioId ? 'Play the voice note' : 'Record a voice note'}
                onClick={() => { if (selectedNote) void toggleVoiceNote(selectedNote); }}
            >{voiceTarget === selectedNote?.id ? 'Stop' : selectedNote?.audioId ? '▶ Voice' : '● Voice'}</button>
            {!selectionLocked && <button type="button" className="wb-object-delete" title="Delete" onClick={() => { store.removeObjects(selection.ids); syncSelection([]); }}>Delete</button>}
            {!selectionLocked && selectedNote.kind === 'equation' && <button type="button" className="wb-object-lock" title="Edit this equation" onClick={() => onEditEquation(selectedNote.id)}>Edit</button>}
            {!selectionLocked && selectionIsInk && <button type="button" className="wb-object-lock" title="Convert this handwriting to text" onClick={() => { void convertSelectionToText(); }}>{converting ? 'Reading...' : 'Text'}</button>}
            <button type="button" className="wb-object-lock" title={selectionLocked ? 'Unlock (pinned to the canvas)' : 'Lock (pin to the canvas)'} onClick={() => setLocked(selection.ids, !selectionLocked)}>{selectionLocked ? 'Unlock' : 'Lock'}</button>
            <button type="button" className="wb-object-lock" title="Stage this for progressive reveal" onClick={() => { setHidden(selection.ids, !selectionHidden); }}>{selectionHidden ? 'Show' : 'Hide'}</button>
        </div>}
        {selection.ids.length > 1 && !editor && <div className="wb-object-menu" style={{ left: selection.left, top: Math.max(8, selection.top - 74) }}>
            <span className="wb-object-count">{selection.ids.length} selected</span>
            <button type="button" className="wb-object-lock" title="Align left" onClick={() => alignSelection('left')}>⇤</button>
            <button type="button" className="wb-object-lock" title="Align centre" onClick={() => alignSelection('centre')}>⇔</button>
            <button type="button" className="wb-object-lock" title="Align right" onClick={() => alignSelection('right')}>⇥</button>
            <button type="button" className="wb-object-lock" title="Align top" onClick={() => alignSelection('top')}>⤒</button>
            <button type="button" className="wb-object-lock" title="Align middle" onClick={() => alignSelection('middle')}>⇕</button>
            <button type="button" className="wb-object-lock" title="Align bottom" onClick={() => alignSelection('bottom')}>⤓</button>
            <button type="button" className="wb-object-lock" title="Distribute horizontally" onClick={() => distributeSelection('horizontal')}>↔</button>
            <button type="button" className="wb-object-lock" title="Distribute vertically" onClick={() => distributeSelection('vertical')}>↕</button>
            <button type="button" className="wb-object-lock" title="Export the selection as a PNG" onClick={exportSelection}>Export</button>
            <button type="button" className="wb-object-lock" title="Lock the selection" onClick={() => setLocked(selection.ids, true)}>Lock</button>
            <button type="button" className="wb-object-delete" title="Delete the selection" onClick={() => { store.removeObjects(selection.ids); syncSelection([]); }}>Delete</button>
        </div>}
        {menu && <div className="wb-context" style={{ left: menu.x, top: menu.y }}>
            {menu.ids.length > 0 && !menu.locked && <button type="button" onClick={() => { setLocked(menu.ids, true); setMenu(null); }}>Lock</button>}
            {menu.ids.length > 0 && menu.locked && <button type="button" onClick={() => { setLocked(menu.ids, false); setMenu(null); }}>Unlock</button>}
            {menu.ids.length > 0 && !menu.locked && <button type="button" className="wb-danger" onClick={() => { store.removeObjects(menu.ids.filter((id) => !store.doc.objects.find((item) => item.id === id)?.locked)); syncSelection([]); setMenu(null); }}>Delete</button>}
            {menu.ids.length === 0 && anyLocked && <button type="button" onClick={() => { unlockAll(); setMenu(null); }}>Unlock all</button>}
        </div>}
        {store.doc.objects.length === 0 && !presenting && !pendingShape && <div className="wb-empty">
            <div className="wb-empty-title">A blank whiteboard</div>
            <div className="wb-empty-hint">Draw with the pen, or press + on the left to add notes, text, shapes, images and documents.</div>
        </div>}
        {notice && <div className="wb-toast" role="status">{notice}</div>}
        {findOpen && <div className="wb-find">
            <input
                className="wb-find-input"
                autoFocus
                placeholder="Find on this board"
                value={findQuery}
                onChange={(event) => { setFindQuery(event.target.value); setFindIndex(0); }}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        const next = event.shiftKey ? findIndex - 1 : findIndex + 1;
                        setFindIndex(next);
                        jumpToHit(findHits, next);
                    }
                    if (event.key === 'Escape') { event.preventDefault(); setFindOpen(false); }
                }}
            />
            <span className="wb-find-count">{findHits.length ? ((findIndex % findHits.length) + findHits.length) % findHits.length + 1 : 0}/{findHits.length}</span>
            <button type="button" title="Previous match" onClick={() => { const next = findIndex - 1; setFindIndex(next); jumpToHit(findHits, next); }}>↑</button>
            <button type="button" title="Next match" onClick={() => { const next = findIndex + 1; setFindIndex(next); jumpToHit(findHits, next); }}>↓</button>
            <button type="button" title="Close find" onClick={() => setFindOpen(false)}>×</button>
        </div>}
        <div className="wb-zoom">
            <button type="button" title="Zoom out" onClick={() => zoomBy(0.8)} disabled={cameraRef.current.zoom <= MIN_ZOOM}>−</button>
            <span>{zoomLabel}%</span>
            <button type="button" title="Zoom in" onClick={() => zoomBy(1.25)} disabled={cameraRef.current.zoom >= MAX_ZOOM}>+</button>
        </div>
    </div>;
}
