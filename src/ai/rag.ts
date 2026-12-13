/** Typed front door for the plain ESM module the node scripts also import. */
import type { BoardDoc } from '../model/types';
// @ts-expect-error - rag.mjs has no types of its own; the shapes are declared here
import * as rag from './rag.mjs';

export type RagBlock = {
    id: string;
    boardId: string;
    boardName: string;
    kind: string;
    text: string;
    x: number;
    y: number;
};

export type ScoredBlock = RagBlock & { score: number };

export type Embedder = {
    dimensions: number;
    embed(texts: string[]): Promise<Float32Array[]>;
};

export const chunkBoard = rag.chunkBoard as (doc: BoardDoc) => RagBlock[];
export const blockDocument = rag.blockDocument as (block: RagBlock) => string;
export const createEmbedder = rag.createEmbedder as (options?: { model?: string; cacheDir?: string }) => Promise<Embedder>;
export const MemoryIndex = rag.MemoryIndex as new () => {
    add(blocks: RagBlock[], vectors: Float32Array[]): void;
    readonly size: number;
    search(queryVector: Float32Array, limit?: number): ScoredBlock[];
};
