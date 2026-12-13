import { useState } from 'react';

type Step = { title: string; body: string };

const STEPS: Step[] = [
    {
        title: 'Write and draw with the pen',
        body: 'Pick a pen in the ink toolbar. A real pen reports pressure, so lines get thicker as you press. The highlighter lays down see-through colour, the eraser removes whole strokes, and the laser pointer fades as you move.',
    },
    {
        title: 'Create anything from the plus',
        body: 'Create holds notes and note grids, text, shapes, the eight reactions, images from disk, PDF pages and templates. Everything lands on the board as a normal object you can move, resize and recolour.',
    },
    {
        title: 'Select with a box or a lasso',
        body: 'Drag a marquee on empty canvas, or switch to Lasso (Alt+Q) and circle what you want. Ctrl+click adds one object at a time. Drag the corner handles to resize, and objects snap to each other with guide lines.',
    },
    {
        title: 'Draw straight, then tidy up',
        body: 'The ruler (Alt+R, or Create > Ruler) turns any stroke started on it into a straight line; drag its ends to rotate. Ink to shape (Alt+B) turns a rough drawing into a clean line, rectangle, triangle, diamond, ellipse or circle.',
    },
    {
        title: 'Boards are saved as you go',
        body: 'Every board autosaves to this device a moment after you stop. The grid icon goes back to the gallery, undo and redo are Ctrl+Z and Ctrl+Y, and Settings exports the board as a PNG or a PDF. Right-click an object to lock it in place.',
    },
];

export function Tour({ onClose }: { onClose: () => void }) {
    const [index, setIndex] = useState(0);
    const step = STEPS[index];
    const last = index === STEPS.length - 1;
    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal wb-tour" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>{step.title}</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <p className="wb-tour-body">{step.body}</p>
            <div className="wb-tour-foot">
                <span className="wb-tour-count">{index + 1} of {STEPS.length}</span>
                <span className="wb-spacer" />
                <button type="button" className="wb-tour-btn" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>Back</button>
                <button type="button" className="wb-tour-btn is-primary" onClick={() => { if (last) onClose(); else setIndex((value) => value + 1); }}>{last ? 'Done' : 'Next'}</button>
            </div>
        </div>
    </div>;
}
