import { useState } from 'react';
import { BoardMeta } from '../model/types';
import { GridIcon, MoreIcon } from './icons';

type Props = {
    boards: BoardMeta[];
    onCreate: () => void;
    onOpen: (id: string) => void;
    onDelete: (id: string) => void;
    onDuplicate: (id: string) => void;
    onRename: (id: string, name: string) => void;
};

function editedLabel(timestamp: number): string {
    const date = new Date(timestamp);
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    if (sameDay) return 'Edited: Today ' + time;
    return 'Edited: ' + date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + time;
}

export function BoardGallery({ boards, onCreate, onOpen, onDelete, onDuplicate, onRename }: Props) {
    const [menuFor, setMenuFor] = useState<string | null>(null);
    const [renaming, setRenaming] = useState<string | null>(null);
    const [draft, setDraft] = useState('');
    const [query, setQuery] = useState('');
    const [order, setOrder] = useState<'edited' | 'name'>('edited');

    const needle = query.trim().toLowerCase();
    const visible = boards
        .filter((board) => !needle || board.name.toLowerCase().includes(needle))
        .slice()
        .sort((a, b) => order === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt);

    return <div className="wb-gallery">
        <header className="wb-gallery-bar">
            <GridIcon size={18} />
            <span className="wb-brand">Whiteboard</span>
            <span className="wb-spacer" />
            <input
                className="wb-gallery-search"
                type="search"
                placeholder="Search boards"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search boards"
            />
            <button
                type="button"
                className="wb-sort-btn"
                title={order === 'edited' ? 'Sorted by last edited' : 'Sorted by name'}
                onClick={() => setOrder(order === 'edited' ? 'name' : 'edited')}
            >{order === 'edited' ? 'Last edited' : 'Name'}</button>
            <span className="wb-avatar" title="Ahmed">A</span>
        </header>
        <div className="wb-gallery-body">
            <div className="wb-gallery-grid">
                <button type="button" className="wb-new-tile" onClick={onCreate}>
                    <span className="wb-new-plus">+</span>
                    <span>Create new Whiteboard</span>
                </button>
                {visible.map((board) => <div key={board.id} className="wb-tile">
                    <button type="button" className="wb-tile-preview" onClick={() => onOpen(board.id)} title={board.name}>
                        {board.thumbnail ? <img src={board.thumbnail} alt="" /> : <span className="wb-tile-empty" />}
                    </button>
                    <div className="wb-tile-foot">
                        {renaming === board.id
                            ? <input
                                className="wb-title-input"
                                autoFocus
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                onBlur={() => { if (draft.trim()) onRename(board.id, draft.trim()); setRenaming(null); }}
                                onKeyDown={(event) => { if (event.key === 'Enter') { if (draft.trim()) onRename(board.id, draft.trim()); setRenaming(null); } }}
                            />
                            : <div className="wb-tile-meta">
                                <span className="wb-tile-name">{board.name}</span>
                                <span className="wb-tile-edited">{editedLabel(board.updatedAt)}</span>
                            </div>}
                        <div className="wb-tile-menu">
                            <button type="button" className="wb-icon-btn" title="More" onClick={() => setMenuFor(menuFor === board.id ? null : board.id)}><MoreIcon /></button>
                            {menuFor === board.id && <div className="wb-popover wb-popover-right">
                                <button type="button" className="wb-menu-item" onClick={() => { setDraft(board.name); setRenaming(board.id); setMenuFor(null); }}>Rename</button>
                                <button type="button" className="wb-menu-item" onClick={() => { onDuplicate(board.id); setMenuFor(null); }}>Duplicate</button>
                                <button type="button" className="wb-menu-item wb-danger" onClick={() => { onDelete(board.id); setMenuFor(null); }}>Delete</button>
                            </div>}
                        </div>
                    </div>
                </div>)}
            </div>
            {visible.length === 0 && boards.length > 0 && <p className="wb-gallery-empty">No board matches “{query}”.</p>}
        </div>
    </div>;
}
