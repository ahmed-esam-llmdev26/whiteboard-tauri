// Prints the lesson prompt for the boards in lesson-llm-eval.mjs, so CI can feed
// it to llama.cpp.
import { chunkBoard } from '../src/ai/rag.mjs';
import { buildLessonPrompt } from '../src/ai/lesson-llm.mjs';
import { BOARDS } from './lesson-llm-eval.mjs';

const blocks = BOARDS.flatMap((board) => chunkBoard(board));
process.stdout.write(buildLessonPrompt(blocks));
