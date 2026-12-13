import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardStore, createBoard } from './model/store';
import { BoardMeta, EquationObj, ImageObj, NoteObj, Obj, ReactionName, ReactionObj, TextObj, Tool, ShapeName } from './model/types';
import { storage } from './storage';
import { CanvasStage } from './canvas/CanvasStage';
import { TopBar } from './ui/TopBar';
import { LeftRail } from './ui/LeftRail';
import { InkToolbar } from './ui/InkToolbar';
import { CreatePanel } from './ui/CreatePanel';
import { BoardGallery } from './ui/BoardGallery';
import { boardPngBlob, exportBoardPng, renderThumbnail } from './export/png';
import { copyImage, isDesktop, printBoard } from './desktop/bridge';
import { SearchPanel, SearchHit } from './ui/SearchPanel';
import { LessonPanel } from './ui/LessonPanel';
import { generateLesson, LessonResult } from './ai/lesson-model';
import { BROWSER_STATUS, installLessonModel, LessonModelStatus, lessonModelStatus, runLessonModel } from './desktop/lesson';
import { MemoryIndex, blockDocument, chunkBoard, createEmbedder } from './ai/rag';
import { emitBus } from './model/bus';
import { measureTextHeight } from './canvas/renderer';
import { exportBoardPdf } from './export/pdf';
import { exportBoardSvg } from './export/svg';
import { pdfToObjects } from './import/pdf';
import { buildTemplate, placeObjects, TemplateId } from './model/templates';
import { contentBounds } from './canvas/geometry';
import { TemplatePanel } from './ui/TemplatePanel';
import { NotesPanel } from './ui/NotesPanel';
import { ShapePanel } from './ui/ShapePanel';
import { VersionPanel } from './ui/VersionPanel';
import { PackPanel } from './ui/PackPanel';
import { isSpeaking, readBoard, stopReading } from './voice/readAloud';
import { ReactionPicker } from './ui/ReactionPicker';
import { Tour } from './ui/Tour';
import { TooltipLayer } from './ui/TooltipLayer';
import { EquationPanel } from './ui/EquationPanel';
import { measureEquation } from './canvas/equation';
import { getBoardCanvas } from './canvas/registry';
import { recordingSeconds, startRecording, stopRecording } from './record/session';
import { recordings as recordingStore, packs as packStore, StoredPack, StoredRecording, StoredTemplate, StoredVersion } from './storage';
import { RecordingModal } from './ui/RecordingModal';
import { RecordingsPanel } from './ui/RecordingsPanel';
import { BoardTimer } from './ui/BoardTimer';
import { seedDemo } from './dev/demo';

