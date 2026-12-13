/**
 * Local search over every board: boards are cut into blocks, each block is
 * embedded with a small ONNX sentence model, and the vectors live in SQLite
 * next to the boards. Everything runs on the machine; nothing is uploaded.
 */

/** Boards are cut into blocks: a text box, a quiz card, or a cluster of notes. */
export const NOTE_CLUSTER_GAP = 140;

function boxOf(object) {
    if (object.kind === 'note' || object.kind === 'shape' || object.kind === 'image') {
        return { x: object.x, y: object.y, w: object.w, h: object.h };
    }
    if (object.kind === 'text') {
        return { x: object.x, y: object.y, w: object.w, h: object.h ?? object.fontSize * 1.6 };
    }
    return null;
}

function textOf(object) {
    if (object.kind === 'text') return object.text ?? '';
    if (object.kind === 'note') return object.text ?? '';
    if (object.kind === 'quiz') return [object.question, object.answer].filter(Boolean).join(' — ');
    if (object.kind === 'equation') return object.latex ?? '';
    return '';
}

/** Splits one board into blocks of text, grouping notes that sit together. */
export function chunkBoard(doc) {
    const blocks = [];
    const notes = [];
    const singles = [];

    for (const object of doc.objects ?? []) {
        const text = textOf(object).trim();
        if (!text) continue;
        if (object.kind === 'note') notes.push({ object, text });
        else singles.push({ object, text });
    }

    for (const single of singles) {
        const box = boxOf(single.object);
        blocks.push({
            id: `${doc.id}:${single.object.id}`,
            boardId: doc.id,
            boardName: doc.name,
            kind: single.object.kind,
            text: single.text,
            x: box?.x ?? 0,
            y: box?.y ?? 0,
        });
    }

    // Notes that sit near each other belong to the same thought.
    const used = new Set();
    for (let index = 0; index < notes.length; index += 1) {
        if (used.has(index)) continue;
        const group = [notes[index]];
        used.add(index);
        for (let other = index + 1; other < notes.length; other += 1) {
            if (used.has(other)) continue;
            const a = notes[index].object;
            const b = notes[other].object;
            const close = Math.abs(a.x - b.x) <= NOTE_CLUSTER_GAP && Math.abs(a.y - b.y) <= NOTE_CLUSTER_GAP;
            if (close) {
                group.push(notes[other]);
                used.add(other);
            }
        }
        const first = group[0].object;
        blocks.push({
            id: `${doc.id}:notes:${first.id}`,
            boardId: doc.id,
            boardName: doc.name,
            kind: 'notes',
            text: group.map((entry) => entry.text).join('\n'),
            x: Math.min(...group.map((entry) => entry.object.x)),
            y: Math.min(...group.map((entry) => entry.object.y)),
        });
    }

    return blocks;
}

/** The text handed to the model: the board name gives every block its context. */
export function blockDocument(block) {
    return `${block.boardName}\n${block.text}`.trim();
}

/** Small ONNX sentence encoder, CPU only. */
export async function createEmbedder(options = {}) {
    const { pipeline, env } = await import('@xenova/transformers');
    if (options.cacheDir) env.cacheDir = options.cacheDir;
    const extract = await pipeline('feature-extraction', options.model ?? 'Xenova/all-MiniLM-L6-v2', { quantized: true });

    return {
        dimensions: 384,
        async embed(texts) {
            const output = [];
            for (const text of texts) {
                const tensor = await extract(text, { pooling: 'mean', normalize: true });
                output.push(Float32Array.from(tensor.data));
            }
            return output;
        },
    };
}

/** In-memory index for the app window, where SQLite lives behind the shell. */
export class MemoryIndex {
    constructor() {
        this.rows = [];
    }

    add(blocks, vectors) {
        for (let index = 0; index < blocks.length; index += 1) {
            this.rows.push({ ...blocks[index], vector: vectors[index] });
        }
    }

    get size() {
        return this.rows.length;
    }

    search(queryVector, limit = 5) {
        const scored = this.rows.map((row) => {
            let dot = 0;
            for (let index = 0; index < row.vector.length; index += 1) dot += row.vector[index] * queryVector[index];
            return { id: row.id, boardId: row.boardId, boardName: row.boardName, kind: row.kind, text: row.text, x: row.x, y: row.y, score: dot };
        });
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, limit);
    }
}

/** SQLite index: one row per block, with its vector as a blob. */
export class RagIndex {
    constructor(database) {
        this.db = database;
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS rag_blocks (
                id TEXT PRIMARY KEY,
                board_id TEXT NOT NULL,
                board_name TEXT NOT NULL,
                kind TEXT NOT NULL,
                text TEXT NOT NULL,
                x REAL NOT NULL,
                y REAL NOT NULL,
                dims INTEGER NOT NULL,
                vector BLOB NOT NULL
            );
            CREATE INDEX IF NOT EXISTS rag_blocks_board ON rag_blocks (board_id);
        `);
        this.insert = this.db.prepare(
            `INSERT OR REPLACE INTO rag_blocks (id, board_id, board_name, kind, text, x, y, dims, vector)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        this.selectAll = this.db.prepare(`SELECT id, board_id, board_name, kind, text, x, y, dims, vector FROM rag_blocks`);
        this.countStatement = this.db.prepare(`SELECT count(*) AS total FROM rag_blocks`);
    }

    add(blocks, vectors) {
        this.db.exec('BEGIN');
        try {
            for (let index = 0; index < blocks.length; index += 1) {
                const block = blocks[index];
                const vector = vectors[index];
                this.insert.run(
                    block.id,
                    block.boardId,
                    block.boardName,
                    block.kind,
                    block.text,
                    block.x,
                    block.y,
                    vector.length,
                    Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength),
                );
            }
            this.db.exec('COMMIT');
        } catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }

    get size() {
        return this.countStatement.get().total;
    }

    /** Exact cosine search. At this corpus size it beats an approximate index. */
    search(queryVector, limit = 5) {
        const rows = this.selectAll.all();
        const scored = [];
        for (const row of rows) {
            const vector = new Float32Array(row.vector.buffer, row.vector.byteOffset, row.dims);
            let dot = 0;
            for (let index = 0; index < vector.length; index += 1) dot += vector[index] * queryVector[index];
            scored.push({
                id: row.id,
                boardId: row.board_id,
                boardName: row.board_name,
                kind: row.kind,
                text: row.text,
                x: row.x,
                y: row.y,
                score: dot,
            });
        }
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, limit);
    }
}
