import { BadgeObj, BoardDoc, EquationObj, ImageObj, NoteObj, Obj, QuizObj, ReactionObj, ShapeObj, TextObj } from '../model/types';
import { Camera } from './camera';
import { outlinePath, strokeOutline } from './ink';
import { objectBounds, traceShape } from './geometry';
import { boardToScreen } from './camera';
import { drawReaction } from './reactions';
import { equationImage } from './equation';

const UI_FONT = '"Segoe UI", "Segoe UI Variable", system-ui, sans-serif';

const imageCache = new Map<string, HTMLImageElement>();
let onImageLoad: (() => void) | null = null;

let findQuery = '';

/** The find bar sets this so every match on the board is marked where it sits in the text. */
export function setFindQuery(query: string): void {
    findQuery = query.trim().toLowerCase();
}

export function findQueryKey(): string {
    return findQuery;
}

export function setOnImageLoad(listener: () => void): void {
    onImageLoad = listener;
}

function getImage(src: string): HTMLImageElement | null {
    let image = imageCache.get(src);
    if (!image) {
        image = new Image();
        image.onload = () => onImageLoad?.();
        image.src = src;
        imageCache.set(src, image);
    }
    return image.complete && image.naturalWidth > 0 ? image : null;
}

function drawImage(ctx: CanvasRenderingContext2D, object: ImageObj): void {
    const image = getImage(object.src);
    if (!image) {
        ctx.save();
        ctx.fillStyle = '#f2f1f0';
        ctx.fillRect(object.x, object.y, object.w, object.h);
        ctx.restore();
        return;
    }
    ctx.drawImage(image, object.x, object.y, object.w, object.h);
}
const NOTE_FONT = '400 14px ' + UI_FONT;

