/** Handwriting recognition bridge.
 *
 * In the packaged desktop app the main process answers with Windows Ink (the
 * recogniser that ships with Windows, so nothing is downloaded and it works
 * offline). In a plain browser there is no bridge and the call resolves to
 * null, which the caller treats as "leave the ink alone".
 */

import { InkStroke } from '../model/types';
import { recognizeInk as askShell } from './bridge';

export type InkPayload = {
    /** one entry per stroke; each point is [x, y] in board units */
    strokes: number[][][];
};

export { isDesktop } from './bridge';

export type RecognizeResult =
    | { status: 'text'; text: string }
    | { status: 'unavailable'; reason: string }
    | { status: 'empty'; reason: string };

/** Sends the strokes to Windows Ink. Never throws. */
export async function recognizeInk(strokes: InkStroke[]): Promise<RecognizeResult> {
    const payload: InkPayload = {
        strokes: strokes.map((stroke) => stroke.points.map((point) => [point.x, point.y])),
    };

    let reply: { ok: boolean; text?: string; reason?: string };
    try {
        reply = await askShell(payload);
    } catch (error) {
        return { status: 'unavailable', reason: String((error as Error)?.message ?? error) };
    }

    if (!reply?.ok) return { status: 'unavailable', reason: reply?.reason || 'recogniser failed' };
    const text = (reply.text ?? '').trim();
    if (!text) return { status: 'empty', reason: 'nothing recognised' };
    return { status: 'text', text };
}

const NOTICE_KEY = 'wb.inkTextNoticeShown';

/** True the first time it is asked in this profile; records that it was shown. */
export function takeInkTextNotice(): boolean {
    try {
        if (localStorage.getItem(NOTICE_KEY)) return false;
        localStorage.setItem(NOTICE_KEY, '1');
        return true;
    } catch {
        return true;
    }
}
