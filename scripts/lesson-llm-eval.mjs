// Scores a lesson written by the local model against the same rules as the
// extractive one, on the same boards.
//   node scripts/lesson-llm-eval.mjs <model-output.txt> [seconds]
import { readFileSync } from 'node:fs';
import { chunkBoard } from '../src/ai/rag.mjs';
import { buildLesson } from '../src/ai/lesson.mjs';
import { parseLessonJson, scoreLesson } from '../src/ai/lesson-llm.mjs';

import { BOARDS } from './lesson-boards.mjs';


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