function drawBackground(ctx: CanvasRenderingContext2D, doc: BoardDoc, camera: Camera, width: number, height: number): void {
    const { kind, color } = doc.background;
    if (kind === 'none') return;
    const spacing = 24 * camera.zoom;
    if (spacing < 6) return;
    const offsetX = camera.x % spacing;
    const offsetY = camera.y % spacing;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    if (kind === 'dot') {
        const radius = Math.max(0.7, 1.1 * camera.zoom);
        for (let x = offsetX; x < width; x += spacing) {
            for (let y = offsetY; y < height; y += spacing) {
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else {
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.55;
        for (let x = offsetX; x < width; x += spacing) {
            ctx.beginPath();
            ctx.moveTo(Math.round(x) + 0.5, 0);
            ctx.lineTo(Math.round(x) + 0.5, height);
            ctx.stroke();
        }
        if (kind === 'grid') {
            for (let y = offsetY; y < height; y += spacing) {
                ctx.beginPath();
                ctx.moveTo(0, Math.round(y) + 0.5);
                ctx.lineTo(width, Math.round(y) + 0.5);
                ctx.stroke();
            }
        }
    }
    ctx.restore();
}

function drawNote(ctx: CanvasRenderingContext2D, note: NoteObj): void {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.14)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = note.color;
    ctx.beginPath();
    ctx.roundRect(note.x, note.y, note.w, note.h, 4);
    ctx.fill();
    ctx.restore();

    ctx.save();
    // Notes shrink their text to fit instead of cutting it off, the way a sticky note behaves.
    const padding = 12;
    const maxWidth = note.w - padding * 2;
    const maxHeight = note.h - padding * 2;
    const wrapNote = (size: number): string[] => {
        ctx.font = `${size}px ${NOTE_FONT}`;
        const lines: string[] = [];
        for (const paragraph of note.text.split('\n')) {
            if (!paragraph.trim()) { lines.push(''); continue; }
            let line = '';
            for (const word of paragraph.split(/\s+/).filter(Boolean)) {
                const candidate = line ? line + ' ' + word : word;
                if (ctx.measureText(candidate).width > maxWidth && line) {
                    lines.push(line);
                    line = word;
                } else {
                    line = candidate;
                }
            }
            if (line) lines.push(line);
        }
        return lines.length ? lines : [''];
    };
    let size = 14;
    let lines = wrapNote(size);
    while (size > 8 && lines.length * size * 1.35 > maxHeight) {
        size -= 1;
        lines = wrapNote(size);
    }
    const lineHeight = size * 1.35;
    const fit = Math.max(1, Math.floor(maxHeight / lineHeight));
    const clipped = lines.length > fit;
    const shown = clipped ? lines.slice(0, fit) : lines;
    if (clipped) {
        let last = shown[shown.length - 1];
        while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
        shown[shown.length - 1] = last + '…';
    }
    ctx.beginPath();
    ctx.rect(note.x + padding * 0.5, note.y + padding * 0.5, note.w - padding, note.h - padding);
    ctx.clip();
    ctx.fillStyle = '#1b1b1b';
    ctx.font = `${size}px ${NOTE_FONT}`;
    ctx.textBaseline = 'top';
    let y = note.y + padding;
    for (const line of shown) {
        const mark = findQuery ? line.toLowerCase().indexOf(findQuery) : -1;
        if (mark >= 0) {
            const before = ctx.measureText(line.slice(0, mark)).width;
            const width = ctx.measureText(line.slice(mark, mark + findQuery.length)).width;
            ctx.save();
            ctx.fillStyle = 'rgba(255, 214, 10, 0.55)';
            ctx.fillRect(note.x + padding + before, y - 1, width, size * 1.2);
            ctx.restore();
            ctx.fillStyle = '#1b1b1b';
        }
        ctx.fillText(line, note.x + padding, y);
        y += lineHeight;
    }
    ctx.restore();
}

export function textFont(text: { fontSize: number; bold?: boolean; italic?: boolean }): string {
    return `${text.italic ? 'italic ' : ''}${text.bold ? '600 ' : ''}${text.fontSize}px ${UI_FONT}`;
}

/** Wraps text into lines at a given width; `start` marks the first line of a paragraph. */
export function wrapText(ctx: CanvasRenderingContext2D, text: TextObj): { text: string; start: boolean }[] {
    ctx.save();
    ctx.font = textFont(text);
    const bullet = '\u2022  ';
    const indent = text.bullet ? ctx.measureText(bullet).width : 0;
    const lines: { text: string; start: boolean }[] = [];
    for (const paragraph of text.text.split('\n')) {
        if (!paragraph.trim()) { lines.push({ text: '', start: true }); continue; }
        const words = paragraph.split(/\s+/).filter(Boolean);
        let line = '';
        let start = true;
        for (const word of words) {
            const candidate = line ? line + ' ' + word : word;
            if (ctx.measureText(candidate).width > text.w - indent && line) {
                lines.push({ text: line, start });
                line = word;
                start = false;
            } else {
                line = candidate;
            }
        }
        if (line) lines.push({ text: line, start });
    }
    ctx.restore();
    return lines.length ? lines : [{ text: '', start: true }];
}

/** Height a text box needs for its wrapped content. */
export function measureTextHeight(text: TextObj): number {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return text.fontSize * 1.5;
    return Math.max(1, wrapText(ctx, text).length) * text.fontSize * 1.4 + text.fontSize * 0.2;
}

function drawText(ctx: CanvasRenderingContext2D, text: TextObj): void {
    ctx.save();
    ctx.fillStyle = text.color;
    ctx.font = textFont(text);
    ctx.textBaseline = 'top';
    const lines = wrapText(ctx, text);
    const bullet = '\u2022  ';
    const indent = text.bullet ? ctx.measureText(bullet).width : 0;
    const align = text.align ?? 'left';
    let y = text.y;
    for (const line of lines) {
        const width = ctx.measureText(line.text).width;
        const offset = align === 'center' ? (text.w - indent - width) / 2 : align === 'right' ? text.w - indent - width : 0;
        if (text.bullet && line.start) ctx.fillText(bullet, text.x, y);
        const lineLeft = text.x + indent + Math.max(0, offset);
        const mark = findQuery ? line.text.toLowerCase().indexOf(findQuery) : -1;
        if (mark >= 0) {
            const before = ctx.measureText(line.text.slice(0, mark)).width;
            const width = ctx.measureText(line.text.slice(mark, mark + findQuery.length)).width;
            ctx.save();
            ctx.fillStyle = 'rgba(255, 214, 10, 0.55)';
            ctx.fillRect(lineLeft + before, y - 1, width, text.fontSize * 1.2);
            ctx.restore();
            ctx.fillStyle = text.color;
        }
        ctx.fillText(line.text, lineLeft, y);
        y += text.fontSize * 1.4;
    }
    ctx.restore();
}

function arrowHead(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number, width: number): void {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const length = Math.max(10, width * 3.4);
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - Math.cos(angle - Math.PI / 7) * length, toY - Math.sin(angle - Math.PI / 7) * length);
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - Math.cos(angle + Math.PI / 7) * length, toY - Math.sin(angle + Math.PI / 7) * length);
    ctx.stroke();
}


/** Badges number themselves by reading order, so dragging one renumbers the whole set. */
const BADGE_ROW = 90;

export function badgeNumber(badge: BadgeObj): number {
    const all = badgeOrder;
    const index = all.findIndex((item) => item.id === badge.id);
    return index >= 0 ? index + 1 : 1;
}

