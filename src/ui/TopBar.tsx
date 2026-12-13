import { useEffect, useRef, useState } from 'react';
import { BackgroundKind } from '../model/types';
import { ChevronDown, GridIcon, PresentIcon, RecordIcon, RedoIcon, SettingsIcon, UndoIcon } from './icons';

type Props = {
    name: string;
    canUndo: boolean;
    canRedo: boolean;
    background: BackgroundKind;
    onRename: (name: string) => void;
    onUndo: () => void;
    onRedo: () => void;
    onHome: () => void;
    onBackground: (kind: BackgroundKind) => void;
    onExport: () => void;
    onCopyImage: () => void;
    onVersions: () => void;
    onPacks: () => void;
    onReadAloud: () => void;
    readingAloud: boolean;
    onExportPdf: () => void;
    onPrint: () => void;
    onSearch: () => void;
    onLesson: () => void;
    onExportTransparent: () => void;
    onExportSvg: () => void;
    onTour: () => void;
    presenting: boolean;
    onPresent: () => void;
    recording: boolean;
    onRecord: () => void;
    onRecordings: () => void;
};

const BACKGROUND_LABELS: { kind: BackgroundKind; label: string }[] = [
    { kind: 'dot', label: 'Dots' },
    { kind: 'grid', label: 'Grid' },
    { kind: 'line', label: 'Lines' },
    { kind: 'none', label: 'Plain' },
];

export function TopBar({ name, canUndo, canRedo, background, onRename, onUndo, onRedo, onHome, onBackground, onExport, onCopyImage, onVersions, onPacks, onReadAloud, readingAloud, onExportPdf, onPrint, onSearch, onLesson, onExportTransparent, onExportSvg, onTour, presenting, onPresent, recording, onRecord, onRecordings }: Props) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(name);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const settingsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => { setDraft(name); }, [name]);
    useEffect(() => {
        const close = (event: MouseEvent) => {
            if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) setSettingsOpen(false);
        };
        window.addEventListener('mousedown', close);
        return () => window.removeEventListener('mousedown', close);
    }, []);

    const commit = () => {
        setEditing(false);
        const next = draft.trim();
        if (next && next !== name) onRename(next);
    };

    return <header className="wb-topbar">
        <button type="button" className="wb-icon-btn" title="All whiteboards" onClick={onHome}><GridIcon /></button>
        <button type="button" className="wb-icon-btn" title="Undo (Ctrl+Z)" onClick={onUndo} disabled={!canUndo}><UndoIcon /></button>
        <button type="button" className="wb-icon-btn" title="Redo (Ctrl+Y)" onClick={onRedo} disabled={!canRedo}><RedoIcon /></button>
        <span className="wb-divider" />
        {editing
            ? <input
                className="wb-title-input"
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commit}
                onKeyDown={(event) => { if (event.key === 'Enter') commit(); if (event.key === 'Escape') { setDraft(name); setEditing(false); } }}
            />
            : <button type="button" className="wb-title" onClick={() => setEditing(true)} title="Rename whiteboard">
                {name}<ChevronDown />
            </button>}
        <span className="wb-spacer" />
        <button type="button" className={'wb-icon-btn' + (recording ? ' is-recording' : '')} title={recording ? 'Stop recording' : 'Record this session (voice and drawing)'} onClick={onRecord}><RecordIcon /></button>
        <button type="button" className={'wb-icon-btn' + (presenting ? ' is-active' : '')} title="Present with progressive reveal" onClick={onPresent}><PresentIcon /></button>
        <span className="wb-saved">Saved</span>
        <div className="wb-settings" ref={settingsRef}>
            <button type="button" className="wb-icon-btn" title="Settings" onClick={() => setSettingsOpen((open) => !open)}><SettingsIcon /></button>
            {settingsOpen && <div className="wb-popover">
                <div className="wb-popover-label">Background</div>
                <div className="wb-segment">
                    {BACKGROUND_LABELS.map((item) => <button
                        key={item.kind}
                        type="button"
                        className={item.kind === background ? 'is-active' : ''}
                        onClick={() => onBackground(item.kind)}
                    >{item.label}</button>)}
                </div>
                <div className="wb-popover-label">Board</div>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onExport(); }}>Export as image (PNG)</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onExportTransparent(); }}>Export as image (transparent PNG)</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onExportPdf(); }}>Export as PDF</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onExportSvg(); }}>Export as vector (SVG)</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onPrint(); }}>Print the board</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onSearch(); }}>Search all boards</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onLesson(); }}>Generate lesson</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onCopyImage(); }}>Copy board as image</button>
                <div className="wb-popover-label">Help</div>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onTour(); }}>Take a tour</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onVersions(); }}>Version history</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onPacks(); }}>Lesson packs</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onReadAloud(); }}>{readingAloud ? 'Stop reading the board' : 'Read the board aloud'}</button>
                <button type="button" className="wb-menu-item" onClick={() => { setSettingsOpen(false); onRecordings(); }}>Recordings</button>
                <p className="wb-popover-note">Single-user build. Nothing leaves this device.</p>
            </div>}
        </div>
    </header>;
}
