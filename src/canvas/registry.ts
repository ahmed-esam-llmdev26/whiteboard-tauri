/** Holds the live board canvas, so the recorder can capture exactly what the board draws. */
let boardCanvas: HTMLCanvasElement | null = null;

export function registerCanvas(canvas: HTMLCanvasElement | null): void {
    boardCanvas = canvas;
}

export function getBoardCanvas(): HTMLCanvasElement | null {
    return boardCanvas;
}
