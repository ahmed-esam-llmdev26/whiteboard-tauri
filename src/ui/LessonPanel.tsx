import { useState } from 'react';
import { LessonResult, MODEL_NAME } from '../ai/lesson-model';
import { LessonModelStatus } from '../desktop/lesson';

type Props = {
    status: LessonModelStatus;
    busy: string;
    result: LessonResult | null;
    onClose: () => void;
    onInstall: () => void;
    onGenerate: () => void;
};

function gigabytes(bytes: number): string {
    return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

function asText(result: LessonResult): string {
    const lines = result.summary.map((line) => `- ${line}`);
    const questions = result.questions.map((entry, index) => `${index + 1}. ${entry.question}\n   ${entry.answer}`);
    return [result.summary.length ? 'Summary' : '', ...lines, '', 'Questions', ...questions].join('\n').trim();
}

/** The lesson for this board: written by the local model when it is installed,
 * and by the extractive reader when it is not. */
export function LessonPanel({ status, busy, result, onClose, onInstall, onGenerate }: Props) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        if (!result) return;
        try {
            await navigator.clipboard.writeText(asText(result));
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
        } catch {
            setCopied(false);
        }
    };

    return (
        <div className="wb-lesson-panel" role="dialog" aria-label="Lesson from this board">
            <div className="wb-lesson-head">
                <strong>Lesson</strong>
                <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
            </div>

            <p className="wb-lesson-model">
                {status.ready
                    ? `${MODEL_NAME} is installed and runs on this device.`
                    : 'The lesson model is not installed. Lessons are written by the built-in reader until it is.'}
            </p>
            {!status.ready && <button
                type="button"
                className="wb-lesson-install"
                onClick={onInstall}
                disabled={busy === 'installing'}
            >
                {busy === 'installing'
                    ? 'Downloading the runner and the model…'
                    : `Download the model (${gigabytes(status.expectedBytes)})`}
            </button>}
            {!status.ready && <p className="wb-lesson-fine">
                One download, kept in this app's data folder. Nothing is uploaded.
            </p>}

            <button
                type="button"
                className="wb-lesson-generate"
                onClick={onGenerate}
                disabled={busy === 'writing'}
            >
                {busy === 'writing' ? 'Writing the lesson…' : 'Write the lesson'}
            </button>

            {result && <div className="wb-lesson-body">
                <p className={'wb-lesson-source' + (result.source === 'model' ? ' is-model' : '')}>
                    {result.source === 'model'
                        ? `Written by ${result.model}${result.seconds ? ` in ${result.seconds.toFixed(1)} s` : ''}.`
                        : result.notice}
                </p>
                <ul className="wb-lesson-points">
                    {result.summary.map((line, index) => <li key={index} className="wb-lesson-point">{line}</li>)}
                </ul>
                <ol className="wb-lesson-questions">
                    {result.questions.map((entry, index) => <li key={index} className="wb-lesson-question">
                        <span className="wb-lesson-ask">{entry.question}</span>
                        <span className="wb-lesson-answer">{entry.answer}</span>
                    </li>)}
                </ol>
                <button type="button" className="wb-lesson-copy" onClick={() => { void copy(); }}>
                    {copied ? 'Copied' : 'Copy the lesson'}
                </button>
            </div>}
        </div>
    );
}