export function App() {
    const [boards, setBoards] = useState<BoardMeta[]>([]);
    const [searchOpen, setSearchOpen] = useState(false);
    const [lessonOpen, setLessonOpen] = useState(false);
    const [lessonStatus, setLessonStatus] = useState<LessonModelStatus>(BROWSER_STATUS);
    const [lessonResult, setLessonResult] = useState<LessonResult | null>(null);
    const [lessonBusy, setLessonBusy] = useState('');
    const [searchStatus, setSearchStatus] = useState('');
    const ragRef = useRef<{ index: InstanceType<typeof MemoryIndex>; embedder: Awaited<ReturnType<typeof createEmbedder>> } | null>(null);
    const ragBuilding = useRef<Promise<void> | null>(null);
    const [store, setStore] = useState<BoardStore | null>(null);
    const [tool, setTool] = useState<Tool>('pen');
    const [color, setColor] = useState('#1b1b1b');
    const [size, setSize] = useState(3);
    const [inkOpen, setInkOpen] = useState(true);
    const [createOpen, setCreateOpen] = useState(false);
    const [rulerOn, setRulerOn] = useState(false);
    const [templatesOpen, setTemplatesOpen] = useState(false);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [notesOpen, setNotesOpen] = useState(false);
    const [shapesOpen, setShapesOpen] = useState(false);
    const [pendingShape, setPendingShape] = useState<ShapeName | null>(null);
    const [flash, setFlash] = useState<string | null>(null);
    const [customTemplates, setCustomTemplates] = useState<StoredTemplate[]>([]);
    const [versions, setVersions] = useState<StoredVersion[]>([]);
    const [versionsOpen, setVersionsOpen] = useState(false);
    const [readingAloud, setReadingAloud] = useState(false);
    const [packs, setPacks] = useState<StoredPack[]>([]);
    const [packsOpen, setPacksOpen] = useState(false);
    const [packRun, setPackRun] = useState<{ id: string; index: number } | null>(null);
    const [reactionsOpen, setReactionsOpen] = useState(false);
    const [noteColor, setNoteColor] = useState('#fff3b8');
    const [tourOpen, setTourOpen] = useState(false);
    const [presenting, setPresenting] = useState(false);
    const stagedRef = useRef<string[]>([]);
    const [equationOpen, setEquationOpen] = useState(false);
    const [recording, setRecording] = useState(false);
    const [recordSeconds, setRecordSeconds] = useState(0);
    const [justRecorded, setJustRecorded] = useState<StoredRecording | null>(null);
    const [recordingsOpen, setRecordingsOpen] = useState(false);
    const [editingEquation, setEditingEquation] = useState<{ id: string; latex: string; fontSize: number } | null>(null);
    const [penSeen, setPenSeen] = useState(false);
    const [version, setVersion] = useState(0);
    const saveTimer = useRef<number | null>(null);

    const refresh = useCallback(async () => {
        setBoards(await storage.list());
        setCustomTemplates(await storage.listTemplates());
        setPacks(await packStore.list());
    }, []);

    useEffect(() => { void refresh(); }, [refresh]);

    // Visual-check hook: ?demo opens a board with sample content.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).has('demo')) {
            setStore(new BoardStore(seedDemo()));
            setInkOpen(true);
        }
    }, []);

    useEffect(() => {
        if (!store) return;
        const unsubscribe = store.subscribe(() => setVersion((value) => value + 1));
        return unsubscribe;
    }, [store]);

    // Dev hook: ?demo also exposes the store so the headless checks can read object state.
    useEffect(() => {
        if (!store) return;
        if (new URLSearchParams(window.location.search).has('demo')) {
            (window as unknown as { __wb?: BoardStore }).__wb = store;
        }
    }, [store]);

    // Autosave: one write 700ms after the last change, with a fresh gallery thumbnail.
    useEffect(() => {
        if (!store) return;
        if (saveTimer.current) window.clearTimeout(saveTimer.current);
        saveTimer.current = window.setTimeout(() => {
            void storage.save(store.doc, renderThumbnail(store.doc)).then(refresh);
        }, 700);
        return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
    }, [store, version, refresh]);

    /** Builds the search index over every board, once. */
    const buildSearchIndex = useCallback(async () => {
        if (ragRef.current) return;
        if (ragBuilding.current) return ragBuilding.current;
        ragBuilding.current = (async () => {
            setSearchStatus('Reading your boards…');
            const embedder = await createEmbedder();
            const index = new MemoryIndex();
            const metas = await storage.list();
            let done = 0;
            for (const meta of metas) {
                const doc = await storage.load(meta.id);
                done += 1;
                if (doc) {
                    const blocks = chunkBoard(doc);
                    if (blocks.length) {
                        const vectors = await embedder.embed(blocks.map(blockDocument));
                        index.add(blocks, vectors);
                    }
                }
                setSearchStatus(`Indexed ${done} of ${metas.length} boards…`);
            }
            ragRef.current = { index, embedder };
            setSearchStatus(`${index.size} blocks from ${metas.length} boards`);
        })();
        await ragBuilding.current;
    }, []);

    const searchBoards = useCallback(async (query: string): Promise<SearchHit[]> => {
        await buildSearchIndex();
        const rag = ragRef.current;
        if (!rag) return [];
        const [vector] = await rag.embedder.embed([query]);
        return rag.index.search(vector, 8).map((hit: { id: string; boardId: string; boardName: string; kind: string; text: string; score: number }) => ({
            id: hit.id, boardId: hit.boardId, boardName: hit.boardName,
            kind: hit.kind, text: hit.text, score: hit.score,
        }));
    }, [buildSearchIndex]);

    /** Opens the lesson panel and asks the shell whether the model is installed. */
    const openLesson = async () => {
        setLessonOpen(true);
        setLessonStatus(await lessonModelStatus());
    };

    const downloadLessonModel = async () => {
        setLessonBusy('installing');
        try {
            setLessonStatus(await installLessonModel());
        } catch {
            setLessonStatus(await lessonModelStatus());
        } finally {
            setLessonBusy('');
        }
    };

    /** Writes the lesson for the open board: the model when it is there, the
     * extractive reader when it is not. */
    const writeLesson = async () => {
        if (!store) return;
        setLessonBusy('writing');
        try {
            const blocks = chunkBoard(store.doc);
            setLessonResult(await generateLesson(blocks, runLessonModel));
        } finally {
            setLessonBusy('');
        }
    };

    const openSearchHit = async (hit: SearchHit) => {
        setSearchOpen(false);
        if (!store || hit.boardId !== store.doc.id) await openBoard(hit.boardId);
        const parts = hit.id.split(':');
        const objectId = hit.kind === 'notes' ? parts[2] : parts[1];
        if (objectId) window.setTimeout(() => emitBus('focus-object', objectId), 60);
    };

    const openBoard = async (id: string) => {
        setPendingShape(null);
        const doc = await storage.load(id);
        if (!doc) return;
        setStore(new BoardStore(doc));
        setTool('pen');
        setInkOpen(true);
    };

    const startNew = async () => {
        setPendingShape(null);
        const doc = createBoard('Whiteboard ' + new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
        await storage.save(doc, renderThumbnail(doc));
        await refresh();
        setStore(new BoardStore(doc));
        setInkOpen(true);
    };

    const removeBoard = async (id: string) => {
        await storage.remove(id);
        await refresh();
    };

    const duplicateBoard = async (id: string) => {
        const doc = await storage.load(id);
        if (!doc) return;
        const copy = { ...doc, id: crypto.randomUUID(), name: doc.name + ' copy', createdAt: Date.now(), updatedAt: Date.now() };
        await storage.save(copy, renderThumbnail(copy));
        await refresh();
    };

    const renameBoard = async (id: string, name: string) => {
        const doc = await storage.load(id);
        if (!doc) return;
        await storage.save({ ...doc, name }, renderThumbnail(doc));
        await refresh();
    };

    const goHome = () => {
        if (store) void storage.save(store.doc, renderThumbnail(store.doc)).then(refresh);
        setStore(null);
    };

    const addNote = () => {
        if (!store) return;
        const spot = freeSpot(200, 200);
        const note: NoteObj = {
            id: crypto.randomUUID(), kind: 'note', x: spot.x, y: spot.y,
            w: 200, h: 200, color: noteColor, text: '', createdAt: Date.now(),
        };
        store.addObject(note);
        setTool('select');
        setCreateOpen(false);
        setNotesOpen(false);
    };

    /** A note grid is just notes laid out in rows, the way Whiteboard adds several at once. */
    const addNoteGrid = (columns: number, rows: number) => {
        if (!store) return;
        const gap = 16;
        const width = 180;
        const totalWidth = columns * width + (columns - 1) * gap;
        const totalHeight = rows * width + (rows - 1) * gap;
        const notes: NoteObj[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let column = 0; column < columns; column += 1) {
                notes.push({
                    id: crypto.randomUUID(), kind: 'note',
                    x: -totalWidth / 2 + column * (width + gap),
                    y: -totalHeight / 2 + row * (width + gap),
                    w: width, h: width, color: noteColor, text: '', createdAt: Date.now(),
                });
            }
        }
        store.addObjects(notes);
        setTool('select');
        setCreateOpen(false);
        setNotesOpen(false);
    };

    const addReaction = (reaction: ReactionName) => {
        if (!store) return;
        const spot = freeSpot(56, 56);
        const object: ReactionObj = {
            id: crypto.randomUUID(), kind: 'reaction', reaction,
            x: spot.x, y: spot.y,
            size: 56, createdAt: Date.now(),
        };
        store.addObject(object);
        setTool('select');
        setCreateOpen(false);
        setReactionsOpen(false);
    };

    const addText = () => {
        if (!store) return;
        const spot = freeSpot(320, 30);
        const text: TextObj = { id: crypto.randomUUID(), kind: 'text', x: spot.x, y: spot.y, w: 320, text: 'Type here', color: '#1b1b1b', fontSize: 20, createdAt: Date.now() };
        text.h = measureTextHeight(text);
        store.addObject(text);
        setTool('select');
        setCreateOpen(false);
    };

    const insertImageFile = useCallback((file: File) => {
        if (!store) return;
        const reader = new FileReader();
        reader.onload = () => {
            const src = String(reader.result);
            const image = new Image();
            image.onload = () => {
                const max = 520;
                const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
                const width = image.naturalWidth * scale;
                const height = image.naturalHeight * scale;
                const spot = freeSpot(width, height);
                const object: ImageObj = {
                    id: crypto.randomUUID(), kind: 'image', src,
                    x: spot.x, y: spot.y, w: width, h: height, createdAt: Date.now(),
                };
                store.addObject(object);
                setTool('select');
            };
            image.src = src;
        };
        reader.readAsDataURL(file);
    }, [store]);

    const pickImage = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = () => {
            const file = input.files?.[0];
            if (file) insertImageFile(file);
        };
        input.click();
        setCreateOpen(false);
    };

    // Paste: images land on the board, plain text becomes a text box. Typing inside a field is left alone.
    useEffect(() => {
        const onPaste = (event: ClipboardEvent) => {
            if (!store) return;
            const target = event.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            const data = event.clipboardData;
            if (!data) return;
            const files = [...data.items]
                .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
                .map((item) => item.getAsFile())
                .filter((file): file is File => Boolean(file));
            if (files.length) {
                event.preventDefault();
                files.forEach((file) => insertImageFile(file));
                return;
            }
            const text = data.getData('text/plain').trim();
            if (text) {
                event.preventDefault();
                const spot = freeSpot(320, 40);
                const object: TextObj = {
                    id: crypto.randomUUID(), kind: 'text', x: spot.x, y: spot.y, w: 320,
                    text: text.slice(0, 2000), color: '#1b1b1b', fontSize: 20, createdAt: Date.now(),
                };
                object.h = measureTextHeight(object);
                store.addObject(object);
                setTool('select');
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [store, insertImageFile]);

    const hiddenCount = store ? store.doc.objects.filter((object) => object.hidden).length : 0;

    useEffect(() => {
        if (!recording) return;
        const timer = window.setInterval(() => setRecordSeconds(recordingSeconds()), 500);
        return () => window.clearInterval(timer);
    }, [recording]);

    const toggleRecording = async () => {
        if (!store) return;
        if (recording) {
            const result = await stopRecording(store.doc.name + ' recording');
            const stored: StoredRecording = { id: result.id, name: result.name, createdAt: result.createdAt, duration: result.duration, mime: result.mime, blob: result.blob };
            await recordingStore.save(stored);
            setRecording(false);
            setJustRecorded(stored);
            return;
        }
        const canvas = getBoardCanvas();
        if (!canvas) return;
        await startRecording(canvas, true);
        setRecordSeconds(0);
        setRecording(true);
    };

    const insertEquation = (latex: string, fontSize: number) => {
        if (!store) return;
        const box = measureEquation(latex, fontSize);
        if (editingEquation) {
            const id = editingEquation.id;
            store.updateObject(id, { latex, fontSize, w: box.w, h: box.h } as Partial<EquationObj>);
        } else {
            const spot = freeSpot(box.w, box.h);
            const object: EquationObj = {
                id: crypto.randomUUID(), kind: 'equation', latex, fontSize,
                x: spot.x, y: spot.y, w: box.w, h: box.h, color: '#1b1b1b', createdAt: Date.now(),
            };
            store.addObject(object);
        }
        setEquationOpen(false);
        setEditingEquation(null);
        setTool('select');
    };

    const editEquation = (id: string) => {
        const object = store?.doc.objects.find((item) => item.id === id);
        if (!object || object.kind !== 'equation') return;
        setEditingEquation({ id, latex: object.latex, fontSize: object.fontSize });
        setEquationOpen(true);
    };

    /** Reveals the first staged object, in board order, so a lesson can build up line by line. */
    const revealNext = () => {
        if (!store) return;
        const next = store.doc.objects.find((object) => object.hidden);
        if (!next) return;
        store.transaction('Reveal', () => {
            store.doc.objects = store.doc.objects.map((object) => object.id === next.id ? { ...object, hidden: false } : object);
        });
    };

    const startPresenting = () => {
        if (!store) return;
        stagedRef.current = store.doc.objects.filter((object) => object.hidden).map((object) => object.id);
        setPresenting(true);
        setTool('select');
    };

    const resetReveal = () => {
        if (!store || !stagedRef.current.length) return;
        const staged = new Set(stagedRef.current);
        store.transaction('Reset reveal', () => {
            store.doc.objects = store.doc.objects.map((object) => staged.has(object.id) ? { ...object, hidden: true } : object);
        });
    };

    /** Finds a free patch of board near the middle, searching outward in rings of cells. */
    const freeSpot = (width: number, height: number) => {
        const taken = store ? store.doc.objects.map((object) => contentBounds([object])).filter(Boolean) : [];
        const gapX = Math.max(88, width + 28);
        const gapY = Math.max(88, height + 28);
        const cells: { x: number; y: number }[] = [];
        for (let row = -5; row <= 5; row += 1) {
            for (let column = -5; column <= 5; column += 1) {
                cells.push({ x: -width / 2 + column * gapX, y: -height / 2 + row * gapY });
            }
        }
        cells.sort((a, b) => (a.x * a.x + a.y * a.y) - (b.x * b.x + b.y * b.y));
        for (const cell of cells) {
            const clash = taken.some((box) => box
                && cell.x < box.x + box.w + 14 && cell.x + width + 14 > box.x
                && cell.y < box.y + box.h + 14 && cell.y + height + 14 > box.y);
            if (!clash) return cell;
        }
        return cells[0];
    };

    /** Templates and PDFs land to the right of whatever is already on the board. */
    const dropPoint = (objects: { kind: string }[]) => {
        const incoming = contentBounds(objects as never);
        const existing = store ? contentBounds(store.doc.objects) : null;
        if (existing) return { x: existing.x + existing.w + 120, y: existing.y };
        return { x: -(incoming?.w ?? 0) / 2, y: -(incoming?.h ?? 0) / 2 };
    };

    const insertTemplate = (id: TemplateId) => {
        if (!store) return;
        const objects = buildTemplate(id);
        const box = contentBounds(objects);
        const target = freeSpot(box?.w ?? 400, box?.h ?? 300);
        store.addObjects(placeObjects(objects, target.x, target.y));
        setTemplatesOpen(false);
        setTool('select');
    };

    useEffect(() => {
        if (!flash) return undefined;
        const timer = window.setTimeout(() => setFlash(null), 2600);
        return () => window.clearTimeout(timer);
    }, [flash]);

    const copyBoardImage = async () => {
        if (!store) return;
        const blob = await boardPngBlob(store.doc);
        if (!blob) { setFlash('Could not render the board.'); return; }
        try {
            if (isDesktop()) {
                const bytes = new Uint8Array(await blob.arrayBuffer());
                let binary = '';
                for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
                const ok = await copyImage('data:image/png;base64,' + btoa(binary));
                setFlash(ok ? 'Board image copied. Paste it into Word or PowerPoint.' : 'Could not reach the clipboard.');
                return;
            }
            // Pass the promise itself: the clipboard call has to start inside the click's activation window.
            const pending = boardPngBlob(store.doc).then((value) => {
                if (!value) throw new Error('no image');
                return value;
            });
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending })]);
            setFlash('Board image copied. Paste it into Word or PowerPoint.');
        } catch {
            // No clipboard here: give the user the file instead of a dead end.
            exportBoardPng(store.doc, store.doc.name + '.png');
            setFlash('Clipboard refused the image, so a PNG was saved instead.');
        }
    };

    const saveBoardAsTemplate = (name: string) => {
        if (!store) return;
        const objects = JSON.parse(JSON.stringify(store.doc.objects)) as Obj[];
        const template: StoredTemplate = { id: crypto.randomUUID(), name, createdAt: Date.now(), objects };
        void storage.saveTemplate(template).then(refresh);
        setFlash('Saved "' + name + '" to your templates.');
    };

    const insertCustomTemplate = (id: string) => {
        if (!store) return;
        const template = customTemplates.find((item) => item.id === id);
        if (!template) return;
        const objects = JSON.parse(JSON.stringify(template.objects)) as Obj[];
        const box = contentBounds(objects);
        const target = freeSpot(box?.w ?? 400, box?.h ?? 300);
        store.addObjects(placeObjects(objects, target.x, target.y));
        setTemplatesOpen(false);
        setTool('select');
    };

    const deleteCustomTemplate = (id: string) => {
        void storage.removeTemplate(id).then(refresh);
    };

    const toggleReadAloud = () => {
        if (!store) return;
        if (readingAloud || isSpeaking()) {
            stopReading();
            setReadingAloud(false);
            return;
        }
        setReadingAloud(true);
        readBoard(store.doc.objects, () => setReadingAloud(false));
    };

    const savePack = (name: string, boardIds: string[]) => {
        const pack: StoredPack = { id: crypto.randomUUID(), name, boardIds, createdAt: Date.now() };
        void packStore.save(pack).then(refresh);
    };

    const presentPack = async (id: string, index = 0) => {
        const pack = packs.find((item) => item.id === id);
        if (!pack || !pack.boardIds[index]) return;
        const doc = await storage.load(pack.boardIds[index]);
        if (!doc) { setFlash('One of the boards in that pack is missing.'); return; }
        setStore(new BoardStore(doc));
        setPackRun({ id, index });
        setPacksOpen(false);
        setTool('pen');
    };

    const stepPack = async (direction: -1 | 1) => {
        if (!packRun) return;
        const pack = packs.find((item) => item.id === packRun.id);
        if (!pack) return;
        const next = packRun.index + direction;
        if (next < 0 || next >= pack.boardIds.length) { setPackRun(null); return; }
        const doc = await storage.load(pack.boardIds[next]);
        if (!doc) return;
        setStore(new BoardStore(doc));
        setPackRun({ id: packRun.id, index: next });
    };

    const openVersions = () => {
        if (!store) return;
        setVersionsOpen(true);
        void storage.listVersions(store.doc.id).then(setVersions);
    };

    const restoreVersion = async (id: string) => {
        if (!store) return;
        const doc = await storage.loadVersion(id);
        if (!doc) return;
        // Keep the board's identity so the restore replaces this board rather than making a new one.
        const restored = { ...doc, id: store.doc.id, name: store.doc.name };
        setStore(new BoardStore(restored));
        setVersionsOpen(false);
        setFlash('Restored the board from that version.');
        setVersion((value) => value + 1);
    };

    const pickPdf = () => {
        setCreateOpen(false);
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/pdf';
        input.onchange = () => {
            const file = input.files?.[0];
            if (!file || !store) return;
            setPdfBusy(true);
            void pdfToObjects(file)
                .then((objects) => {
                    if (!objects.length) return;
                    const target = dropPoint(objects);
                    store.addObjects(placeObjects(objects, target.x, target.y));
                    setTool('select');
                })
                .finally(() => setPdfBusy(false));
        };
        input.click();
    };

    const addQuiz = () => {
        if (!store) return;
        const spot = freeSpot(300, 200);
        store.addObject({
            id: crypto.randomUUID(), kind: 'quiz',
            x: spot.x, y: spot.y, w: 300, h: 200,
            question: 'Question', answer: 'Answer', revealed: false,
            color: '#f2f6fb', createdAt: Date.now(),
        } as Obj);
        setTool('select');
        setCreateOpen(false);
    };

    const addBadge = () => {
        if (!store) return;
        const spot = freeSpot(36, 36);
        store.addObject({
            id: crypto.randomUUID(), kind: 'badge',
            x: spot.x + 18, y: spot.y + 18, size: 36, color: '#0f6cbd', createdAt: Date.now(),
        });
        setTool('select');
        setCreateOpen(false);
    };

    const addShape = (name: ShapeName = 'rect') => {
        if (!store) return;
        setPendingShape(name);
        setTool('select');
        setCreateOpen(false);
        setShapesOpen(false);
    };

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
            if (presenting) {
                if (event.code === 'Space' || event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === 'Enter') {
                    event.preventDefault();
                    revealNext();
                    return;
                }
                if (event.key === 'Escape') { setPresenting(false); return; }
            }
            if (event.altKey) {
                const key = event.key.toLowerCase();
                if (key === 's') setTool('select');
                if (key === 'w') { setTool('pen'); setInkOpen(true); }
                if (key === 'x') { setTool('eraser'); setInkOpen(true); }
                if (key === 'h') { setTool('highlighter'); setInkOpen(true); }
                if (key === 'l') { setTool('laser'); setInkOpen(true); }
                if (key === 'q') setTool('lasso');
                if (key === 'r') setRulerOn((on) => !on);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [presenting, store]);

    if (!store) {
        return <BoardGallery
            boards={boards}
            onCreate={() => void startNew()}
            onOpen={(id) => void openBoard(id)}
            onDelete={(id) => void removeBoard(id)}
            onDuplicate={(id) => void duplicateBoard(id)}
            onRename={(id, name) => void renameBoard(id, name)}
        />;
    }

    return <div className="wb-app">
        <TooltipLayer />
        <TopBar
            name={store.doc.name}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            background={store.doc.background.kind}
            onRename={(name) => store.setName(name)}
            onUndo={() => store.undo()}
            onRedo={() => store.redo()}
            onHome={goHome}
            onBackground={(kind) => store.setBackground(kind)}
            onExport={() => exportBoardPng(store.doc, store.doc.name + '.png')}
            onCopyImage={() => { void copyBoardImage(); }}
            onVersions={openVersions}
            onPacks={() => { setPacksOpen(true); void packStore.list().then(setPacks); }}
            onReadAloud={toggleReadAloud}
            readingAloud={readingAloud}
            onExportPdf={() => exportBoardPdf(store.doc, store.doc.name + '.pdf')}
            onPrint={() => { void printBoard(); }}
            onSearch={() => setSearchOpen(true)}
            onLesson={() => { void openLesson(); }}
            onExportTransparent={() => exportBoardPng(store.doc, store.doc.name + '-transparent.png', true)}
            onExportSvg={() => exportBoardSvg(store.doc, store.doc.name + '.svg')}
            onTour={() => setTourOpen(true)}
            presenting={presenting}
            onPresent={() => { if (presenting) setPresenting(false); else startPresenting(); }}
            recording={recording}
            onRecord={() => { void toggleRecording(); }}
            onRecordings={() => setRecordingsOpen(true)}
        />
        <div className="wb-body">
            <CanvasStage
                store={store}
                tool={tool}
                color={color}
                size={size}
                rulerOn={rulerOn}
                pendingShape={pendingShape}
                onShapePlaced={() => setPendingShape(null)}
                presenting={presenting}
                onEditEquation={editEquation}
                onPenSeen={() => setPenSeen(true)}
            />
            <LeftRail
                tool={tool}
                createOpen={createOpen}
                onSelect={() => setTool('select')}
                onLasso={() => setTool('lasso')}
                onInk={() => { setTool('pen'); setInkOpen((open) => !open); }}
                onToggleCreate={() => setCreateOpen((open) => !open)}
            />
            {createOpen && <CreatePanel
                onNotes={() => { setCreateOpen(false); setNotesOpen(true); }}
                onStep={addBadge}
                onQuiz={addQuiz}
                onText={addText}
                onShape={() => { setCreateOpen(false); setShapesOpen(true); }}
                onImage={pickImage}
                onReactions={() => { setCreateOpen(false); setReactionsOpen(true); }}
                onEquation={() => { setCreateOpen(false); setEditingEquation(null); setEquationOpen(true); }}
                onRuler={() => { setCreateOpen(false); setRulerOn((on) => !on); }}
                onTemplates={() => { setCreateOpen(false); setTemplatesOpen(true); }}
                onDocument={pickPdf}
                onClose={() => setCreateOpen(false)}
            />}
            {notesOpen && <NotesPanel
                color={noteColor}
                onColor={setNoteColor}
                onNote={addNote}
                onGrid={addNoteGrid}
                onClose={() => setNotesOpen(false)}
            />}
            {shapesOpen && <ShapePanel onPick={(name) => addShape(name)} onClose={() => setShapesOpen(false)} />}
            {reactionsOpen && <ReactionPicker onPick={addReaction} onClose={() => setReactionsOpen(false)} />}
            {templatesOpen && <TemplatePanel
                onPick={insertTemplate}
                custom={customTemplates.map((template) => ({ id: template.id, name: template.name, createdAt: template.createdAt, count: template.objects.length }))}
                onPickCustom={insertCustomTemplate}
                onDeleteCustom={deleteCustomTemplate}
                onSaveCurrent={saveBoardAsTemplate}
                onClose={() => setTemplatesOpen(false)}
            />}
            {tourOpen && <Tour onClose={() => setTourOpen(false)} />}
            {justRecorded && <RecordingModal recording={justRecorded} onClose={() => setJustRecorded(null)} />}
            {recordingsOpen && <RecordingsPanel onClose={() => setRecordingsOpen(false)} />}
            {packsOpen && <PackPanel
                boards={boards.map((board) => ({ id: board.id, name: board.name }))}
                packs={packs}
                onSave={savePack}
                onDelete={(id) => { void packStore.remove(id).then(refresh); }}
                onPresent={(id) => { void presentPack(id); }}
                onClose={() => setPacksOpen(false)}
            />}
            {packRun && (() => {
                const pack = packs.find((item) => item.id === packRun.id);
                if (!pack) return null;
                return <div className="wb-pack-run">
                    <span className="wb-pack-run-name">{pack.name}</span>
                    <span className="wb-pack-run-count">{packRun.index + 1} / {pack.boardIds.length}</span>
                    <button type="button" onClick={() => { void stepPack(-1); }} disabled={packRun.index === 0}>◀ Back</button>
                    <button type="button" onClick={() => { void stepPack(1); }} disabled={packRun.index === pack.boardIds.length - 1}>Next ▶</button>
                    <button type="button" onClick={() => setPackRun(null)}>Exit lesson</button>
                </div>;
            })()}
            {versionsOpen && <VersionPanel
                versions={versions.map((version) => ({ id: version.id, savedAt: version.savedAt, name: version.name, objects: version.doc.objects.length }))}
                onRestore={(id) => { void restoreVersion(id); }}
                onClose={() => setVersionsOpen(false)}
            />}
            {equationOpen && <EquationPanel
                editing={Boolean(editingEquation)}
                initialLatex={editingEquation?.latex}
                initialFontSize={editingEquation?.fontSize}
                onInsert={insertEquation}
                onClose={() => { setEquationOpen(false); setEditingEquation(null); }}
            />}
            {inkOpen && <InkToolbar
                tool={tool}
                color={color}
                size={size}
                onTool={(next) => { setTool(next); setInkOpen(true); }}
                onColor={setColor}
                onSize={setSize}
                onClose={() => { setInkOpen(false); setTool('select'); }}
            />}
            <BoardTimer large={presenting} />
            {recording && <div className="wb-recording-hud">
                <span className="wb-rec-dot" />
                <span>Recording {Math.floor(recordSeconds / 60)}:{String(Math.floor(recordSeconds % 60)).padStart(2, '0')}</span>
                <button type="button" onClick={() => { void toggleRecording(); }}>Stop</button>
            </div>}
            {presenting && <div className="wb-present-hud">
                <button type="button" className="wb-present-reveal" onClick={revealNext} disabled={hiddenCount === 0}>Reveal next</button>
                <span>{hiddenCount} left</span>
                <button type="button" onClick={resetReveal} disabled={!stagedRef.current.length}>Reset</button>
                <button type="button" onClick={() => setPresenting(false)}>Exit</button>
            </div>}
            {lessonOpen && <LessonPanel
                status={lessonStatus}
                busy={lessonBusy}
                result={lessonResult}
                onClose={() => setLessonOpen(false)}
                onInstall={() => { void downloadLessonModel(); }}
                onGenerate={() => { void writeLesson(); }}
            />}
            {searchOpen && <SearchPanel
                status={searchStatus}
                onClose={() => setSearchOpen(false)}
                onSearch={searchBoards}
                onPick={(hit) => { void openSearchHit(hit); }}
            />}
            {flash && <div className="wb-toast" role="status">{flash}</div>}
            {pdfBusy && <div className="wb-hint">Reading the PDF…</div>}
            {!penSeen && <div className="wb-hint">Draw with the pen. Pressure changes the line width.</div>}
        </div>
    </div>;
}
