import { Bounds, Obj, Point, ShapeObj } from '../model/types';

export function strokeBounds(points: Point[], size: number): Bounds {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const point of points) {
        if (point.x < minX) minX = point.x;
        if (point.y < minY) minY = point.y;
        if (point.x > maxX) maxX = point.x;
        if (point.y > maxY) maxY = point.y;
    }
    const pad = size / 2 + 2;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

export function objectBounds(obj: Obj): Bounds {
    switch (obj.kind) {
        case 'ink':
            return strokeBounds(obj.points, obj.size);
        case 'note':
        case 'shape':
        case 'image':
        case 'equation':
            return { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
        case 'quiz':
            return { x: obj.x, y: obj.y, w: obj.w, h: obj.h };
        case 'badge':
            return { x: obj.x - obj.size / 2, y: obj.y - obj.size / 2, w: obj.size, h: obj.size };
        case 'reaction':
            return { x: obj.x, y: obj.y, w: obj.size, h: obj.size };
        case 'text':
            return { x: obj.x, y: obj.y, w: obj.w, h: obj.h ?? obj.fontSize * 1.5 };
    }
}

export function rotatePoint(x: number, y: number, cx: number, cy: number, angle: number): { x: number; y: number } {
    if (!angle) return { x, y };
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return { x: cx + (x - cx) * cos - (y - cy) * sin, y: cy + (x - cx) * sin + (y - cy) * cos };
}

export function objectRotation(obj: Obj): number {
    return obj.kind === 'ink' ? 0 : obj.rotation ?? 0;
}

export function objectCentre(obj: Obj): { x: number; y: number } {
    const box = objectBounds(obj);
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

export function boundsUnion(a: Bounds | null, b: Bounds): Bounds {
    if (!a) return b;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function contentBounds(objs: Obj[]): Bounds | null {
    let result: Bounds | null = null;
    for (const obj of objs) result = boundsUnion(result, objectBounds(obj));
    return result;
}

export function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    return Math.hypot(px - cx, py - cy);
}

export function hitsObject(obj: Obj, x: number, y: number, tolerance: number): boolean {
    if (obj.kind === 'ink') {
        const reach = obj.size / 2 + tolerance;
        for (let index = 1; index < obj.points.length; index += 1) {
            const a = obj.points[index - 1];
            const b = obj.points[index];
            if (distanceToSegment(x, y, a.x, a.y, b.x, b.y) <= reach) return true;
        }
        if (obj.points.length === 1) {
            const only = obj.points[0];
            return Math.hypot(x - only.x, y - only.y) <= reach;
        }
        return false;
    }
    const box = objectBounds(obj);
    const rotation = objectRotation(obj);
    const point = rotation ? rotatePoint(x, y, box.x + box.w / 2, box.y + box.h / 2, -rotation) : { x, y };
    return point.x >= box.x - tolerance && point.x <= box.x + box.w + tolerance && point.y >= box.y - tolerance && point.y <= box.y + box.h + tolerance;
}

/** Shape outline traced on the object's box, so every shape shares one renderer and one hit area. */
export function traceShape(ctx: CanvasRenderingContext2D | Path2D, shape: ShapeObj): void {
    const { x, y, w, h } = shape;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = Math.abs(w) / 2;
    const ry = Math.abs(h) / 2;
    const left = Math.min(x, x + w);
    const top = Math.min(y, y + h);
    switch (shape.shape) {
        case 'rect':
            ctx.rect(left, top, Math.abs(w), Math.abs(h));
            break;
        case 'ellipse':
        case 'circle': {
            const radiusX = shape.shape === 'circle' ? Math.min(rx, ry) : rx;
            const radiusY = shape.shape === 'circle' ? Math.min(rx, ry) : ry;
            ctx.ellipse(cx, cy, radiusX, radiusY, 0, 0, Math.PI * 2);
            break;
        }
        case 'triangle':
            ctx.moveTo(cx, top);
            ctx.lineTo(left + Math.abs(w), top + Math.abs(h));
            ctx.lineTo(left, top + Math.abs(h));
            ctx.closePath();
            break;
        case 'diamond':
            ctx.moveTo(cx, top);
            ctx.lineTo(left + Math.abs(w), cy);
            ctx.lineTo(cx, top + Math.abs(h));
            ctx.lineTo(left, cy);
            ctx.closePath();
            break;
        case 'pentagon':
        case 'hexagon': {
            const sides = shape.shape === 'pentagon' ? 5 : 6;
            const start = -Math.PI / 2;
            for (let index = 0; index < sides; index += 1) {
                const angle = start + (index * Math.PI * 2) / sides;
                const px = cx + Math.cos(angle) * rx;
                const py = cy + Math.sin(angle) * ry;
                if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            break;
        }
        case 'parallelogram': {
            const skew = Math.abs(w) * 0.22;
            ctx.moveTo(left + skew, top);
            ctx.lineTo(left + Math.abs(w), top);
            ctx.lineTo(left + Math.abs(w) - skew, top + Math.abs(h));
            ctx.lineTo(left, top + Math.abs(h));
            ctx.closePath();
            break;
        }
        case 'line':
        case 'arrow':
        case 'doubleArrow':
            ctx.moveTo(x, y);
            ctx.lineTo(x + w, y + h);
            break;
    }
}

/** Ray casting test, used by the lasso: is this point inside the drawn loop? */
export function pointInPolygon(point: { x: number; y: number }, polygon: { x: number; y: number }[]): boolean {
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
        const a = polygon[index];
        const b = polygon[previous];
        const crosses = (a.y > point.y) !== (b.y > point.y)
            && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
        if (crosses) inside = !inside;
    }
    return inside;
}
