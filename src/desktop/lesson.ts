/** The local lesson model, through the Tauri shell.
 *
 * In a plain browser tab there is no model, so every call says so and the caller
 * falls back to the extractive lesson. Nothing here throws.
 */

export type LessonModelStatus = {
    installed: boolean;
    ready: boolean;
    bytes: number;
    expectedBytes: number;
    modelPath: string;
    runner?: string;
};

export type LessonRunResult = { ok: boolean; output?: string; reason?: string; seconds?: number };

const EXPECTED_BYTES = 1_561_318_368;

type TauriGlobal = {
    core?: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> };
};

function invokeFn() {
    return (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__?.core?.invoke;
}

export function lessonBridgeAvailable(): boolean {
    return Boolean(invokeFn());
}

export const BROWSER_STATUS: LessonModelStatus = {
    installed: false,
    ready: false,
    bytes: 0,
    expectedBytes: EXPECTED_BYTES,
    modelPath: '',
};

export async function lessonModelStatus(): Promise<LessonModelStatus> {
    const invoke = invokeFn();
    if (!invoke) return BROWSER_STATUS;
    try {
        return await invoke<LessonModelStatus>('lesson_model_status');
    } catch {
        return BROWSER_STATUS;
    }
}

/** Downloads the runner and the model once. Minutes, not seconds. */
export async function installLessonModel(): Promise<LessonModelStatus> {
    const invoke = invokeFn();
    if (!invoke) return BROWSER_STATUS;
    return invoke<LessonModelStatus>('install_lesson_model');
}

export async function runLessonModel(prompt: string): Promise<LessonRunResult> {
    const invoke = invokeFn();
    if (!invoke) return { ok: false, reason: 'the model runs in the desktop app' };
    try {
        return await invoke<LessonRunResult>('generate_lesson', { prompt });
    } catch (error) {
        return { ok: false, reason: String((error as Error)?.message ?? error) };
    }
}
