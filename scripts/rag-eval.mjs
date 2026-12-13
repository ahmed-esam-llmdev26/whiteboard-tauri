// Retrieval quality of the local index: builds sample boards, indexes them, and
// scores 15 questions whose answer lives in a known block.
//   node --experimental-sqlite scripts/rag-eval.mjs
import { DatabaseSync } from 'node:sqlite';
import { chunkBoard, blockDocument, createEmbedder, RagIndex } from '../src/ai/rag.mjs';

const note = (id, x, y, text) => ({ id, kind: 'note', x, y, w: 200, h: 150, text, color: '#fff3b8' });
const text = (id, x, y, value) => ({ id, kind: 'text', x, y, w: 600, h: 40, text: value });
const quiz = (id, x, y, question, answer) => ({ id, kind: 'quiz', x, y, w: 300, h: 200, question, answer });

const boards = [
    {
        id: 'b-photosynthesis', name: 'Photosynthesis, lesson 3',
        objects: [
            text('t1', 100, 80, 'Photosynthesis, lesson 3'),
            note('n1', 100, 200, 'Inputs: light, carbon dioxide, water'),
            note('n2', 320, 200, 'Outputs: glucose and oxygen'),
            note('n3', 540, 200, 'Happens in the chloroplast, in the thylakoid membrane'),
            quiz('q1', 800, 200, 'Which gas does the plant take in?', 'Carbon dioxide'),
        ],
    },
    {
        id: 'b-sprint', name: 'Sprint 14 planning',
        objects: [
            text('t1', 100, 80, 'Sprint 14 planning — checkout team'),
            note('n1', 100, 200, 'Goal: cut checkout latency below 300 ms'),
            note('n2', 320, 200, 'Risk: payment provider sandbox is flaky'),
            note('n3', 540, 200, 'Owner of the latency work: Mona'),
            quiz('q1', 800, 200, 'What is the sprint goal?', 'Checkout latency under 300 ms'),
        ],
    },
    {
        id: 'b-ww2', name: 'World War II timeline',
        objects: [
            text('t1', 100, 80, 'World War II, key dates'),
            note('n1', 100, 200, '1 September 1939: Germany invades Poland'),
            note('n2', 320, 200, '7 December 1941: Pearl Harbor attack'),
            note('n3', 540, 200, '6 June 1944: D-Day landings in Normandy'),
            note('n4', 760, 200, '8 May 1945: victory in Europe'),
        ],
    },
    {
        id: 'b-recipe', name: 'Sourdough schedule',
        objects: [
            text('t1', 100, 80, 'Sourdough, one loaf'),
            note('n1', 100, 200, 'Starter: 50 g flour, 50 g water, 12 hours'),
            note('n2', 320, 200, 'Dough: 500 g flour, 350 g water, 100 g starter, 10 g salt'),
            note('n3', 540, 200, 'Bake at 250 C for 20 minutes lid on, 20 minutes lid off'),
        ],
    },
    {
        id: 'b-onboarding', name: 'New hire onboarding',
        objects: [
            text('t1', 100, 80, 'First week for a new engineer'),
            note('n1', 100, 200, 'Day 1: laptop, accounts, security training'),
            note('n2', 320, 200, 'Day 2: run the service locally, ship a one line fix'),
            note('n3', 540, 200, 'Day 3: pair with the on call engineer'),
            note('n4', 760, 200, 'Week 1 review with the manager on Friday'),
        ],
    },
    {
        id: 'b-budget', name: 'Q1 budget review',
        objects: [
            text('t1', 100, 80, 'Q1 budget review, marketing'),
            note('n1', 100, 200, 'Spend so far: 42,000 of 60,000'),
            note('n2', 320, 200, 'Paid search returns 3.1x, display returns 1.2x'),
            note('n3', 540, 200, 'Move 8,000 from display to paid search in March'),
        ],
    },
    {
        id: 'b-api', name: 'API design notes',
        objects: [
            text('t1', 100, 80, 'Public API, version 2'),
            note('n1', 100, 200, 'Rate limit: 100 requests per minute per key'),
            note('n2', 320, 200, 'Pagination uses cursor, not offset'),
            note('n3', 540, 200, 'Breaking changes ship behind a new version path'),
            quiz('q1', 800, 200, 'How is pagination done?', 'Cursor based'),
        ],
    },
    {
        id: 'b-interview', name: 'Interview loop design',
        objects: [
            text('t1', 100, 80, 'Backend interview loop'),
            note('n1', 100, 200, 'Stage 1: 45 minute screen on one real bug'),
            note('n2', 320, 200, 'Stage 2: system design, 60 minutes'),
            note('n3', 540, 200, 'Stage 3: values interview with the manager'),
            note('n4', 760, 200, 'Decision within 48 hours of the last stage'),
        ],
    },
];

