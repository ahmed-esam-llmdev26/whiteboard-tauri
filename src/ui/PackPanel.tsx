import { useState } from 'react';

type Board = { id: string; name: string };
type Pack = { id: string; name: string; boardIds: string[]; createdAt: number };

type Props = {
    boards: Board[];
    packs: Pack[];
    onSave: (name: string, boardIds: string[]) => void;
    onDelete: (id: string) => void;
    onPresent: (id: string) => void;
    onClose: () => void;
};

export function PackPanel({ boards, packs, onSave, onDelete, onPresent, onClose }: Props) {
    const [name, setName] = useState('');
    const [chosen, setChosen] = useState<string[]>([]);

    const toggle = (id: string) => {
        setChosen((current) => current.includes(id)
            ? current.filter((item) => item !== id)
            : [...current, id]);
    };

    const boardName = (id: string) => boards.find((board) => board.id === id)?.name ?? 'Missing board';

    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal wb-packs" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>Lesson packs</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <p className="wb-modal-note">A pack is an order through several boards: present it and step forward without going back to the gallery.</p>

            <div className="wb-template-save">
                <input
                    className="wb-template-input"
                    placeholder="Name this lesson"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
                <button
                    type="button"
                    className="wb-tour-btn is-primary"
                    disabled={!name.trim() || chosen.length < 2}
                    onClick={() => { onSave(name.trim(), chosen); setName(''); setChosen([]); }}
                >Save pack</button>
            </div>
            <p className="wb-modal-note">Pick at least two boards, in the order you want to present them.</p>
            <div className="wb-pack-boards">
                {boards.map((board) => <label key={board.id} className="wb-pack-board">
                    <input type="checkbox" checked={chosen.includes(board.id)} onChange={() => toggle(board.id)} />
                    <span>{board.name}</span>
                </label>)}
                {boards.length === 0 && <p className="wb-modal-note">No boards yet.</p>}
            </div>

            {packs.length > 0 && <>
                <div className="wb-popover-label">Your packs</div>
                <div className="wb-pack-list">
                    {packs.map((pack) => <div key={pack.id} className="wb-pack-row">
                        <span className="wb-pack-name">{pack.name}</span>
                        <span className="wb-pack-meta">{pack.boardIds.length} boards · {pack.boardIds.map(boardName).join(' → ')}</span>
                        <button type="button" className="wb-tour-btn is-primary" onClick={() => onPresent(pack.id)}>Present</button>
                        <button type="button" className="wb-icon-btn" title={'Delete ' + pack.name} onClick={() => onDelete(pack.id)}>×</button>
                    </div>)}
                </div>
            </>}
        </div>
    </div>;
}
