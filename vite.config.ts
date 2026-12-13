import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serves the KaTeX woff2 files as base64 data URLs. The equation renderer builds a standalone SVG
 * image, and an SVG image cannot reach outside itself for fonts, so they have to be embedded.
 */
function katexFonts(): Plugin {
    const virtualId = 'virtual:katex-fonts';
    const resolved = '\0' + virtualId;
    return {
        name: 'katex-fonts',
        resolveId(id) {
            return id === virtualId ? resolved : null;
        },
        load(id) {
            if (id !== resolved) return null;
            const dir = path.resolve(process.cwd(), 'node_modules/katex/dist/fonts');
            const entries = fs.readdirSync(dir)
                .filter((name) => name.endsWith('.woff2'))
                .map((name) => {
                    const data = fs.readFileSync(path.join(dir, name)).toString('base64');
                    return `${JSON.stringify(name)}: "data:font/woff2;base64,${data}"`;
                });
            return `export default {${entries.join(',')}};`;
        },
    };
}

// base './' keeps the built app loadable from file:// inside the packaged desktop app.
export default defineConfig({
    plugins: [react(), katexFonts()],
    base: './',
    build: { outDir: 'dist', assetsInlineLimit: 0, target: 'chrome110' },
});
