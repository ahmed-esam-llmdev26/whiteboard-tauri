import { BoardDoc, InkStroke, NoteObj, Point, ShapeObj, TextObj } from '../model/types';

/** Seeds one board with a few objects, so the visual check has real content to look at. */
export function seedDemo(): BoardDoc {
    const now = Date.now();
    const wave: Point[] = [];
    for (let index = 0; index <= 90; index += 1) {
        const t = index / 90;
        wave.push({ x: -420 + t * 840, y: -120 + Math.sin(t * Math.PI * 3) * 70, p: 0.15 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.85 });
    }
    const scribble: Point[] = [];
    for (let index = 0; index <= 60; index += 1) {
        const angle = (index / 60) * Math.PI * 5;
        scribble.push({ x: -260 + Math.cos(angle) * 90, y: 120 + Math.sin(angle) * 60, p: 0.6 });
    }
    const ink: InkStroke = { id: 'demo-ink', kind: 'ink', tool: 'pen', color: '#1b1b1b', size: 3, pressure: true, points: wave, createdAt: now };
    const scribbleStroke: InkStroke = { id: 'demo-scribble', kind: 'ink', tool: 'pen', color: '#0f6cbd', size: 3, pressure: true, points: scribble, createdAt: now };
    const highlight: InkStroke = {
        id: 'demo-highlight', kind: 'ink', tool: 'highlighter', color: '#ffb900', size: 6, pressure: true,
        points: [{ x: 40, y: 120, p: 0.5 }, { x: 200, y: 122, p: 0.5 }, { x: 380, y: 118, p: 0.5 }], createdAt: now,
    };
    const note: NoteObj = { id: 'demo-note', kind: 'note', x: 40, y: -180, w: 200, h: 200, color: '#fff3b8', text: 'Ship the ink engine first', createdAt: now };
    const shape: ShapeObj = { id: 'demo-shape', kind: 'shape', shape: 'rect', x: 300, y: 40, w: 240, h: 160, stroke: '#1b1b1b', fill: null, lineWidth: 2, createdAt: now };
    const text: TextObj = { id: 'demo-text', kind: 'text', x: -420, y: 200, w: 420, text: 'Pressure changes the line width', color: '#1b1b1b', fontSize: 20, createdAt: now };
    return { id: 'demo', name: 'Demo whiteboard', createdAt: now, updatedAt: now, background: { kind: 'dot', color: '#c9c7c5' }, objects: [highlight, ink, scribbleStroke, note, shape, text] };
}
