import { Point } from '../model/types';

export type Camera = { x: number; y: number; zoom: number };

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

export function screenToBoard(camera: Camera, sx: number, sy: number): Point {
    return { x: (sx - camera.x) / camera.zoom, y: (sy - camera.y) / camera.zoom, p: 0.5 };
}

export function boardToScreen(camera: Camera, bx: number, by: number): { x: number; y: number } {
    return { x: bx * camera.zoom + camera.x, y: by * camera.zoom + camera.y };
}

export function zoomAt(camera: Camera, sx: number, sy: number, factor: number): Camera {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, camera.zoom * factor));
    const scale = zoom / camera.zoom;
    return { zoom, x: sx - (sx - camera.x) * scale, y: sy - (sy - camera.y) * scale };
}
