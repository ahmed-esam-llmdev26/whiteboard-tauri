import { ShapeName } from '../model/types';

type Props = { onPick: (shape: ShapeName) => void; onClose: () => void };

/** Glyph for one shape at 24x24, drawn with the same vocabulary the canvas renderer uses. */
function glyph(shape: ShapeName) {
    const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
    switch (shape) {
        case 'rect': return <rect x="3.5" y="6" width="17" height="12" rx="1" {...common} />;
        case 'ellipse': return <ellipse cx="12" cy="12" rx="8.5" ry="6" {...common} />;
        case 'circle': return <circle cx="12" cy="12" r="7.5" {...common} />;
        case 'triangle': return <path d="M12 4.5 20.5 19.5H3.5Z" {...common} />;
        case 'diamond': return <path d="M12 4 20 12l-8 8-8-8Z" {...common} />;
        case 'pentagon': return <path d="M12 4 20 10l-3 9.5H7L4 10Z" {...common} />;
        case 'hexagon': return <path d="M7.5 4.5h9L20.5 12l-4 7.5h-9L3.5 12Z" {...common} />;
        case 'parallelogram': return <path d="M7 6h14l-4 12H3Z" {...common} />;
        case 'line': return <path d="M3.5 19 20.5 5" {...common} />;
        case 'arrow': return <path d="M3.5 19 20.5 5M20.5 5l-5.6.6M20.5 5l-1.7 5.4" {...common} />;
        case 'doubleArrow': return <path d="M3.5 19 20.5 5M3.5 19l5.6-.6M3.5 19l1.7-5.4M20.5 5l-5.6.6M20.5 5l-1.7 5.4" {...common} />;
        default: return null;
    }
}

const SHAPES: { name: ShapeName; label: string }[] = [
    { name: 'rect', label: 'Rectangle' },
    { name: 'ellipse', label: 'Ellipse' },
    { name: 'circle', label: 'Circle' },
    { name: 'triangle', label: 'Triangle' },
    { name: 'diamond', label: 'Diamond' },
    { name: 'pentagon', label: 'Pentagon' },
    { name: 'hexagon', label: 'Hexagon' },
    { name: 'parallelogram', label: 'Parallelogram' },
    { name: 'line', label: 'Line' },
    { name: 'arrow', label: 'Arrow' },
    { name: 'doubleArrow', label: 'Double arrow' },
];

export function ShapePanel({ onPick, onClose }: Props) {
    return <div className="wb-create wb-shapes-panel">
        <div className="wb-create-head">
            <span>Shapes</span>
            <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
        </div>
        <div className="wb-shape-grid">
            {SHAPES.map((shape) => <button
                key={shape.name}
                type="button"
                className="wb-shape-item"
                title={shape.label}
                onClick={() => onPick(shape.name)}
            >{glyph(shape.name)}</button>)}
        </div>
    </div>;
}
