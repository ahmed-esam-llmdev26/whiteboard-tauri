import { useEffect, useRef } from 'react';
import { ReactionName } from '../model/types';
import { REACTIONS, drawReaction } from '../canvas/reactions';

type Props = { onPick: (name: ReactionName) => void; onClose: () => void };

function Glyph({ name }: { name: ReactionName }) {
    const ref = useRef<HTMLCanvasElement | null>(null);
    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = 32 * dpr;
        canvas.height = 32 * dpr;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, 32, 32);
        drawReaction(ctx, name, 2, 2, 28);
    }, [name]);
    return <canvas ref={ref} style={{ width: 32, height: 32 }} />;
}

export function ReactionPicker({ onPick, onClose }: Props) {
    return <div className="wb-create wb-reactions-panel">
        <div className="wb-create-head">
            <span>Reactions</span>
            <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
        </div>
        <div className="wb-reaction-grid">
            {REACTIONS.map((reaction) => <button
                key={reaction.name}
                type="button"
                className="wb-reaction"
                title={reaction.label}
                onClick={() => onPick(reaction.name)}
            ><Glyph name={reaction.name} /></button>)}
        </div>
    </div>;
}
