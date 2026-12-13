// Boards used by both the prompt writer and the scorer.
export const BOARDS = [
    { id: 'b1', name: 'Photosynthesis, lesson 3', objects: [
        { id: 't1', kind: 'text', x: 0, y: 0, w: 500, h: 40, text: 'Photosynthesis turns light into chemical energy' },
        { id: 'n1', kind: 'note', x: 0, y: 100, w: 200, h: 150, text: 'Inputs: light, carbon dioxide, water' },
        { id: 'n2', kind: 'note', x: 300, y: 100, w: 200, h: 150, text: 'Outputs: glucose and oxygen' },
        { id: 'n3', kind: 'note', x: 600, y: 100, w: 200, h: 150, text: 'Chloroplast holds the thylakoid membrane' },
    ] },
    { id: 'b2', name: 'Sprint 14 planning', objects: [
        { id: 't1', kind: 'text', x: 0, y: 0, w: 500, h: 40, text: 'Cut checkout latency below 300 ms' },
        { id: 'n1', kind: 'note', x: 0, y: 100, w: 200, h: 150, text: 'Payment sandbox is flaky, needs a fallback' },
        { id: 'n2', kind: 'note', x: 300, y: 100, w: 200, h: 150, text: 'Mona owns the latency work' },
    ] },
    { id: 'b3', name: 'World War II timeline', objects: [
        { id: 't1', kind: 'text', x: 0, y: 0, w: 500, h: 40, text: 'World War II, key dates' },
        { id: 'n1', kind: 'note', x: 0, y: 100, w: 200, h: 150, text: '1 September 1939: Germany invades Poland' },
        { id: 'n2', kind: 'note', x: 300, y: 100, w: 200, h: 150, text: '7 December 1941: Pearl Harbor attack' },
        { id: 'n3', kind: 'note', x: 600, y: 100, w: 200, h: 150, text: '6 June 1944: D-Day landings in Normandy' },
    ] },
];
