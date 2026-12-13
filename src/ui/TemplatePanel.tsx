import { useState } from 'react';
import { TEMPLATES, TemplateId } from '../model/templates';

type Custom = { id: string; name: string; createdAt: number; count: number };

type Props = {
    onPick: (id: TemplateId) => void;
    custom: Custom[];
    onPickCustom: (id: string) => void;
    onDeleteCustom: (id: string) => void;
    onSaveCurrent: (name: string) => void;
    onClose: () => void;
};

export function TemplatePanel({ onPick, custom, onPickCustom, onDeleteCustom, onSaveCurrent, onClose }: Props) {
    const [draft, setDraft] = useState('');
    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>Templates</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <p className="wb-modal-note">A template lands on the board as ordinary notes, shapes and text you can edit.</p>
            <div className="wb-template-save">
                <input
                    className="wb-template-input"
                    placeholder="Name this board as a template"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        const name = draft.trim();
                        if (!name) return;
                        onSaveCurrent(name);
                        setDraft('');
                    }}
                />
                <button
                    type="button"
                    className="wb-tour-btn is-primary"
                    disabled={!draft.trim()}
                    onClick={() => { const name = draft.trim(); if (!name) return; onSaveCurrent(name); setDraft(''); }}
                >Save this board</button>
            </div>
            {custom.length > 0 && <>
                <div className="wb-popover-label">Your templates</div>
                <div className="wb-template-grid">
                    {custom.map((template) => <div key={template.id} className="wb-template-card wb-template-card-custom">
                        <button type="button" className="wb-template-open" onClick={() => onPickCustom(template.id)}>
                            <span className="wb-template-name">{template.name}</span>
                            <span className="wb-template-hint">{template.count} objects</span>
                        </button>
                        <button
                            type="button"
                            className="wb-icon-btn wb-template-delete"
                            title={'Delete ' + template.name}
                            onClick={() => onDeleteCustom(template.id)}
                        >×</button>
                    </div>)}
                </div>
            </>}
            <div className="wb-popover-label">Built-in</div>
            <div className="wb-template-grid">
                {TEMPLATES.map((template) => <button
                    key={template.id}
                    type="button"
                    className="wb-template-card"
                    onClick={() => onPick(template.id)}
                >
                    <span className="wb-template-name">{template.name}</span>
                    <span className="wb-template-hint">{template.hint}</span>
                </button>)}
            </div>
        </div>
    </div>;
}
