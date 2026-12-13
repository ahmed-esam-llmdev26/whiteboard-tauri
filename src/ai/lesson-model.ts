/** Typed front door for the plain ESM lesson modules the node scripts also import. */
import type { RagBlock } from './rag';
// @ts-expect-error - lesson-flow.mjs has no types of its own; the shapes are declared here
import * as flow from './lesson-flow.mjs';

export type LessonQuestion = { question: string; answer: string };

export type LessonScore = {
    summary_lines: number;
    summary_grounded: number;
    questions: number;
    answers_on_board: number;
    summary_rate: number;
    answer_rate: number;
};

export type LessonResult = {
    source: 'model' | 'extractive';
    model: string | null;
    summary: string[];
    questions: LessonQuestion[];
    score: LessonScore | null;
    seconds: number | null;
    notice: string | null;
    reason: string | null;
};

export type LessonRunner = (prompt: string) => Promise<{ ok: boolean; output?: string; reason?: string; seconds?: number }>;

export const generateLesson = flow.generateLesson as (blocks: RagBlock[], runner: LessonRunner) => Promise<LessonResult>;
export const MODEL_NAME = flow.MODEL_NAME as string;
export const MODEL_BYTES = flow.MODEL_BYTES as number;
export const NO_MODEL_NOTICE = flow.NO_MODEL_NOTICE as string;
