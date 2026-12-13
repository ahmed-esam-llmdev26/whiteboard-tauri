import katex from 'katex';
import katexCss from 'katex/dist/katex.min.css?raw';
import fontData from 'virtual:katex-fonts';

const fonts = fontData as Record<string, string>;
const images = new Map<string, HTMLImageElement>();
let onLoad: (() => void) | null = null;

export function setOnEquationLoad(listener: () => void): void {
    onLoad = listener;
}

/** KaTeX ships its own fonts; an SVG image needs them inline, so the CSS is rewritten to data URLs. */
let css: string | null = null;
function inlinedCss(): string {
    if (css === null) {
        css = katexCss.replace(/url\((['"]?)fonts\/([^)'"]+)\1\)/g, (match: string, _quote: string, file: string) => {
            const data = fonts[file];
            return data ? `url(${data})` : match;
        });
    }
    return css;
}

/** Puts the KaTeX stylesheet in the page once, for the live preview in the equation dialog. */
export function ensureKatexStyles(): void {
    if (document.getElementById('wb-katex-css')) return;
    const style = document.createElement('style');
    style.id = 'wb-katex-css';
    style.textContent = inlinedCss();
    document.head.appendChild(style);
}

function renderHtml(latex: string): string {
    return katex.renderToString(latex, { displayMode: true, throwOnError: false, output: 'html' });
}

export function equationError(latex: string): string | null {
    try {
        katex.renderToString(latex, { displayMode: true, throwOnError: true });
        return null;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

/** Measures the rendered formula so the board object gets the right box. */
export function measureEquation(latex: string, fontSize: number): { w: number; h: number } {
    const host = document.createElement('div');
    host.style.cssText = `position:absolute;left:-99999px;top:0;visibility:hidden;font-size:${fontSize}px;`;
    host.innerHTML = `<style>${displayResetCss}</style>` + renderHtml(latex);
    document.body.appendChild(host);
    const node = (host.querySelector('.katex-display') as HTMLElement | null) ?? (host.lastElementChild as HTMLElement | null);
    const box = node?.getBoundingClientRect();
    document.body.removeChild(host);
    // The formula is drawn from a standalone SVG, whose line metrics differ slightly from the
    // page's, so the box carries a little breathing room and the formula sits centred in it.
    const width = box?.width ?? 120;
    const height = box?.height ?? fontSize * 1.6;
    return { w: Math.ceil(width + 16), h: Math.ceil(height * 1.14 + 18) };
}

/**
 * Rasterises a formula through an SVG image with the KaTeX markup and inlined fonts inside it,
 * so the same picture can be drawn on the canvas, in a PNG export and in a PDF.
 */
/** The formula as a standalone SVG document with the KaTeX fonts embedded. */
const displayResetCss = '.katex-display{margin:0;}';

export function equationSvg(latex: string, fontSize: number, color: string): string {
    const box = measureEquation(latex, fontSize);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}">`
        + '<foreignObject width="100%" height="100%">'
        + `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${box.w}px;height:${box.h}px;font-size:${fontSize}px;line-height:normal;color:${color};padding:6px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;">`
        + `<style>${displayResetCss}${inlinedCss()}</style>`
        + renderHtml(latex)
        + '</div></foreignObject></svg>';
}

export function equationImage(latex: string, fontSize: number, color: string): HTMLImageElement | null {
    const key = `${latex}|${fontSize}|${color}`;
    const cached = images.get(key);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    const svg = equationSvg(latex, fontSize, color);
    const image = new Image();
    image.onload = () => onLoad?.();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    images.set(key, image);
    return image.complete && image.naturalWidth > 0 ? image : null;
}