let badgeOrder: BadgeObj[] = [];

/** drawBoard sets the order once per frame so every badge agrees on its number. */
export function setBadgeOrder(objects: Obj[]): void {
    badgeOrder = objects
        .filter((object): object is BadgeObj => object.kind === 'badge')
        .slice()
        .sort((a, b) => (Math.abs(a.y - b.y) > BADGE_ROW ? a.y - b.y : a.x - b.x));
}

function drawBadge(ctx: CanvasRenderingContext2D, badge: BadgeObj, number: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(badge.x, badge.y, badge.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = badge.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.round(badge.size * 0.52)}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), badge.x, badge.y + 1);
    ctx.restore();
}

const QUIZ_FOOTER = 34;

/** Wraps a plain string inside a width, at a given font. */
function wrapLines(ctx: CanvasRenderingContext2D, value: string, width: number): string[] {
    const lines: string[] = [];
    for (const paragraph of value.split('\n')) {
        if (!paragraph.trim()) { lines.push(''); continue; }
        let line = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            const candidate = line ? line + ' ' + word : word;
            if (ctx.measureText(candidate).width > width && line) { lines.push(line); line = word; } else { line = candidate; }
        }
        if (line) lines.push(line);
    }
    return lines;
}

function drawQuiz(ctx: CanvasRenderingContext2D, quiz: QuizObj): void {
    const radius = 10;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(quiz.x, quiz.y, quiz.w, quiz.h, radius);
    ctx.fillStyle = quiz.revealed ? '#ffffff' : quiz.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = quiz.revealed ? '#0f6cbd' : 'rgba(0, 0, 0, 0.12)';
    ctx.stroke();
    ctx.clip();

    const padding = 14;
    const width = quiz.w - padding * 2;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1b1b1b';
    ctx.font = `600 16px ${UI_FONT}`;
    let y = quiz.y + padding;
    for (const line of wrapLines(ctx, quiz.question || 'Question', width)) {
        if (y > quiz.y + quiz.h - QUIZ_FOOTER - 18) break;
        ctx.fillText(line, quiz.x + padding, y);
        y += 22;
    }
    if (quiz.revealed) {
        y += 6;
        ctx.font = `15px ${UI_FONT}`;
        ctx.fillStyle = '#0b5a3c';
        for (const line of wrapLines(ctx, quiz.answer || 'Answer', width)) {
            if (y > quiz.y + quiz.h - QUIZ_FOOTER - 16) break;
            ctx.fillText(line, quiz.x + padding, y);
            y += 21;
        }
    }

    // footer strip: clicking it flips the card
    ctx.fillStyle = quiz.revealed ? 'rgba(15, 108, 189, 0.12)' : 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(quiz.x, quiz.y + quiz.h - QUIZ_FOOTER, quiz.w, QUIZ_FOOTER);
    ctx.fillStyle = quiz.revealed ? '#0f6cbd' : '#4a4a4a';
    ctx.font = `600 13px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(quiz.revealed ? 'Hide answer' : 'Show answer', quiz.x + quiz.w / 2, quiz.y + quiz.h - QUIZ_FOOTER / 2 + 1);
    ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeObj): void {
    ctx.save();
    ctx.lineWidth = shape.lineWidth;
    ctx.strokeStyle = shape.stroke;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const path = new Path2D();
    traceShape(path, shape);
    if (shape.fill && shape.shape !== 'line' && shape.shape !== 'arrow' && shape.shape !== 'doubleArrow') {
        ctx.fillStyle = shape.fill;
        ctx.fill(path);
    }
    ctx.stroke(path);
    if (shape.shape === 'arrow' || shape.shape === 'doubleArrow') {
        arrowHead(ctx, shape.x, shape.y, shape.x + shape.w, shape.y + shape.h, shape.lineWidth);
    }
    if (shape.shape === 'doubleArrow') {
        arrowHead(ctx, shape.x + shape.w, shape.y + shape.h, shape.x, shape.y, shape.lineWidth);
    }
    ctx.restore();
}

function drawEquation(ctx: CanvasRenderingContext2D, equation: EquationObj): void {
    const image = equationImage(equation.latex, equation.fontSize, equation.color);
    if (image) {
        ctx.drawImage(image, equation.x, equation.y, equation.w, equation.h);
        return;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(equation.x, equation.y, equation.w, equation.h);
    ctx.strokeStyle = '#c8c6c4';
    ctx.strokeRect(equation.x, equation.y, equation.w, equation.h);
    ctx.fillStyle = equation.color;
    ctx.font = `${equation.fontSize}px "Cambria Math", serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(equation.latex, equation.x + 6, equation.y + equation.h / 2, equation.w - 12);
    ctx.restore();
}

