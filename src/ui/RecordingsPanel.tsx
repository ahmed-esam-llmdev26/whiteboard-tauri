import { useEffect, useState } from 'react';
import { StoredRecording, recordings } from '../storage';
import { RecordingModal } from './RecordingModal';

type Props = { onClose: () => void };

export function RecordingsPanel({ onClose }: Props) {
    const [items, setItems] = useState<StoredRecording[]>([]);
    const [playing, setPlaying] = useState<StoredRecording | null>(null);
    const refresh = () => { void recordings.list().then(setItems); };
    useEffect(refresh, []);
    return <>
        <div className="wb-modal-backdrop" onMouseDown={onClose}>
            <div className="wb-modal" onMouseDown={(event) => event.stopPropagation()}>
                <div className="wb-modal-head">
                    <span>Recordings</span>
                    <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
                </div>
                {items.length === 0
                    ? <p className="wb-modal-note">Nothing recorded yet. The record button in the top bar captures the board and your voice.</p>
                    : <div className="wb-recording-list">
                        {items.map((item) => <div key={item.id} className="wb-recording-row">
                            <div className="wb-recording-meta">
                                <span className="wb-recording-name">{item.name}</span>
                                <span className="wb-tile-edited">{new Date(item.createdAt).toLocaleString()} · {Math.round(item.duration)}s</span>
                            </div>
                            <button type="button" className="wb-tour-btn" onClick={() => setPlaying(item)}>Play</button>
                            <button type="button" className="wb-object-delete" onClick={() => { void recordings.remove(item.id).then(refresh); }}>Delete</button>
                        </div>)}
                    </div>}
            </div>
        </div>
        {playing && <RecordingModal recording={playing} onClose={() => setPlaying(null)} />}
    </>;
}
