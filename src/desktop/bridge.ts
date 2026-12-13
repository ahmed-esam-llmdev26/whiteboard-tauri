/** One small API for the two desktop shells (Electron and Tauri).
 *
 * The renderer never talks to Electron or Tauri directly: it asks this module.
 * In a plain browser every call falls back to the browser behaviour, so the
 * same build runs in a tab, in Electron and in Tauri.
 */

export type InkPayload = { strokes: number[][][] };

export type DesktopKind = 'electron' | 'tauri';

type ElectronBridge = {
    recognizeInk?: (payload: InkPayload) => Promise<{ ok: boolean; text?: string; reason?: string }>;
    copyImage?: (dataUrl: string) => Promise<boolean>;
};

type TauriGlobal = {
    core?: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> };
};

function electron(): ElectronBridge | undefined {
    return (window as unknown as { wbDesktop?: ElectronBridge }).wbDesktop;
}

function tauri(): TauriGlobal | undefined {
    const global = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
    return global?.core?.invoke ? global : undefined;
}

export function desktopKind(): DesktopKind | undefined {
    if (electron()?.recognizeInk) return 'electron';
    if (tauri()) return 'tauri';
    return undefined;
}

export function isDesktop(): boolean {
    return desktopKind() !== undefined;
}

/** Windows Ink, through whichever shell is running. Never throws. */
export async function recognizeInk(
    payload: InkPayload,
): Promise<{ ok: boolean; text?: string; reason?: string }> {
    const shell = electron();
    if (shell?.recognizeInk) return shell.recognizeInk(payload);

    const invoke = tauri()?.core?.invoke;
    if (invoke) return invoke<{ ok: boolean; text?: string; reason?: string }>('recognize_ink', { payload });

    return { ok: false, reason: 'no bridge' };
}

/** Puts a PNG data URL on the OS clipboard. Returns false when unsupported. */
export async function copyImage(dataUrl: string): Promise<boolean> {
    const shell = electron();
    if (shell?.copyImage) return shell.copyImage(dataUrl);

    const invoke = tauri()?.core?.invoke;
    if (invoke) return invoke<boolean>('copy_image', { args: { dataUrl } });

    return false;
}

export async function printBoard(): Promise<boolean> {
    const invoke = tauri()?.core?.invoke;
    if (invoke) {
        await invoke('print_window');
        return true;
    }
    window.print();
    return true;
}

function toBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result ?? '');
            const comma = result.indexOf(',');
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(reader.error ?? new Error('could not read the export'));
        reader.readAsDataURL(blob);
    });
}

/** Saves an export. In a shell the user picks the path; in a browser it downloads. */
export async function saveBlob(blob: Blob, fileName: string): Promise<void> {
    const invoke = tauri()?.core?.invoke;
    if (invoke) {
        try {
            await invoke('save_file', { name: fileName, base64Data: await toBase64(blob) });
        } catch {
            /* the user cancelled the dialog, or the write failed */
        }
        return;
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
}
