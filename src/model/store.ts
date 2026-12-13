import { BoardDoc, BoardMeta, Obj, BackgroundKind } from './types';

export type Change = { label: string; undo: () => void; redo: () => void };

export function newId(): string {
    return crypto.randomUUID();
}

export function createBoard(name = 'Untitled whiteboard'): BoardDoc {
    const now = Date.now();
    return { id: newId(), name, createdAt: now, updatedAt: now, background: { kind: 'dot', color: '#c9c7c5' }, objects: [] };
}

/**
 * Holds the open board, the undo stack and the change notifications.
 * Objects are replaced, never mutated, so a snapshot of the array is enough for React.
 */
export class BoardStore {
    doc: BoardDoc;
    private past: Change[] = [];
    private future: Change[] = [];
    private listeners = new Set<() => void>();
    private version = 0;

    constructor(doc: BoardDoc) {
        this.doc = doc;
    }

    getSnapshot = (): number => this.version;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    private emit(): void {
        this.version += 1;
        this.doc.updatedAt = Date.now();
        this.listeners.forEach((listener) => listener());
    }

    replaceDoc(doc: BoardDoc): void {
        this.doc = doc;
        this.past = [];
        this.future = [];
        this.emit();
    }

    get canUndo(): boolean { return this.past.length > 0; }
    get canRedo(): boolean { return this.future.length > 0; }

    /** Records a change that already happened, so undo can reverse it. */
    push(change: Change): void {
        this.past.push(change);
        if (this.past.length > 200) this.past.shift();
        this.future = [];
        this.emit();
    }

    addObject(obj: Obj): void {
        this.doc.objects = [...this.doc.objects, obj];
        this.push({
            label: 'Add ' + obj.kind,
            undo: () => { this.doc.objects = this.doc.objects.filter((item) => item.id !== obj.id); },
            redo: () => { this.doc.objects = [...this.doc.objects, obj]; },
        });
    }

    addObjects(objs: Obj[]): void {
        if (!objs.length) return;
        const ids = new Set(objs.map((obj) => obj.id));
        this.doc.objects = [...this.doc.objects, ...objs];
        this.push({
            label: 'Add ' + objs.length,
            undo: () => { this.doc.objects = this.doc.objects.filter((item) => !ids.has(item.id)); },
            redo: () => { this.doc.objects = [...this.doc.objects, ...objs]; },
        });
    }

    removeObjects(ids: string[]): void {
        if (!ids.length) return;
        const set = new Set(ids);
        const removed = this.doc.objects.filter((item) => set.has(item.id));
        if (!removed.length) return;
        this.doc.objects = this.doc.objects.filter((item) => !set.has(item.id));
        this.push({
            label: 'Erase',
            undo: () => { this.doc.objects = [...this.doc.objects, ...removed]; },
            redo: () => { this.doc.objects = this.doc.objects.filter((item) => !set.has(item.id)); },
        });
    }

    updateObject(id: string, patch: Partial<Obj>): void {
        const index = this.doc.objects.findIndex((item) => item.id === id);
        if (index < 0) return;
        const before = this.doc.objects[index];
        const after = { ...before, ...patch } as Obj;
        const next = [...this.doc.objects];
        next[index] = after;
        this.doc.objects = next;
        this.push({
            label: 'Edit',
            undo: () => { const list = [...this.doc.objects]; const at = list.findIndex((item) => item.id === id); if (at >= 0) list[at] = before; this.doc.objects = list; },
            redo: () => { const list = [...this.doc.objects]; const at = list.findIndex((item) => item.id === id); if (at >= 0) list[at] = after; this.doc.objects = list; },
        });
    }

    /** Groups several object mutations into one undo step. */
    transaction(label: string, run: () => void): void {
        const before = this.doc.objects;
        run();
        const after = this.doc.objects;
        this.past.push({ label, undo: () => { this.doc.objects = before; }, redo: () => { this.doc.objects = after; } });
        this.future = [];
        this.emit();
    }

    setBackground(kind: BackgroundKind): void {
        const before = this.doc.background;
        const after = { ...before, kind };
        this.doc.background = after;
        this.push({ label: 'Background', undo: () => { this.doc.background = before; }, redo: () => { this.doc.background = after; } });
    }

    setName(name: string): void {
        const before = this.doc.name;
        this.doc.name = name;
        this.push({ label: 'Rename', undo: () => { this.doc.name = before; }, redo: () => { this.doc.name = name; } });
    }

    undo(): void {
        const change = this.past.pop();
        if (!change) return;
        change.undo();
        this.future.push(change);
        this.emit();
    }

    redo(): void {
        const change = this.future.pop();
        if (!change) return;
        change.redo();
        this.past.push(change);
        this.emit();
    }

    meta(): BoardMeta {
        return { id: this.doc.id, name: this.doc.name, createdAt: this.doc.createdAt, updatedAt: this.doc.updatedAt };
    }
}
