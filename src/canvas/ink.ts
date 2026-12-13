import { getStroke } from 'perfect-freehand';
import { InkStroke, Point, Tool } from '../model/types';

/**
 * Turns sampled pointer points into a filled outline.
 * A pen reports real pressure, so its pressure drives width; a mouse or touchpad reports a
 * constant 0.5, so perfect-freehand simulates pressure from speed instead.
 */
export function strokeOutline(points: Point[], size: number, tool: 'pen' | 'highlighter', pressure: boolean): number[][] {
    const highlighter = tool === 'highlighter';
    return getStroke(points.map((point) => [point.x, point.y, point.p]), {
        size: highlighter ? size * 3.2 : size,
        thinning: highlighter ? 0 : pressure ? 0.62 : 0.45,
        smoothing: 0.55,
        streamline: highlighter ? 0.4 : 0.32,
        simulatePressure: !pressure,
        last: true,
        start: { cap: true, taper: 0 },
        end: { cap: true, taper: 0 },
    });
}

export function outlinePath(outline: number[][]): Path2D {
    const path = new Path2D();
    if (!outline.length) return path;
    path.moveTo(outline[0][0], outline[0][1]);
    for (let index = 1; index < outline.length; index += 1) {
        const [x0, y0] = outline[index - 1];
        const [x1, y1] = outline[index];
        path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    path.closePath();
    return path;
}

export function makeStroke(id: string, tool: 'pen' | 'highlighter', color: string, size: number, pressure: boolean, first: Point): InkStroke {
    return { id, kind: 'ink', tool, color, size, pressure, points: [first], createdAt: Date.now() };
}

export function toolToInk(tool: Tool): 'pen' | 'highlighter' | null {
    if (tool === 'pen') return 'pen';
    if (tool === 'highlighter') return 'highlighter';
    return null;
}
