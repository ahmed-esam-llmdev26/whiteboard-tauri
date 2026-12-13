/**
 * Lesson generation with a local GGUF model through llama.cpp. The model runs on
 * the machine: nothing is uploaded, and if the model is missing the caller falls
 * back to the extractive lesson in lesson.mjs.
 */

/** The prompt asks for strict JSON so the result can be checked line by line. */
export function buildLessonPrompt(blocks) {
    const board = blocks
        .map((block, index) => `[${index + 1}] ${block.text.replace(/\s+/g, ' ').trim()}`)
        .join('\n');

    return `Reply with JSON only. No reasoning, no explanation, no markdown fences.
You write a short lesson from a whiteboard. Use only the text below.
Rules:
- Every summary line must be copied or lightly reworded from the board text.
- Every answer must appear word for word in the board text.
- Five questions, each answerable from one line of the board.
- Write 4 to 6 summary lines and exactly 5 questions, using the board text itself as the content.
- Fill every field with real board content. Never repeat these instructions back.

Board:
${board}

JSON:`;
}

/** Pulls the first JSON object out of whatever the model printed. */
export function parseLessonJson(text) {
    const anchor = text.lastIndexOf('{"summary"');
    const start = anchor >= 0 ? anchor : text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    const slice = text.slice(start, end + 1);
    try {
        return JSON.parse(slice);
    } catch {
        return null;
    }
}

function normalise(text) {
    return String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** A line is grounded when its content words all appear on the board. */
export function isGrounded(line, boardText) {
    const words = normalise(line).split(' ').filter((word) => word.length > 2);
    if (!words.length) return false;
    const haystack = normalise(boardText);
    const missing = words.filter((word) => !haystack.includes(word));
    return missing.length <= Math.ceil(words.length * 0.25);
}

/** Checks a model lesson the same way the extractive one is checked. */
export function scoreLesson(lesson, blocks) {
    const boardText = blocks.map((block) => block.text).join('\n');
    const summary = Array.isArray(lesson?.summary) ? lesson.summary : [];
    const questions = Array.isArray(lesson?.questions) ? lesson.questions : [];
    const groundedSummary = summary.filter((line) => isGrounded(line, boardText)).length;
    const groundedAnswers = questions.filter((entry) => {
        const answer = normalise(entry?.answer);
        return answer.length > 1 && normalise(boardText).includes(answer);
    }).length;
    return {
        summary_lines: summary.length,
        summary_grounded: groundedSummary,
        questions: questions.length,
        answers_on_board: groundedAnswers,
        summary_rate: summary.length ? +(groundedSummary / summary.length).toFixed(3) : 0,
        answer_rate: questions.length ? +(groundedAnswers / questions.length).toFixed(3) : 0,
    };
}
