import { saveBlob } from '../desktop/bridge';
import { BoardDoc } from '../model/types';
import { contentBounds } from '../canvas/geometry';
import { drawBoard } from '../canvas/renderer';

const SCALE = 2;
const MARGIN = 48;
/** CSS pixels are 1/96 inch and PDF points are 1/72 inch. */
const PX_TO_PT = 0.75;

function latin1(text: string): Uint8Array {
    const bytes = new Uint8Array(text.length);
    for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index) & 0xff;
    return bytes;
}

function concat(parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}

function base64ToBytes(base64: string): Uint8Array {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
}

/**
 * A one page PDF that draws the board image full bleed. Written by hand so the build needs no PDF
 * library: a catalog, a page, one DCTDecode (JPEG) image XObject and a content stream that places it.
 */
export function buildBoardPdf(jpeg: Uint8Array, imageWidth: number, imageHeight: number, pageWidth: number, pageHeight: number): Uint8Array {
    const bodies: Uint8Array[] = [
        latin1('<< /Type /Catalog /Pages 2 0 R >>'),
        latin1('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
        latin1(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
        concat([
            latin1(`<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`),
            jpeg,
            latin1('\nendstream'),
        ]),
    ];
    const content = `q\n${pageWidth.toFixed(2)} 0 0 ${pageHeight.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    bodies.push(concat([latin1(`<< /Length ${content.length} >>\nstream\n`), latin1(content), latin1('endstream')]));

    const chunks: Uint8Array[] = [latin1('%PDF-1.4\n')];
    let length = chunks[0].length;
    const offsets: number[] = [];
    bodies.forEach((body, index) => {
        offsets.push(length);
        const head = latin1(`${index + 1} 0 obj\n`);
        const tail = latin1('\nendobj\n');
        chunks.push(head, body, tail);
        length += head.length + body.length + tail.length;
    });
    let xref = `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) xref += String(offset).padStart(10, '0') + ' 00000 n \n';
    xref += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
    chunks.push(latin1(xref));
    return concat(chunks);
}

/** Renders the board at 2x and saves it as a PDF sized to the content. */
export function exportBoardPdf(doc: BoardDoc, fileName: string): void {
    const bounds = contentBounds(doc.objects) ?? { x: 0, y: 0, w: 1280, h: 720 };
    const width = Math.ceil((bounds.w + MARGIN * 2) * SCALE);
    const height = Math.ceil((bounds.h + MARGIN * 2) * SCALE);
    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const layerCtx = layer.getContext('2d');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!layerCtx || !ctx) return;
    const camera = { x: (MARGIN - bounds.x) * SCALE, y: (MARGIN - bounds.y) * SCALE, zoom: SCALE };
    drawBoard(layerCtx, { ...doc, background: { ...doc.background, kind: 'none' } }, camera, width, height, { hideHidden: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(layer, 0, 0);
    const jpeg = base64ToBytes(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]);
    const pdf = buildBoardPdf(jpeg, width, height, width * PX_TO_PT, height * PX_TO_PT);
    const blob = new Blob([pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer], { type: 'application/pdf' });
    void saveBlob(blob, fileName);
}
