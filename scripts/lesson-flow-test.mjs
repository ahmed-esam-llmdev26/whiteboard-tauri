// Checks the one path from a board to a lesson: the model answer when it holds
// up, the extractive lesson when the model is missing, broken or wrong.
import assert from 'node:assert/strict';
import { chunkBoard } from '../src/ai/rag.mjs';
import { generateLesson, NO_MODEL_NOTICE } from '../src/ai/lesson-flow.mjs';
import { BOARDS } from './lesson-boards.mjs';

const blocks = BOARDS.flatMap((board) => chunkBoard(board));
const board = blocks.map((block) => block.text).join(' ');

// A model answer built out of board text, the way the grammar-shaped reply looks.
const goodReply = JSON.stringify({
    summary: [
        'Photosynthesis turns light into chemical energy',
        'Inputs: light, carbon dioxide, water',
        'Outputs: glucose and oxygen',
        'Chloroplast holds the thylakoid membrane',
    ],
    questions: [
        { question: 'What does photosynthesis turn light into?', answer: 'chemical energy' },
        { question: 'What are the inputs?', answer: 'light, carbon dioxide, water' },
        { question: 'What are the outputs?', answer: 'glucose and oxygen' },
        { question: 'Where is the thylakoid membrane?', answer: 'Chloroplast holds the thylakoid membrane' },
        { question: 'What holds the thylakoid membrane?', answer: 'Chloroplast' },
    ],
});

const fromModel = await generateLesson(blocks, async () => ({ ok: true, output: goodReply, seconds: 20.9 }));
assert.equal(fromModel.source, 'model');
assert.equal(fromModel.summary.length, 4);
assert.equal(fromModel.questions.length, 5);
assert.equal(fromModel.score.answers_on_board, 5);
assert.equal(fromModel.notice, null);
assert.ok(fromModel.seconds > 0);

const notInstalled = await generateLesson(blocks, async () => ({ ok: false, reason: 'the lesson model is not installed' }));
assert.equal(notInstalled.source, 'extractive');
assert.ok(notInstalled.questions.length >= 5);
assert.equal(notInstalled.notice, NO_MODEL_NOTICE);
assert.match(notInstalled.reason, /not installed/);
// Every extractive answer is on the board it came from.
for (const entry of notInstalled.questions) {
    assert.ok(board.toLowerCase().includes(String(entry.answer).toLowerCase()), `answer not on the board: ${entry.answer}`);
}

const broken = await generateLesson(blocks, async () => ({ ok: true, output: 'the model rambled instead' }));
assert.equal(broken.source, 'extractive');
assert.match(broken.reason, /JSON/);

const wrong = await generateLesson(blocks, async () => ({
    ok: true,
    output: JSON.stringify({ summary: ['Made up line one', 'Made up line two', 'Made up line three'], questions: [
        { question: 'q1', answer: 'not on the board at all' },
        { question: 'q2', answer: 'also invented' },
        { question: 'q3', answer: 'invented too' },
    ] }),
}));
assert.equal(wrong.source, 'extractive');
assert.match(wrong.reason, /did not hold up/);

const crashed = await generateLesson(blocks, async () => { throw new Error('boom'); });
assert.equal(crashed.source, 'extractive');
assert.match(crashed.reason, /boom/);

console.log(JSON.stringify({
    model_path: { source: fromModel.source, summary_lines: fromModel.summary.length, questions: fromModel.questions.length, answers_on_board: fromModel.score.answers_on_board },
    fallback_when_missing: { source: notInstalled.source, questions: notInstalled.questions.length, notice: notInstalled.notice },
    fallback_reasons: [broken.reason, wrong.reason, crashed.reason],
}, null, 2));
