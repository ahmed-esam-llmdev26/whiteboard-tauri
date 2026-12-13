import type { BoardDoc } from '../model/types';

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

export declare const NOTE_CLUSTER_GAP: number;
export declare function chunkBoard(doc: BoardDoc): RagBlock[];
export declare function blockDocument(block: RagBlock): string;

export type Embedder = {
    dimensions: number;
    embed(texts: string[]): Promise<Float32Array[]>;
};

export declare function createEmbedder(options?: { model?: string; cacheDir?: string }): Promise<Embedder>;

export declare class MemoryIndex {
    add(blocks: RagBlock[], vectors: Float32Array[]): void;
    readonly size: number;
    search(queryVector: Float32Array, limit?: number): ScoredBlock[];
}

export declare class RagIndex {
    constructor(database: unknown);
    add(blocks: RagBlock[], vectors: Float32Array[]): void;
    readonly size: number;
    search(queryVector: Float32Array, limit?: number): ScoredBlock[];
}
