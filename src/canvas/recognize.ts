import { Point, ShapeName } from '../model/types';

/** Shoelace area of the polygon through the points, closed from the last point back to the first. */
export function polygonArea(points: Point[]): number {
    let sum = 0;
    for (let index = 0; index < points.length; index += 1) {
        const a = points[index];
        const b = points[(index + 1) % points.length];
        sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) / 2;
}

function distanceToLine(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length === 0) return Math.hypot(x - ax, y - ay);
    return Math.abs((x - ax) * dy - (y - ay) * dx) / length;
}

/**
 * Turns a drawn stroke into the shape it most looks like, the way Whiteboard's ink to shape does.
 * The test is how much of its own bounding box the stroke covers: a rectangle covers all of it,
 * an ellipse covers the inscribed oval (about 78%), a triangle about half, and a line covers none.
 */
export function recognizeStroke(points: Point[]): ShapeName | null {
    if (points.length < 4) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const point of points) {
        if (point.x < minX) minX = point.x;
        if (point.y < minY) minY = point.y;
        if (point.x > maxX) maxX = point.x;
        if (point.y > maxY) maxY = point.y;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    const diagonal = Math.hypot(w, h);
    if (diagonal < 14) return null;

    const first = points[0];
    const last = points[points.length - 1];
    const closed = Math.hypot(last.x - first.x, last.y - first.y) < diagonal * 0.32;

    let deviation = 0;
    for (const point of points) {
        deviation = Math.max(deviation, distanceToLine(point.x, point.y, first.x, first.y, last.x, last.y));
    }
    if (!closed && deviation < diagonal * 0.08) return 'line';

    const ratio = polygonArea(points) / Math.max(w * h, 1);
    if (ratio > 0.86) return 'rect';

    // Distance of every sample from the ellipse inscribed in the box: an oval hugs it closely.
    const cx = minX + w / 2;
    const cy = minY + h / 2;
    const rx = Math.max(w / 2, 0.001);
    const ry = Math.max(h / 2, 0.001);
    let sum = 0;
    let sumSquares = 0;
    for (const point of points) {
        const radius = Math.hypot((point.x - cx) / rx, (point.y - cy) / ry);
        sum += radius;
        sumSquares += radius * radius;
    }
    const mean = sum / points.length;
    const spread = Math.sqrt(Math.max(0, sumSquares / points.length - mean * mean));
    if (spread < 0.14 && Math.abs(mean - 1) < 0.2) {
        return Math.abs(w - h) < Math.max(w, h) * 0.18 ? 'circle' : 'ellipse';
    }

    if (ratio < 0.66) {
        let top = points[0];
        for (const point of points) if (point.y < top.y) top = point;
        return Math.abs(top.x - cx) < w * 0.28 ? 'triangle' : 'diamond';
    }
    return 'rect';
}
