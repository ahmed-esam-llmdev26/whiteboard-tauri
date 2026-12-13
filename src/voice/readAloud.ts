import { Obj } from '../model/types';

/** The words on the board, in reading order, skipping anything hidden. */
export function boardScript(objects: Obj[]): string[] {
    const spoken = objects.filter((object) => !object.hidden);
    const ordered = spoken.slice().sort((a, b) => {
        const boxA = orderKey(a);
        const boxB = orderKey(b);
        return Math.abs(boxA.y - boxB.y) > 80 ? boxA.y - boxB.y : boxA.x - boxB.x;
    });
    const lines: string[] = [];
    for (const object of ordered) {
        if (object.kind === 'note' && object.text.trim()) lines.push(object.text.trim());
        else if (object.kind === 'text' && object.text.trim()) lines.push(object.text.trim());
        else if (object.kind === 'quiz') {
            lines.push('Question: ' + (object.question || '').trim());
            if (object.revealed && object.answer.trim()) lines.push('Answer: ' + object.answer.trim());
        }
    }
    return lines;
}

function orderKey(object: Obj): { x: number; y: number } {
    if (object.kind === 'ink' && object.points.length) return { x: object.points[0].x, y: object.points[0].y };
    if (object.kind === 'badge') return { x: object.x, y: object.y };
    if ('x' in object && 'y' in object) return { x: object.x, y: object.y };
    return { x: 0, y: 0 };
}

let speaking = false;

export function isSpeaking(): boolean {
    return speaking;
}

/** Reads the board with the voices the system already has. Nothing is downloaded. */
export function readBoard(objects: Obj[], onDone: () => void): void {
    const lines = boardScript(objects);
    if (!lines.length || typeof window.speechSynthesis === 'undefined') { onDone(); return; }
    window.speechSynthesis.cancel();
    speaking = true;
    const language = document.documentElement.lang || navigator.language || 'en';
    lines.forEach((line, index) => {
        const utterance = new SpeechSynthesisUtterance(line);
        utterance.lang = language;
        utterance.rate = 1;
        if (index === lines.length - 1) utterance.onend = () => { speaking = false; onDone(); };
        window.speechSynthesis.speak(utterance);
    });
}

export function stopReading(): void {
    speaking = false;
    if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel();
}
