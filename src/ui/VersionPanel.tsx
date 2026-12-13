type Version = { id: string; savedAt: number; name: string; objects: number };

type Props = { versions: Version[]; onRestore: (id: string) => void; onClose: () => void };

function when(timestamp: number): string {
    const date = new Date(timestamp);
    const now = new Date();
    const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    if (date.toDateString() === now.toDateString()) return 'Today ' + time;
    return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + time;
}

export function VersionPanel({ versions, onRestore, onClose }: Props) {
    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal wb-versions" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>Version history</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <p className="wb-modal-note">A version is kept every 30 seconds while you work, up to 30 per board. Restoring one brings that board back and keeps the current state as a version too.</p>
            {versions.length === 0
                ? <p className="wb-modal-note">No versions yet. Keep drawing and one appears within half a minute.</p>
                : <div className="wb-version-list">
                    {versions.map((version) => <div key={version.id} className="wb-version-row">
                        <span className="wb-version-when">{when(version.savedAt)}</span>
                        <span className="wb-version-meta">{version.objects} objects</span>
                        <button type="button" className="wb-tour-btn" onClick={() => onRestore(version.id)}>Restore</button>
                    </div>)}
                </div>}
        </div>
    </div>;
}
