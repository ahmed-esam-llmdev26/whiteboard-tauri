/** Tiny event bus, so a toolbar button can run an action that needs the canvas's own selection state. */
type Handler = (payload?: unknown) => void;

const handlers = new Map<string, Set<Handler>>();

export function onBus(event: string, handler: Handler): () => void {
    let set = handlers.get(event);
    if (!set) { set = new Set(); handlers.set(event, set); }
    set.add(handler);
    return () => { set?.delete(handler); };
}

export function emitBus(event: string, payload?: unknown): void {
    handlers.get(event)?.forEach((handler) => handler(payload));
}
