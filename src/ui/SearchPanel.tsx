import { useEffect, useRef, useState } from 'react';

export type SearchHit = {
    id: string;
    boardId: string;
    boardName: string;
    kind: string;
    text: string;
    score: number;
};

type Props = {
    onClose: () => void;
    onSearch: (query: string) => Promise<SearchHit[]>;
    onPick: (hit: SearchHit) => void;
    status: string;
};

/** Search across every board. The index is built once, on first open. */
export function SearchPanel({ onClose, onSearch, onPick, status }: Props) {
    const [query, setQuery] = useState('');
    const [hits, setHits] = useState<SearchHit[]>([]);
    const [busy, setBusy] = useState(false);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    useEffect(() => {
        if (!query.trim()) {
            setHits([]);
            return;
        }
        let cancelled = false;
        setBusy(true);
        const timer = window.setTimeout(() => {
            void onSearch(query.trim()).then((results) => {
                if (cancelled) return;
                setHits(results);
                setBusy(false);
            });
        }, 180);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            setBusy(false);
        };
    }, [query, onSearch]);

    return (
        <div className="wb-search-panel" role="dialog" aria-label="Search all boards">
            <div className="wb-search-head">
                <input
                    ref={inputRef}
                    className="wb-search-input"
                    placeholder="Search every board"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
                />
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <p className="wb-search-status">{busy ? 'Searching…' : status}</p>
            <ul className="wb-search-results">
                {hits.map((hit) => (
                    <li key={hit.id}>
                        <button type="button" className="wb-search-hit" onClick={() => onPick(hit)}>
                            <span className="wb-search-board">{hit.boardName}</span>
                            <span className="wb-search-text">{hit.text.replace(/\s+/g, ' ').slice(0, 140)}</span>
                            <span className="wb-search-score">{hit.score.toFixed(2)}</span>
                        </button>
                    </li>
                ))}
                {!hits.length && query.trim() && !busy && <li className="wb-search-empty">Nothing on your boards matches that.</li>}
            </ul>
        </div>
    );
}
