/// <reference types="vite/client" />

declare module 'pdfjs-dist/build/pdf.worker.min.mjs' {
    export const WorkerMessageHandler: unknown;
}

declare module 'virtual:katex-fonts' {
    const fonts: Record<string, string>;
    export default fonts;
}

declare module 'katex' {
    export function renderToString(latex: string, options?: Record<string, unknown>): string;
    const katex: { renderToString: typeof renderToString };
    export default katex;
}
