import { saveBlob } from '../desktop/bridge';
import { BadgeObj, BoardDoc, EquationObj, ImageObj, InkStroke, NoteObj, Obj, QuizObj, ReactionObj, ShapeObj, TextObj } from '../model/types';
import { contentBounds } from '../canvas/geometry';
import { strokeOutline } from '../canvas/ink';
import { equationSvg } from '../canvas/equation';
import { reactionDataUrl } from '../canvas/reactions';
import { badgeNumber, setBadgeOrder } from '../canvas/renderer';

const PADDING = 32;

function escapeXml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Greedy wrap with an estimated glyph width, because SVG cannot measure text ahead of time. */
function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
    const perChar = fontSize * 0.52;
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const candidate = line ? line + ' ' + word : word;
        if (candidate.length * perChar > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = candidate;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function inkElement(stroke: InkStroke): string {
    const outline = strokeOutline(stroke.points, stroke.size, stroke.tool, stroke.pressure);
    if (!outline.length) return '';
    const path = 'M' + outline.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L') + ' Z';
    const alpha = stroke.tool === 'highlighter' ? ' fill-opacity="0.32"' : '';
    return `<path d="${path}" fill="${stroke.color}"${alpha} />`;
}

function noteElement(note: NoteObj): string {
    const lines = wrapText(note.text, note.w - 24, 14);
    const text = lines.map((line, index) =>
        `<text x="${note.x + 12}" y="${note.y + 12 + 14 + index * 20}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" fill="#1b1b1b">${escapeXml(line)}</text>`).join('');
    return `<rect x="${note.x}" y="${note.y}" width="${note.w}" height="${note.h}" rx="4" fill="${note.color}" />${text}`;
}

function textElement(object: TextObj): string {
    const lines = wrapText(object.text, object.w, object.fontSize);
    return lines.map((line, index) =>
        `<text x="${object.x}" y="${object.y + object.fontSize + index * object.fontSize * 1.4}" font-family="Segoe UI, system-ui, sans-serif" font-size="${object.fontSize}" fill="${object.color}">${escapeXml(line)}</text>`).join('');
}

function shapePath(shape: ShapeObj): string {
    const { x, y, w, h } = shape;
    const left = Math.min(x, x + w);
    const top = Math.min(y, y + h);
    const width = Math.abs(w);
    const height = Math.abs(h);
    const cx = left + width / 2;
    const cy = top + height / 2;
    switch (shape.shape) {
        case 'rect':
            return `M${left},${top} h${width} v${height} h${-width} Z`;
        case 'ellipse':
        case 'circle': {
            const rx = shape.shape === 'circle' ? Math.min(width, height) / 2 : width / 2;
            const ry = shape.shape === 'circle' ? Math.min(width, height) / 2 : height / 2;
            return `M${cx - rx},${cy} a${rx},${ry} 0 1,0 ${rx * 2},0 a${rx},${ry} 0 1,0 ${-rx * 2},0 Z`;
        }
        case 'triangle':
            return `M${cx},${top} L${left + width},${top + height} L${left},${top + height} Z`;
        case 'diamond':
            return `M${cx},${top} L${left + width},${cy} L${cx},${top + height} L${left},${cy} Z`;
        case 'pentagon':
        case 'hexagon': {
            const sides = shape.shape === 'pentagon' ? 5 : 6;
            const points = Array.from({ length: sides }, (_, index) => {
                const angle = -Math.PI / 2 + (index * Math.PI * 2) / sides;
                return `${(cx + Math.cos(angle) * (width / 2)).toFixed(2)},${(cy + Math.sin(angle) * (height / 2)).toFixed(2)}`;
            });
            return `M${points.join(' L')} Z`;
        }
        case 'parallelogram': {
            const skew = width * 0.22;
            return `M${left + skew},${top} L${left + width},${top} L${left + width - skew},${top + height} L${left},${top + height} Z`;
        }
        case 'line':
        case 'arrow':
        case 'doubleArrow':
            return `M${x},${y} L${x + w},${y + h}`;
    }
}

function arrowHeads(shape: ShapeObj): string {
    const length = Math.max(10, shape.lineWidth * 3.4);
    const head = (fromX: number, fromY: number, toX: number, toY: number) => {
        const angle = Math.atan2(toY - fromY, toX - fromX);
        const p1x = toX - Math.cos(angle - Math.PI / 7) * length;
        const p1y = toY - Math.sin(angle - Math.PI / 7) * length;
        const p2x = toX - Math.cos(angle + Math.PI / 7) * length;
        const p2y = toY - Math.sin(angle + Math.PI / 7) * length;
        return `M${p1x.toFixed(2)},${p1y.toFixed(2)} L${toX},${toY} L${p2x.toFixed(2)},${p2y.toFixed(2)}`;
    };
    if (shape.shape === 'arrow') return head(shape.x, shape.y, shape.x + shape.w, shape.y + shape.h);
    if (shape.shape === 'doubleArrow') {
        return head(shape.x, shape.y, shape.x + shape.w, shape.y + shape.h) + ' ' + head(shape.x + shape.w, shape.y + shape.h, shape.x, shape.y);
    }
    return '';
}

function shapeElement(shape: ShapeObj): string {
    const filled = shape.fill && !['line', 'arrow', 'doubleArrow'].includes(shape.shape)
        ? ` fill="${shape.fill}"`
        : ' fill="none"';
    const path = `<path d="${shapePath(shape)}"${filled} stroke="${shape.stroke}" stroke-width="${shape.lineWidth}" stroke-linejoin="round" stroke-linecap="round" />`;
    const heads = arrowHeads(shape);
    return path + (heads ? `<path d="${heads}" fill="none" stroke="${shape.stroke}" stroke-width="${shape.lineWidth}" stroke-linecap="round" />` : '');
}

function imageElement(image: ImageObj): string {
    return `<image x="${image.x}" y="${image.y}" width="${image.w}" height="${image.h}" href="${image.src}" />`;
}

function reactionElement(reaction: ReactionObj): string {
    return `<image x="${reaction.x}" y="${reaction.y}" width="${reaction.size}" height="${reaction.size}" href="${reactionDataUrl(reaction.reaction, 96)}" />`;
}

function equationElement(equation: EquationObj): string {
    const inner = equationSvg(equation.latex, equation.fontSize, equation.color);
    const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(inner);
    return `<image x="${equation.x}" y="${equation.y}" width="${equation.w}" height="${equation.h}" href="${encoded}" />`;
}

function badgeElement(badge: BadgeObj): string {
    const number = badgeNumber(badge);
    const radius = badge.size / 2;
    return `<circle cx="${badge.x}" cy="${badge.y}" r="${radius}" fill="${badge.color}" />`
        + `<text x="${badge.x}" y="${badge.y + badge.size * 0.18}" font-size="${Math.round(badge.size * 0.52)}" font-weight="600" fill="#ffffff" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif">${number}</text>`;
}

function quizElement(quiz: QuizObj): string {
    const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = (quiz.question || 'Question').split('\n');
    const body = lines.map((line, index) => `<text x="${quiz.x + 14}" y="${quiz.y + 30 + index * 22}" font-size="16" font-weight="600" fill="#1b1b1b" font-family="Segoe UI, system-ui, sans-serif">${escape(line)}</text>`).join('');
    const answer = quiz.revealed
        ? (quiz.answer || 'Answer').split('\n').map((line, index) => `<text x="${quiz.x + 14}" y="${quiz.y + 44 + lines.length * 22 + index * 21}" font-size="15" fill="#0b5a3c" font-family="Segoe UI, system-ui, sans-serif">${escape(line)}</text>`).join('')
        : '';
    return `<rect x="${quiz.x}" y="${quiz.y}" width="${quiz.w}" height="${quiz.h}" rx="10" fill="${quiz.revealed ? '#ffffff' : quiz.color}" stroke="rgba(0,0,0,0.12)" stroke-width="2" />${body}${answer}`;
}

function objectElement(object: Obj): string {
    if (object.hidden) return '';
    switch (object.kind) {
        case 'ink': return inkElement(object);
        case 'note': return noteElement(object);
        case 'text': return textElement(object);
        case 'shape': return shapeElement(object);
        case 'image': return imageElement(object);
        case 'reaction': return reactionElement(object);
        case 'equation': return equationElement(object);
        case 'badge': return badgeElement(object);
        case 'quiz': return quizElement(object);
    }
}

/** A real vector export: paths for ink and shapes, text for text, embedded images for the rest. */
export function boardSvg(doc: BoardDoc): string {
    setBadgeOrder(doc.objects);
    const bounds = contentBounds(doc.objects.filter((object) => !object.hidden)) ?? { x: 0, y: 0, w: 800, h: 600 };
    const width = Math.ceil(bounds.w + PADDING * 2);
    const height = Math.ceil(bounds.h + PADDING * 2);
    const body = doc.objects.map(objectElement).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n`
        + `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" `
        + `viewBox="${(bounds.x - PADDING).toFixed(2)} ${(bounds.y - PADDING).toFixed(2)} ${width} ${height}">\n`
        + body + '\n</svg>\n';
}

export function exportBoardSvg(doc: BoardDoc, fileName: string): void {
    const blob = new Blob([boardSvg(doc)], { type: 'image/svg+xml' });
    void saveBlob(blob, fileName);
}
