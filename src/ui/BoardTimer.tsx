import { useEffect, useRef, useState } from 'react';

/** A short chime built from an oscillator, so the app stays offline and asset-free. */
function chime(volume: number) {
    try {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        const context = new AudioCtor();
        const now = context.currentTime;
        [0, 0.28, 0.56].forEach((offset, index) => {
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.value = index === 2 ? 1320 : 880;
            gain.gain.setValueAtTime(0, now + offset);
            gain.gain.linearRampToValueAtTime(volume, now + offset + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
            oscillator.connect(gain).connect(context.destination);
            oscillator.start(now + offset);
            oscillator.stop(now + offset + 0.26);
        });
        window.setTimeout(() => { void context.close(); }, 1400);
    } catch {
        // A missing audio device must never break the timer.
    }
}

type Props = { large?: boolean };

/** A small teaching timer: counts up, or counts down from a preset, without leaving the board. */
export function BoardTimer({ large = false }: Props) {
    const [running, setRunning] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [target, setTarget] = useState(0);
    const [muted, setMuted] = useState(false);
    const timer = useRef<number | null>(null);
    const chimed = useRef(false);

    useEffect(() => {
        if (!running) return;
        timer.current = window.setInterval(() => {
            setSeconds((value) => {
                const next = target ? Math.max(0, value - 1) : value + 1;
                if (target && next === 0) setRunning(false);
                return next;
            });
        }, 1000);
        return () => { if (timer.current) window.clearInterval(timer.current); };
    }, [running, target]);

    useEffect(() => {
        if (!target) { chimed.current = false; return; }
        if (seconds === 0 && !chimed.current) {
            chimed.current = true;
            if (!muted) chime(0.22);
        }
        if (seconds > 0) chimed.current = false;
    }, [seconds, target, muted]);

    const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const done = target > 0 && seconds === 0;

    return <>
        <div className={'wb-timer' + (done ? ' is-done' : '')}>
            <span className="wb-timer-clock">{label}</span>
            <button type="button" title={running ? 'Pause timer' : 'Start timer'} onClick={() => setRunning((value) => !value)}>{running ? 'Pause' : 'Start'}</button>
            <button type="button" title="Reset to zero" onClick={() => { setRunning(false); setSeconds(target); }}>Reset</button>
            {[0, 60, 300, 600].map((preset) => <button
                key={preset}
                type="button"
                className={'wb-timer-preset' + (target === preset ? ' is-active' : '')}
                title={preset === 0 ? 'Count up' : `Count down from ${preset / 60} min`}
                onClick={() => { setTarget(preset); setSeconds(preset); setRunning(false); }}
            >{preset === 0 ? 'Up' : preset / 60 + 'm'}</button>)}
            <button
                type="button"
                className={'wb-timer-preset' + (muted ? '' : ' is-active')}
                title={muted ? 'Chime is off' : 'Chime when the countdown ends'}
                onClick={() => setMuted((value) => !value)}
            >{muted ? '🔇' : '🔔'}</button>
        </div>
        {large && target > 0 && <div className={'wb-timer-big' + (done ? ' is-done' : '')}>{label}</div>}
    </>;
}