// Each question names the block that holds its answer.
const questions = [
    { q: 'what gas does the plant take in', target: 'b-photosynthesis:q1' },
    { q: 'where in the cell does photosynthesis happen', target: 'b-photosynthesis:notes:n3' },
    { q: 'what are the outputs of photosynthesis', target: 'b-photosynthesis:notes:n2' },
    { q: 'what is the sprint goal', target: 'b-sprint:q1' },
    { q: 'who owns the latency work', target: 'b-sprint:notes:n3' },
    { q: 'when did Germany invade Poland', target: 'b-ww2:notes:n1' },
    { q: 'when was D-Day', target: 'b-ww2:notes:n3' },
    { q: 'how long does the sourdough starter take', target: 'b-recipe:notes:n1' },
    { q: 'at what temperature do I bake the bread', target: 'b-recipe:notes:n3' },
    { q: 'what does a new engineer do on day two', target: 'b-onboarding:notes:n2' },
    { q: 'how much of the marketing budget is left', target: 'b-budget:notes:n1' },
    { q: 'which channel returns more, paid search or display', target: 'b-budget:notes:n2' },
    { q: 'what is the rate limit on the public API', target: 'b-api:notes:n1' },
    { q: 'how does pagination work in the API', target: 'b-api:q1' },
    { q: 'how long is the system design interview', target: 'b-interview:notes:n2' },
];

const db = new DatabaseSync(':memory:');
const index = new RagIndex(db);
const embedder = await createEmbedder({ cacheDir: process.env.XENOVA_CACHE ?? '/tmp/xenova' });

const started = Date.now();
const blocks = boards.flatMap((board) => chunkBoard(board));
const vectors = await embedder.embed(blocks.map(blockDocument));
index.add(blocks, vectors);
const indexMs = Date.now() - started;

let hitsAt1 = 0;
let hitsAt3 = 0;
let hitsAt5 = 0;
let reciprocalRank = 0;
const misses = [];

for (const question of questions) {
    const [vector] = await embedder.embed([question.q]);
    const results = index.search(vector, 5);
    const rank = results.findIndex((result) => result.id === question.target) + 1;
    if (rank === 1) hitsAt1 += 1;
    if (rank > 0 && rank <= 3) hitsAt3 += 1;
    if (rank > 0 && rank <= 5) hitsAt5 += 1;
    if (rank > 0) reciprocalRank += 1 / rank;
    if (rank !== 1) misses.push({ q: question.q, rank, top: results[0]?.text.slice(0, 60) });
}

const report = {
    boards: boards.length,
    blocks: blocks.length,
    questions: questions.length,
    index_ms: indexMs,
    recall_at_1: +(hitsAt1 / questions.length).toFixed(3),
    recall_at_3: +(hitsAt3 / questions.length).toFixed(3),
    recall_at_5: +(hitsAt5 / questions.length).toFixed(3),
    mrr: +(reciprocalRank / questions.length).toFixed(3),
};
console.log(JSON.stringify(report, null, 2));
if (process.argv.includes('--verbose')) console.log(JSON.stringify(misses, null, 2));
