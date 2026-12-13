import { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import { ensureKatexStyles, equationError } from '../canvas/equation';

type Props = {
    initialLatex?: string;
    initialFontSize?: number;
    editing: boolean;
    onInsert: (latex: string, fontSize: number) => void;
    onClose: () => void;
};

const SIZES = [24, 32, 48];

export function EquationPanel({ initialLatex = '', initialFontSize = 32, editing, onInsert, onClose }: Props) {
    const [latex, setLatex] = useState(initialLatex);
    const [fontSize, setFontSize] = useState(initialFontSize);
    useEffect(() => ensureKatexStyles(), []);
    const error = useMemo(() => (latex.trim() ? equationError(latex) : null), [latex]);
    const preview = useMemo(() => {
        if (!latex.trim() || error) return '';
        return katex.renderToString(latex, { displayMode: true, throwOnError: false, output: 'html' });
    }, [latex, error]);

    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal wb-equation" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>{editing ? 'Edit equation' : 'Equation'}</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <textarea
                className="wb-equation-input"
                autoFocus
                spellCheck={false}
                value={latex}
                placeholder={'\\int_0^1 x^2\\,dx = \\frac{1}{3}'}
                onChange={(event) => setLatex(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !error) onInsert(latex, fontSize); }}
            />
            <div className="wb-equation-preview" style={{ fontSize }}>
                {error
                    ? <span className="wb-equation-error">{error}</span>
                    : preview
                        ? <div dangerouslySetInnerHTML={{ __html: preview }} />
                        : <span className="wb-equation-hint">{'LaTeX goes here, for example \\frac{a}{b} or \\sum_{i=1}^n x_i'}</span>}
            </div>
            <div className="wb-equation-foot">
                <span className="wb-popover-label">Size</span>
                <div className="wb-segment wb-equation-sizes">
                    {SIZES.map((size) => <button
                        key={size}
                        type="button"
                        className={size === fontSize ? 'is-active' : ''}
                        onClick={() => setFontSize(size)}
                    >{size}</button>)}
                </div>
                <span className="wb-spacer" />
                <button type="button" className="wb-tour-btn" onClick={onClose}>Cancel</button>
                <button
                    type="button"
                    className="wb-tour-btn is-primary"
                    disabled={!latex.trim() || Boolean(error)}
                    onClick={() => onInsert(latex, fontSize)}
                >{editing ? 'Save' : 'Add to board'}</button>
            </div>
        </div>
    </div>;
}
