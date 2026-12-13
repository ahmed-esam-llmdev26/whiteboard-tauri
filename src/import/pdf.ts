import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ImageObj } from '../model/types';

GlobalWorkerOptions.workerSrc = workerUrl;

let prepared: Promise<unknown> | null = null;

/**
 * Inside the packaged desktop app the page runs from file://, where a module worker cannot start.
 * Loading the worker script into the page lets pdf.js run it on the main thread instead.
 */
function prepareWorker(): Promise<unknown> {
    if (!prepared) {
        prepared = window.location.protocol === 'file:'
            ? import('pdfjs-dist/build/pdf.worker.min.mjs')
            : Promise.resolve();
    }
    return prepared;
}

const MAX_PAGES = 8;
const PAGE_WIDTH = 520;
const GAP = 24;

/** Rasterises the first pages of a PDF and returns them as image objects stacked in a column. */
export async function pdfToObjects(file: File, x = 0, y = 0): Promise<ImageObj[]> {
    await prepareWorker();
    const data = new Uint8Array(await file.arrayBuffer());
    const task = getDocument({ data });
    const pdf = await task.promise;
    const objects: ImageObj[] = [];
    let offsetY = y;
    const count = Math.min(pdf.numPages, MAX_PAGES);
    for (let index = 1; index <= count; index += 1) {
        const page = await pdf.getPage(index);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2.5, PAGE_WIDTH / base.width);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const width = base.width * Math.min(1, PAGE_WIDTH / base.width);
        const height = base.height * Math.min(1, PAGE_WIDTH / base.width);
        objects.push({
            id: crypto.randomUUID(),
            kind: 'image',
            src: canvas.toDataURL('image/jpeg', 0.9),
            x: x - width / 2,
            y: offsetY,
            w: width,
            h: height,
            createdAt: Date.now(),
        });
        offsetY += height + GAP;
    }
    await task.destroy();
    return objects;
}
