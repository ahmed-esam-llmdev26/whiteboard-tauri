import { useEffect, useMemo } from 'react';
import { StoredRecording } from '../storage';

type Props = { recording: StoredRecording; onClose: () => void };

export function RecordingModal({ recording, onClose }: Props) {
    const url = useMemo(() => URL.createObjectURL(recording.blob), [recording]);
    useEffect(() => () => URL.revokeObjectURL(url), [url]);
    const size = (recording.blob.size / (1024 * 1024)).toFixed(1);
    return <div className="wb-modal-backdrop" onMouseDown={onClose}>
        <div className="wb-modal wb-recording" onMouseDown={(event) => event.stopPropagation()}>
            <div className="wb-modal-head">
                <span>{recording.name}</span>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>
            <video className="wb-recording-video" src={url} controls autoPlay />
            <div className="wb-recording-foot">
                <span className="wb-tour-count">{Math.round(recording.duration)}s · {size} MB · {recording.mime.includes('webm') ? 'WebM' : recording.mime}</span>
                <span className="wb-spacer" />
                <a className="wb-tour-btn" href={url} download={recording.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.webm'}>Download</a>
                <button type="button" className="wb-tour-btn is-primary" onClick={onClose}>Done</button>
            </div>
        </div>
    </div>;
}
