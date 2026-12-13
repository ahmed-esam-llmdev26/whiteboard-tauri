/**
 * One path from a board to a lesson. The local model writes it when the model is
 * installed; the extractive lesson in lesson.mjs covers every other case, so the
 * button always answers.
 */
import { buildLesson } from './lesson.mjs';
import { buildLessonPrompt, parseLessonJson, scoreLesson } from './lesson-llm.mjs';

export const MODEL_NAME = 'MiniCPM5-2B-Q4_K_M';
export const MODEL_BYTES = 1_561_318_368;
export const NO_MODEL_NOTICE =
    `Written without the model. Download ${MODEL_NAME} (1.56 GB) to have it write the lesson.`;

function extractive(blocks, reason) {
    const lesson = buildLesson(blocks);
    return {
        source: 'extractive',
        model: null,
        summary: lesson.points.map((point) => point.text),
        questions: lesson.questions.map((entry) => ({ question: entry.question, answer: entry.answer })),
        score: null,
        seconds: null,
        notice: NO_MODEL_NOTICE,
        reason: reason ?? null,
    };
}

/**
 * Asks the model for a lesson and checks it against the board. Anything short of
 * a usable answer falls back to the extractive lesson, with the reason kept.
 * @param {Array<{text: string}>} blocks
 * @param {(prompt: string) => Promise<{ok: boolean, output?: string, reason?: string, seconds?: number}>} runner
 */
export async function generateLesson(blocks, runner) {
    if (!blocks.length) return extractive(blocks, 'the board is empty');

    let run;
    try {
        run = await runner(buildLessonPrompt(blocks));
    } catch (error) {
        return extractive(blocks, `the model did not run: ${error?.message ?? error}`);
    }
    if (!run || !run.ok || !run.output) {
        return extractive(blocks, run?.reason ?? 'the model did not answer');
    }

    const parsed = parseLessonJson(run.output);
    if (!parsed) return extractive(blocks, 'the model did not answer with JSON');

    const summary = (Array.isArray(parsed.summary) ? parsed.summary : [])
        .map((line) => String(line ?? '').trim())
        .filter(Boolean);
    const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .map((entry) => ({ question: String(entry?.question ?? '').trim(), answer: String(entry?.answer ?? '').trim() }))
        .filter((entry) => entry.question && entry.answer);
    const score = scoreLesson(parsed, blocks);

    if (summary.length < 3 || questions.length < 3 || score.answers_on_board < questions.length) {
        return extractive(blocks, 'the model answer did not hold up against the board');
    }

    return {
        source: 'model',
        model: MODEL_NAME,
        summary,
        questions,
        score,
        seconds: run.seconds ?? null,
        notice: null,
        reason: null,
    };
}
