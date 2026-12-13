// Checks that every lesson line and answer really exists on the board.
import { chunkBoard } from '../src/ai/rag.mjs';
import { buildLesson } from '../src/ai/lesson.mjs';

const boards = [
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
];

const blocks = boards.flatMap((board) => chunkBoard(board));
const lesson = buildLesson(blocks);
const boardText = blocks.map((block) => block.text.toLowerCase()).join('\n');

const pointsGrounded = lesson.points.filter((point) => boardText.includes(point.text.toLowerCase().slice(0, 30))).length;
const answersGrounded = lesson.questions.filter((question) => boardText.includes(String(question.answer).toLowerCase())).length;

console.log(JSON.stringify({
    blocks: blocks.length,
    summary_points: lesson.points.length,
    summary_grounded: pointsGrounded,
    questions: lesson.questions.length,
    answers_found_on_board: answersGrounded,
    sample: lesson.questions.slice(0, 2),
}, null, 2));
