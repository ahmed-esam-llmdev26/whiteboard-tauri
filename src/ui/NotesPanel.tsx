import { NOTE_COLORS } from '../model/types';

type Props = {
    color: string;
    onColor: (color: string) => void;
    onNote: () => void;
    onGrid: (columns: number, rows: number) => void;
    onClose: () => void;
};

const GRIDS: { label: string; columns: number; rows: number }[] = [
    { label: '2 × 2', columns: 2, rows: 2 },
    { label: '3 × 3', columns: 3, rows: 3 },
    { label: '4 × 4', columns: 4, rows: 4 },
    { label: '5 × 5', columns: 5, rows: 5 },
    { label: '6 × 6', columns: 6, rows: 6 },
];

export function NotesPanel({ color, onColor, onNote, onGrid, onClose }: Props) {
    return <div className="wb-create wb-notes-panel">
        <div className="wb-create-head">
            <span>Notes</span>
            <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
        </div>
        <div className="wb-notes-body">
            <div className="wb-notes-colors">
                {NOTE_COLORS.map((swatch) => <button
                    key={swatch}
                    type="button"
                    className={'wb-swatch' + (swatch === color ? ' is-active' : '')}
                    style={{ background: swatch }}
                    title={swatch}
                    onClick={() => onColor(swatch)}
                />)}
            </div>
            <button type="button" className="wb-notes-single" onClick={onNote}>Add a note</button>
            <div className="wb-popover-label">Note grids</div>
            <div className="wb-notes-grids">
                {GRIDS.map((grid) => <button
                    key={grid.label}
                    type="button"
                    className="wb-notes-grid"
                    onClick={() => onGrid(grid.columns, grid.rows)}
                >
                    <span className="wb-notes-grid-icon" style={{ gridTemplateColumns: `repeat(${grid.columns}, 1fr)` }}>
                        {Array.from({ length: grid.columns * grid.rows }).map((_, index) => <span key={index} style={{ background: color }} />)}
                    </span>
                    <span>{grid.label}</span>
                </button>)}
            </div>
        </div>
    </div>;
}
