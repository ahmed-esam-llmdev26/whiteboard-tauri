// Scores a lesson written by the local model against the same rules as the
// extractive one, on the same boards.
//   node scripts/lesson-llm-eval.mjs <model-output.txt> [seconds]
import { readFileSync } from 'node:fs';
import { chunkBoard } from '../src/ai/rag.mjs';
import { buildLesson } from '../src/ai/lesson.mjs';
import { parseLessonJson, scoreLesson } from '../src/ai/lesson-llm.mjs';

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

const blocks = BOARDS.flatMap((board) => chunkBoard(board));
const output = readFileSync(process.argv[2], 'utf8');
const seconds = Number(process.argv[3] ?? 0);
const parsed = parseLessonJson(output);
const model = parsed ? scoreLesson(parsed, blocks) : { summary_lines: 0, summary_grounded: 0, questions: 0, answers_on_board: 0, summary_rate: 0, answer_rate: 0 };

const baseline = buildLesson(blocks);
const baselineScore = {
    summary_lines: baseline.points.length,
    questions: baseline.questions.length,
    answers_on_board: baseline.questions.filter((q) => blocks.map((b) => b.text.toLowerCase()).join('\n').includes(String(q.answer).toLowerCase())).length,
};

console.log(JSON.stringify({
    parsed: Boolean(parsed),
    model,
    baseline: baselineScore,
    generation_seconds: seconds,
    sample_questions: (parsed?.questions ?? []).slice(0, 3),
}, null, 2));
