import { INK_COLORS, Tool } from '../model/types';
import { useEffect, useRef, useState } from 'react';
import { emitBus } from '../model/bus';
import { EraserIcon, HighlighterIcon, InkToShapeIcon, LaserIcon } from './icons';

type Props = {
    tool: Tool;
    color: string;
    size: number;
    onTool: (tool: Tool) => void;
    onColor: (color: string) => void;
    onSize: (size: number) => void;
    onClose: () => void;
};

const SIZES = [1.5, 3, 6];

export function InkToolbar({ tool, color, size, onTool, onColor, onSize, onClose }: Props) {
    const [colorsOpen, setColorsOpen] = useState(false);
    const colorsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!colorsOpen) return undefined;
        const close = (event: MouseEvent) => {
            if (colorsRef.current && !colorsRef.current.contains(event.target as Node)) setColorsOpen(false);
        };
        window.addEventListener('mousedown', close);
        return () => window.removeEventListener('mousedown', close);
    }, [colorsOpen]);

    return <div className="wb-inkbar">
        <div className="wb-pens">
            {SIZES.map((candidate) => <button
                key={candidate}
                type="button"
                className={'wb-pen' + (tool === 'pen' && size === candidate ? ' is-active' : '')}
                title={`Pen ${candidate}px`}
                onClick={() => { onTool('pen'); onSize(candidate); }}
            >
                <span style={{ background: color, width: 8 + candidate * 1.6, height: 8 + candidate * 1.6 }} />
            </button>)}
        </div>
        <span className="wb-divider" />
        <button type="button" className={'wb-icon-btn' + (tool === 'highlighter' ? ' is-active' : '')} title="Highlighter (Alt+H)" onClick={() => onTool('highlighter')}><HighlighterIcon /></button>
        <button type="button" className={'wb-icon-btn' + (tool === 'eraser' ? ' is-active' : '')} title="Eraser (Alt+X)" onClick={() => onTool('eraser')}><EraserIcon /></button>
        <button type="button" className={'wb-icon-btn' + (tool === 'laser' ? ' is-active' : '')} title="Laser pointer (Alt+L)" onClick={() => onTool('laser')}><LaserIcon /></button>
        <button type="button" className="wb-icon-btn" title="Ink to shape (Alt+B)" onClick={() => emitBus('ink-to-shape')}><InkToShapeIcon /></button>
        <span className="wb-divider" />
        <div className="wb-colors" ref={colorsRef}>
            <button
                type="button"
                className="wb-color-chip"
                title="Colour"
                aria-label="Colour"
                aria-expanded={colorsOpen}
                onClick={() => setColorsOpen((value) => !value)}
            >
                <span style={{ background: color }} />
            </button>
            {colorsOpen && <div className="wb-color-pop" role="menu">
                {INK_COLORS.map((swatch) => <button
                    key={swatch}
                    type="button"
                    role="menuitem"
                    className={'wb-swatch' + (swatch === color ? ' is-active' : '')}
                    style={{ background: swatch }}
                    title={swatch}
                    onClick={() => { onColor(swatch); setColorsOpen(false); }}
                />)}
            </div>}
        </div>
        <button type="button" className="wb-icon-btn wb-close" title="Close" onClick={onClose}>×</button>
    </div>;
}
