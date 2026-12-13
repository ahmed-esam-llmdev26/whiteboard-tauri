import { saveBlob } from '../desktop/bridge';
import { BoardDoc } from '../model/types';
import { contentBounds } from '../canvas/geometry';
import { drawBoard } from '../canvas/renderer';

const PADDING = 48;

/** Renders the board at 2x into a PNG blob, for the clipboard or a download. */
export function boardPngBlob(doc: BoardDoc, transparent = false): Promise<Blob | null> {
    return new Promise((resolve) => {
        const canvas = boardCanvas(doc, transparent);
        if (!canvas) { resolve(null); return; }
        canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
}

function boardCanvas(doc: BoardDoc, transparent: boolean): HTMLCanvasElement | null {
    const bounds = contentBounds(doc.objects) ?? { x: 0, y: 0, w: 1280, h: 720 };
    const scale = 2;
    const width = Math.ceil((bounds.w + PADDING * 2) * scale);
    const height = Math.ceil((bounds.h + PADDING * 2) * scale);
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const layerCtx = layer.getContext('2d');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!layerCtx || !ctx) return null;
    const camera = { x: (PADDING - bounds.x) * scale, y: (PADDING - bounds.y) * scale, zoom: scale };
    drawBoard(layerCtx, { ...doc, background: { ...doc.background, kind: 'none' } }, camera, width, height, { hideHidden: true });
    if (!transparent) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(layer, 0, 0);
    return canvas;
}

/** Renders the board at 2x into a PNG and hands it to the browser as a download. */
export function exportBoardPng(doc: BoardDoc, fileName: string, transparent = false): void {
    const canvas = boardCanvas(doc, transparent);
    if (!canvas) return;
    canvas.toBlob((blob) => {
        if (!blob) return;
        void saveBlob(blob, fileName);
    }, 'image/png');
}

/** Small preview used by the board gallery. */
export function renderThumbnail(doc: BoardDoc, width = 320, height = 200): string {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    const bounds = contentBounds(doc.objects);
    if (bounds) {
        const scale = Math.min(width / (bounds.w + 64), height / (bounds.h + 64));
        const camera = { x: width / 2 - (bounds.x + bounds.w / 2) * scale, y: height / 2 - (bounds.y + bounds.h / 2) * scale, zoom: scale };
        drawBoard(ctx, doc, camera, width, height);
    }
    return canvas.toDataURL('image/png');
}
