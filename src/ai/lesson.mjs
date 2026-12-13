/**
 * Turns a board into a lesson: a short structured summary and a handful of
 * questions with answers, all taken from what is actually on the board.
 * No model and no network: this is extraction, so every sentence it prints can
 * be found on the board it came from.
 */

const STOP = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'has', 'have', 'had',
    'not', 'but', 'you', 'your', 'our', 'its', 'into', 'than', 'then', 'them', 'they', 'there', 'here',
    'what', 'when', 'where', 'which', 'who', 'how', 'why', 'does', 'did', 'can', 'could', 'should',
    'about', 'after', 'before', 'over', 'under', 'again', 'more', 'most', 'some', 'such', 'only',
]);

function words(text) {
    return (text.toLowerCase().match(/[a-z0-9][a-z0-9'-]{1,}/g) ?? []).filter((word) => !STOP.has(word));
}

function sentences(text) {
    return text
        .split(/\n|(?<=[.!?])\s+/)
        .map((line) => line.trim())
        .filter((line) => line.length > 2);
}

/** A term is a word or number that carries meaning on this board. */
export function keyTerms(blocks, limit = 12) {
    const counts = new Map();
    for (const block of blocks) {
        for (const word of words(block.text)) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, limit)
        .map(([term, count]) => ({ term, count }));
}

/**
 * Summary: one line per block that carries the most distinct key terms, so the
 * lesson opens with what the board is actually about.
 */
export function summarize(blocks, maxPoints = 6) {
    const terms = keyTerms(blocks, 16).map((entry) => entry.term);
    const scored = blocks.map((block) => {
        const text = block.text.toLowerCase();
        const hits = terms.filter((term) => text.includes(term));
        const distinct = new Set(hits).size;
        return { block, score: distinct * 10 + Math.min(block.text.length, 120) / 120 };
    });
    scored.sort((a, b) => b.score - a.score);
    const picked = scored.slice(0, maxPoints).map((entry) => entry.block);
    return {
        title: picked[0]?.boardName ?? 'Lesson',
        points: picked.map((block) => ({ text: block.text.replace(/\s+/g, ' ').trim(), blockId: block.id })),
        terms: terms.slice(0, 10),
    };
}

/**
 * Questions: each one hides a key term inside a sentence that really exists on
 * the board, so the answer is checkable against the board.
 */
export function makeQuestions(blocks, terms, count = 5) {
    const pool = [];
    for (const block of blocks) {
        for (const sentence of sentences(block.text)) {
            for (const term of terms) {
                if (new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentence)) {
                    pool.push({ sentence, term, blockId: block.id, boardName: block.boardName });
                    break;
                }
            }
        }
    }

    const chosen = [];
    const seenTerms = new Set();
    for (const entry of pool) {
        if (seenTerms.has(entry.term)) continue;
        seenTerms.add(entry.term);
        const masked = entry.sentence.replace(new RegExp(entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '____');
        chosen.push({
            question: `Fill in the blank: ${masked}`,
            answer: entry.term,
            source: entry.sentence,
            blockId: entry.blockId,
            boardName: entry.boardName,
        });
        if (chosen.length >= count) break;
    }

    // A small board runs out of distinct terms before it runs out of sentences.
    if (chosen.length < count) {
        const usedSentences = new Set(chosen.map((entry) => entry.source));
        for (const entry of pool) {
            if (chosen.length >= count) break;
            if (usedSentences.has(entry.sentence)) continue;
            usedSentences.add(entry.sentence);
            const masked = entry.sentence.replace(new RegExp(entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '____');
            chosen.push({
                question: `Fill in the blank: ${masked}`,
                answer: entry.term,
                source: entry.sentence,
                blockId: entry.blockId,
                boardName: entry.boardName,
            });
        }
    }

    return chosen;
}

export function buildLesson(blocks, options = {}) {
    const summary = summarize(blocks, options.maxPoints ?? 6);
    return {
        title: summary.title,
        points: summary.points,
        terms: summary.terms,
        questions: makeQuestions(blocks, summary.terms, options.questions ?? 5),
    };
}
