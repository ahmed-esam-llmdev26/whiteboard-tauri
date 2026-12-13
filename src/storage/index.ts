import { BoardDoc, BoardMeta, Obj } from '../model/types';

export type StoredTemplate = { id: string; name: string; createdAt: number; objects: Obj[] };

export type StoredVersion = { id: string; boardId: string; savedAt: number; name: string; doc: BoardDoc };

/** How many versions one board keeps, and how far apart two of them have to be. */
const VERSION_LIMIT = 30;
const VERSION_GAP_MS = 30_000;

export type BoardStorage = {
    list(): Promise<BoardMeta[]>;
    load(id: string): Promise<BoardDoc | null>;
    save(doc: BoardDoc, thumbnail?: string): Promise<void>;
    remove(id: string): Promise<void>;
    listTemplates(): Promise<StoredTemplate[]>;
    listVersions(boardId: string): Promise<StoredVersion[]>;
    loadVersion(id: string): Promise<BoardDoc | null>;
    saveTemplate(template: StoredTemplate): Promise<void>;
    removeTemplate(id: string): Promise<void>;
};

const DB_NAME = 'whiteboard';
const DB_VERSION = 6;
const STORE = 'boards';
const RECORDINGS = 'recordings';
const TEMPLATES = 'templates';
const VERSIONS = 'versions';
const AUDIO = 'audio';
const PACKS = 'packs';

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(RECORDINGS)) db.createObjectStore(RECORDINGS, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(TEMPLATES)) db.createObjectStore(TEMPLATES, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(VERSIONS)) db.createObjectStore(VERSIONS, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(PACKS)) db.createObjectStore(PACKS, { keyPath: 'id' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

type StoredBoard = { id: string; name: string; createdAt: number; updatedAt: number; thumbnail?: string; doc: BoardDoc };

/** Browser/dev storage. The packaged desktop app swaps in file storage over IPC. */
class IndexedDbStorage implements BoardStorage {
    async list(): Promise<BoardMeta[]> {
        const db = await openDb();
        const rows = await new Promise<StoredBoard[]>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const request = tx.objectStore(STORE).getAll();
            request.onsuccess = () => resolve(request.result as StoredBoard[]);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return rows
            .map((row) => ({ id: row.id, name: row.name, createdAt: row.createdAt, updatedAt: row.updatedAt, thumbnail: row.thumbnail }))
            .sort((a, b) => b.updatedAt - a.updatedAt);
    }

    async load(id: string): Promise<BoardDoc | null> {
        const db = await openDb();
        const row = await new Promise<StoredBoard | undefined>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const request = tx.objectStore(STORE).get(id);
            request.onsuccess = () => resolve(request.result as StoredBoard | undefined);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return row ? row.doc : null;
    }

    async save(doc: BoardDoc, thumbnail?: string): Promise<void> {
        const db = await openDb();
        // Keep a version of what was on the board before this save, at most one every 30 seconds.
        try {
            const previous = await new Promise<StoredBoard | undefined>((resolve, reject) => {
                const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(doc.id);
                request.onsuccess = () => resolve(request.result as StoredBoard | undefined);
                request.onerror = () => reject(request.error);
            });
            if (previous && previous.doc) {
                const versions = await new Promise<StoredVersion[]>((resolve, reject) => {
                    const request = db.transaction(VERSIONS, 'readonly').objectStore(VERSIONS).getAll();
                    request.onsuccess = () => resolve(request.result as StoredVersion[]);
                    request.onerror = () => reject(request.error);
                });
                const mine = versions.filter((row) => row.boardId === doc.id).sort((a, b) => b.savedAt - a.savedAt);
                const newest = mine[0];
                const previousAt = previous.updatedAt || previous.createdAt;
                if (!newest || previousAt - newest.savedAt >= VERSION_GAP_MS) {
                    const version: StoredVersion = {
                        id: doc.id + ':' + previousAt,
                        boardId: doc.id,
                        savedAt: previousAt,
                        name: previous.name,
                        doc: previous.doc,
                    };
                    await new Promise<void>((resolve, reject) => {
                        const tx = db.transaction(VERSIONS, 'readwrite');
                        tx.objectStore(VERSIONS).put(version);
                        tx.oncomplete = () => resolve();
                        tx.onerror = () => reject(tx.error);
                    });
                    const all = [...mine, version].sort((a, b) => b.savedAt - a.savedAt);
                    const extra = all.slice(VERSION_LIMIT);
                    if (extra.length) {
                        await new Promise<void>((resolve) => {
                            const tx = db.transaction(VERSIONS, 'readwrite');
                            extra.forEach((row) => tx.objectStore(VERSIONS).delete(row.id));
                            tx.oncomplete = () => resolve();
                            tx.onerror = () => resolve();
                        });
                    }
                }
            }
        } catch {
            // A version is a convenience; never let it block the save itself.
        }
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put({
                id: doc.id, name: doc.name, createdAt: doc.createdAt, updatedAt: doc.updatedAt, thumbnail, doc,
            } satisfies StoredBoard);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    }

    async remove(id: string): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    }

    async listTemplates(): Promise<StoredTemplate[]> {
        const db = await openDb();
        const rows = await new Promise<StoredTemplate[]>((resolve, reject) => {
            const tx = db.transaction(TEMPLATES, 'readonly');
            const request = tx.objectStore(TEMPLATES).getAll();
            request.onsuccess = () => resolve(request.result as StoredTemplate[]);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return rows.sort((a, b) => b.createdAt - a.createdAt);
    }

    async saveTemplate(template: StoredTemplate): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(TEMPLATES, 'readwrite');
            tx.objectStore(TEMPLATES).put(template);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    }

    async listVersions(boardId: string): Promise<StoredVersion[]> {
        const db = await openDb();
        const rows = await new Promise<StoredVersion[]>((resolve, reject) => {
            const request = db.transaction(VERSIONS, 'readonly').objectStore(VERSIONS).getAll();
            request.onsuccess = () => resolve(request.result as StoredVersion[]);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return rows.filter((row) => row.boardId === boardId).sort((a, b) => b.savedAt - a.savedAt);
    }

    async loadVersion(id: string): Promise<BoardDoc | null> {
        const db = await openDb();
        const row = await new Promise<StoredVersion | undefined>((resolve, reject) => {
            const request = db.transaction(VERSIONS, 'readonly').objectStore(VERSIONS).get(id);
            request.onsuccess = () => resolve(request.result as StoredVersion | undefined);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return row ? row.doc : null;
    }

    async removeTemplate(id: string): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(TEMPLATES, 'readwrite');
            tx.objectStore(TEMPLATES).delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    }
}

export const storage: BoardStorage = new IndexedDbStorage();

export type StoredRecording = { id: string; name: string; createdAt: number; duration: number; mime: string; blob: Blob };

/** A lesson pack is an ordered run through several boards. */
export type StoredPack = { id: string; name: string; boardIds: string[]; createdAt: number };

export const packs = {
    async list(): Promise<StoredPack[]> {
        const db = await openDb();
        const rows = await new Promise<StoredPack[]>((resolve, reject) => {
            const request = db.transaction(PACKS, 'readonly').objectStore(PACKS).getAll();
            request.onsuccess = () => resolve(request.result as StoredPack[]);
            request.onerror = () => reject(request.error);
        });
        return rows.sort((a, b) => b.createdAt - a.createdAt);
    },
    async save(pack: StoredPack): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const request = db.transaction(PACKS, 'readwrite').objectStore(PACKS).put(pack);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },
    async remove(id: string): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const request = db.transaction(PACKS, 'readwrite').objectStore(PACKS).delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },
};

/** Voice notes attached to objects live on their own, so a board document stays small. */
export type StoredAudio = { id: string; blob: Blob; mime: string; duration: number; createdAt: number };

export const audioNotes = {
    async save(note: StoredAudio): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const request = db.transaction(AUDIO, 'readwrite').objectStore(AUDIO).put(note);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },
    async get(id: string): Promise<StoredAudio | null> {
        const db = await openDb();
        const row = await new Promise<StoredAudio | undefined>((resolve, reject) => {
            const request = db.transaction(AUDIO, 'readonly').objectStore(AUDIO).get(id);
            request.onsuccess = () => resolve(request.result as StoredAudio | undefined);
            request.onerror = () => reject(request.error);
        });
        return row ?? null;
    },
};

/** Session recordings live in their own store, so boards stay small. */
export const recordings = {
    async list(): Promise<StoredRecording[]> {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const request = db.transaction(RECORDINGS, 'readonly').objectStore(RECORDINGS).getAll();
            request.onsuccess = () => resolve((request.result as StoredRecording[]).sort((a, b) => b.createdAt - a.createdAt));
            request.onerror = () => reject(request.error);
        });
    },
    async save(recording: StoredRecording): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const request = db.transaction(RECORDINGS, 'readwrite').objectStore(RECORDINGS).put(recording);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },
    async remove(id: string): Promise<void> {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const request = db.transaction(RECORDINGS, 'readwrite').objectStore(RECORDINGS).delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },
};
