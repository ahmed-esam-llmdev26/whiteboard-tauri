import { useEffect, useRef, useState } from 'react';

type Tip = { text: string; x: number; y: number; below: boolean };

/**
 * One tooltip for the whole app. Controls keep a plain title attribute, which is moved out of
 * the DOM while the tooltip is up so the browser's own bubble never doubles it.
 */
export function TooltipLayer() {
    const [tip, setTip] = useState<Tip | null>(null);
    const timer = useRef<number | null>(null);
    const owner = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const stop = () => {
            if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
            if (owner.current) {
                const text = owner.current.dataset.tip;
                if (text) owner.current.setAttribute('title', text);
                delete owner.current.dataset.tip;
                owner.current = null;
            }
            setTip(null);
        };
        const over = (event: MouseEvent) => {
            const target = (event.target as HTMLElement | null)?.closest('[title]') as HTMLElement | null;
            if (!target) { stop(); return; }
            if (owner.current === target) return;
            stop();
            const text = target.getAttribute('title') || '';
            if (!text) return;
            owner.current = target;
            target.dataset.tip = text;
            target.removeAttribute('title');
            timer.current = window.setTimeout(() => {
                const rect = target.getBoundingClientRect();
                const below = rect.bottom + 34 < window.innerHeight;
                setTip({
                    text,
                    x: Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90),
                    y: below ? rect.bottom + 8 : rect.top - 8,
                    below,
                });
            }, 450);
        };
        document.addEventListener('mouseover', over);
        document.addEventListener('mousedown', stop);
        document.addEventListener('keydown', stop);
        window.addEventListener('blur', stop);
        return () => {
            document.removeEventListener('mouseover', over);
            document.removeEventListener('mousedown', stop);
            document.removeEventListener('keydown', stop);
            window.removeEventListener('blur', stop);
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, []);

    if (!tip) return null;
    return <div
        className={'wb-tooltip' + (tip.below ? '' : ' is-above')}
        style={{ left: tip.x, top: tip.y }}
        role="tooltip"
    >{tip.text}</div>;
}