function drawObject(ctx: CanvasRenderingContext2D, obj: Obj): void {
    const rotation = obj.kind === 'ink' ? 0 : obj.rotation ?? 0;
    if (rotation) {
        const box = objectBounds(obj);
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotation);
        ctx.translate(-cx, -cy);
        drawObjectBody(ctx, obj);
        if (obj.audioId && !obj.hidden) drawVoiceBadge(ctx, obj);
        ctx.restore();
        return;
    }
    drawObjectBody(ctx, obj);
    if (obj.audioId && !obj.hidden) drawVoiceBadge(ctx, obj);
}

/** Small speaker badge in the corner of any object that carries a voice note. */
export const VOICE_BADGE = 22;

export function voiceBadgeCentre(object: Obj): { x: number; y: number } {
    const box = objectBounds(object);
    return { x: box.x + box.w - VOICE_BADGE / 2 - 4, y: box.y + VOICE_BADGE / 2 + 4 };
}

function drawVoiceBadge(ctx: CanvasRenderingContext2D, object: Obj): void {
    const centre = voiceBadgeCentre(object);
    const radius = VOICE_BADGE / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0f6cbd';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // speaker cone plus two sound arcs
    ctx.beginPath();
    ctx.moveTo(centre.x - 5, centre.y - 2);
    ctx.lineTo(centre.x - 2, centre.y - 2);
    ctx.lineTo(centre.x + 2, centre.y - 5.5);
    ctx.lineTo(centre.x + 2, centre.y + 5.5);
    ctx.lineTo(centre.x - 2, centre.y + 2);
    ctx.lineTo(centre.x - 5, centre.y + 2);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(centre.x + 2.5, centre.y, 5, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
}

function drawObjectBody(ctx: CanvasRenderingContext2D, obj: Obj): void {
    switch (obj.kind) {
        case 'ink': {
            ctx.save();
            if (obj.tool === 'highlighter') {
                ctx.globalAlpha = 0.32;
                ctx.globalCompositeOperation = 'multiply';
            }
            ctx.fillStyle = obj.color;
            ctx.fill(outlinePath(strokeOutline(obj.points, obj.size, obj.tool, obj.pressure)));
            ctx.restore();
            break;
        }
        case 'note':
            drawNote(ctx, obj);
            break;
        case 'text':
            drawText(ctx, obj);
            break;
        case 'shape':
            drawShape(ctx, obj);
            break;
        case 'image':
            drawImage(ctx, obj);
            break;
        case 'badge':
            drawBadge(ctx, obj as BadgeObj, badgeNumber(obj as BadgeObj));
            break;
        case 'quiz':
            drawQuiz(ctx, obj as QuizObj);
            break;
        case 'reaction':
            drawReaction(ctx, (obj as ReactionObj).reaction, obj.x, obj.y, obj.size);
            break;
        case 'equation':
            drawEquation(ctx, obj as EquationObj);
            break;
    }
}

/** Draws the whole board, in screen pixels, with the camera applied. */
export function drawBoard(ctx: CanvasRenderingContext2D, doc: BoardDoc, camera: Camera, width: number, height: number, options?: { hideHidden?: boolean }): void {
    setBadgeOrder(doc.objects);
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    drawBackground(ctx, doc, camera, width, height);
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);
    for (const obj of doc.objects) {
        if (obj.hidden) {
            if (options?.hideHidden) continue;
            ctx.globalAlpha = 0.16;
            drawObject(ctx, obj);
            ctx.globalAlpha = 1;
            continue;
        }
        drawObject(ctx, obj);
    }
    ctx.restore();
}

/** Draws one object on top of the cached board, used for the stroke still under the pen. */
export function drawOverlayObject(ctx: CanvasRenderingContext2D, obj: Obj, camera: Camera): void {
    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);
    drawObject(ctx, obj);
    ctx.restore();
}

export function drawSelection(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, camera: Camera, rotation = 0): void {
    ctx.save();
    ctx.strokeStyle = '#0f6cbd';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    if (rotation) {
        const centre = boardToScreen(camera, box.x + box.w / 2, box.y + box.h / 2);
        ctx.translate(centre.x, centre.y);
        ctx.rotate(rotation);
        ctx.strokeRect((-box.w / 2) * camera.zoom, (-box.h / 2) * camera.zoom, box.w * camera.zoom, box.h * camera.zoom);
    } else {
        ctx.strokeRect(box.x * camera.zoom + camera.x, box.y * camera.zoom + camera.y, box.w * camera.zoom, box.h * camera.zoom);
    }
    ctx.restore();
}
