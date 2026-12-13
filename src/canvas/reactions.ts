import { ReactionName } from '../model/types';

export const REACTIONS: { name: ReactionName; label: string }[] = [
    { name: 'star', label: 'Star' },
    { name: 'heart', label: 'Heart' },
    { name: 'check', label: 'Check' },
    { name: 'cross', label: 'Cross' },
    { name: 'thumbsUp', label: 'Thumbs up' },
    { name: 'question', label: 'Question' },
    { name: 'smiley', label: 'Smiley' },
    { name: 'clap', label: 'Clap' },
];

const YELLOW = '#f5b60d';
const YELLOW_DARK = '#a9760a';
const PINK = '#e8355f';
const PINK_DARK = '#a81f42';
const RED = '#e0354b';
const GREEN = '#3ba55c';
const BLUE = '#4a9fe0';

/**
 * Reactions are drawn as vector stickers in a unit box instead of relying on the system emoji font,
 * so they look the same on every machine and in the exported PNG and PDF.
 */
export function drawReaction(ctx: CanvasRenderingContext2D, reaction: ReactionName, x: number, y: number, size: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    switch (reaction) {
        case 'star': {
            ctx.beginPath();
            for (let index = 0; index < 10; index += 1) {
                const radius = index % 2 === 0 ? 0.47 : 0.2;
                const angle = -Math.PI / 2 + (index * Math.PI) / 5;
                const px = 0.5 + Math.cos(angle) * radius;
                const py = 0.54 + Math.sin(angle) * radius;
                if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fillStyle = YELLOW;
            ctx.fill();
            ctx.strokeStyle = YELLOW_DARK;
            ctx.lineWidth = 0.045;
            ctx.stroke();
            break;
        }
        case 'heart': {
            ctx.beginPath();
            ctx.moveTo(0.5, 0.86);
            ctx.bezierCurveTo(0.04, 0.56, 0.12, 0.12, 0.36, 0.12);
            ctx.bezierCurveTo(0.46, 0.12, 0.5, 0.22, 0.5, 0.28);
            ctx.bezierCurveTo(0.5, 0.22, 0.54, 0.12, 0.64, 0.12);
            ctx.bezierCurveTo(0.88, 0.12, 0.96, 0.56, 0.5, 0.86);
            ctx.closePath();
            ctx.fillStyle = PINK;
            ctx.fill();
            ctx.strokeStyle = PINK_DARK;
            ctx.lineWidth = 0.04;
            ctx.stroke();
            break;
        }
        case 'check': {
            ctx.beginPath();
            ctx.moveTo(0.16, 0.54);
            ctx.lineTo(0.4, 0.78);
            ctx.lineTo(0.86, 0.22);
            ctx.strokeStyle = GREEN;
            ctx.lineWidth = 0.14;
            ctx.stroke();
            break;
        }
        case 'cross': {
            ctx.strokeStyle = RED;
            ctx.lineWidth = 0.14;
            ctx.beginPath();
            ctx.moveTo(0.2, 0.2);
            ctx.lineTo(0.8, 0.8);
            ctx.moveTo(0.8, 0.2);
            ctx.lineTo(0.2, 0.8);
            ctx.stroke();
            break;
        }
        case 'thumbsUp': {
            ctx.fillStyle = YELLOW;
            ctx.strokeStyle = YELLOW_DARK;
            ctx.lineWidth = 0.035;
            ctx.beginPath();
            ctx.roundRect(0.3, 0.44, 0.56, 0.44, 0.09);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.roundRect(0.32, 0.12, 0.26, 0.36, 0.11);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0.52, 0.6);
            ctx.lineTo(0.86, 0.6);
            ctx.moveTo(0.52, 0.74);
            ctx.lineTo(0.86, 0.74);
            ctx.stroke();
            break;
        }
        case 'question': {
            ctx.fillStyle = RED;
            ctx.font = 'bold 0.92px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('?', 0.5, 0.55);
            break;
        }
        case 'smiley': {
            ctx.beginPath();
            ctx.arc(0.5, 0.5, 0.42, 0, Math.PI * 2);
            ctx.fillStyle = YELLOW;
            ctx.fill();
            ctx.strokeStyle = YELLOW_DARK;
            ctx.lineWidth = 0.05;
            ctx.stroke();
            ctx.fillStyle = '#6b4b00';
            ctx.beginPath();
            ctx.arc(0.37, 0.42, 0.055, 0, Math.PI * 2);
            ctx.arc(0.63, 0.42, 0.055, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#6b4b00';
            ctx.lineWidth = 0.055;
            ctx.beginPath();
            ctx.arc(0.5, 0.5, 0.24, Math.PI * 0.22, Math.PI * 0.78);
            ctx.stroke();
            break;
        }
        case 'clap': {
            ctx.fillStyle = YELLOW;
            ctx.strokeStyle = YELLOW_DARK;
            ctx.lineWidth = 0.035;
            ctx.save();
            ctx.translate(0.36, 0.6);
            ctx.rotate(-0.4);
            ctx.beginPath();
            ctx.roundRect(-0.13, -0.22, 0.26, 0.44, 0.1);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.save();
            ctx.translate(0.64, 0.56);
            ctx.rotate(0.4);
            ctx.beginPath();
            ctx.roundRect(-0.13, -0.22, 0.26, 0.44, 0.1);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.strokeStyle = BLUE;
            ctx.lineWidth = 0.05;
            ctx.beginPath();
            ctx.moveTo(0.78, 0.18);
            ctx.lineTo(0.9, 0.08);
            ctx.moveTo(0.84, 0.3);
            ctx.lineTo(0.97, 0.24);
            ctx.moveTo(0.7, 0.1);
            ctx.lineTo(0.74, 0.02);
            ctx.stroke();
            break;
        }
    }
    ctx.restore();
}

/** One reaction as a small PNG data URL, used by the SVG export. */
export function reactionDataUrl(reaction: ReactionName, size: number): string {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    drawReaction(ctx, reaction, 0, 0, size);
    return canvas.toDataURL('image/png');
}
