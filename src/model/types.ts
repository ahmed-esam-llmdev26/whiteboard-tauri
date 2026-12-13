/** Document model. Every object lives in board coordinates; the camera maps them to the screen. */

export type Point = { x: number; y: number; p: number };

export type Tool = 'select' | 'lasso' | 'pen' | 'highlighter' | 'eraser' | 'laser' | 'note' | 'text' | 'shape';

/** locked pins an object to the canvas; hidden stages it for progressive reveal. */
type Lockable = {
    locked?: boolean;
    hidden?: boolean;
    /** radians, around the object's centre */
    rotation?: number;
    /** a voice note recorded for this object, stored in its own table */
    audioId?: string;
    audioDuration?: number;
};

export type InkStroke = Lockable & {
    id: string;
    kind: 'ink';
    tool: 'pen' | 'highlighter';
    color: string;
    size: number;
    /** true when the stroke was drawn with a device that reports pressure (pen). */
    pressure: boolean;
    points: Point[];
    createdAt: number;
};

export type NoteObj = Lockable & {
    id: string;
    kind: 'note';
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
    text: string;
    createdAt: number;
};

export type TextObj = Lockable & {
    id: string;
    kind: 'text';
    x: number;
    y: number;
    w: number;
    text: string;
    color: string;
    fontSize: number;
    bold?: boolean;
    italic?: boolean;
    /** measured height of the wrapped text, kept in sync whenever the text or its font changes */
    h?: number;
    align?: 'left' | 'center' | 'right';
    bullet?: boolean;
    createdAt: number;
};

export type ShapeName = 'rect' | 'ellipse' | 'triangle' | 'diamond' | 'pentagon' | 'hexagon' | 'parallelogram' | 'circle' | 'line' | 'arrow' | 'doubleArrow';

export type ShapeObj = Lockable & {
    id: string;
    kind: 'shape';
    shape: ShapeName;
    x: number;
    y: number;
    w: number;
    h: number;
    stroke: string;
    fill: string | null;
    lineWidth: number;
    createdAt: number;
};

export type ImageObj = Lockable & {
    id: string;
    kind: 'image';
    x: number;
    y: number;
    w: number;
    h: number;
    src: string;
    createdAt: number;
};

/** The eight reactions the Whiteboard create panel offers. */
export type ReactionName = 'star' | 'heart' | 'check' | 'cross' | 'thumbsUp' | 'question' | 'smiley' | 'clap';

export type ReactionObj = Lockable & {
    id: string;
    kind: 'reaction';
    reaction: ReactionName;
    x: number;
    y: number;
    size: number;
    createdAt: number;
};

/** A numbered step marker. Its number is not stored: it is the badge's place in reading order. */
export type BadgeObj = Lockable & {
    id: string;
    kind: 'badge';
    x: number;
    y: number;
    size: number;
    color: string;
    createdAt: number;
};

/** A question card whose answer is hidden until the presenter reveals it. */
export type QuizObj = Lockable & {
    id: string;
    kind: 'quiz';
    x: number;
    y: number;
    w: number;
    h: number;
    question: string;
    answer: string;
    revealed?: boolean;
    color: string;
    createdAt: number;
};

export type EquationObj = Lockable & {
    id: string;
    kind: 'equation';
    latex: string;
    x: number;
    y: number;
    w: number;
    h: number;
    fontSize: number;
    color: string;
    createdAt: number;
};

export type Obj = InkStroke | NoteObj | TextObj | ShapeObj | ImageObj | ReactionObj | EquationObj | BadgeObj | QuizObj;

export type BackgroundKind = 'dot' | 'grid' | 'line' | 'none';

export type BoardDoc = {
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    background: { kind: BackgroundKind; color: string };
    objects: Obj[];
};

export type BoardMeta = {
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    thumbnail?: string;
};

export type Bounds = { x: number; y: number; w: number; h: number };

export const INK_COLORS = [
    '#1b1b1b', '#7f7f7f', '#c4314b', '#e81123', '#f7630c', '#ffb900',
    '#986f0b', '#498205', '#0b6a0b', '#00b294', '#0078d4', '#004e8c',
    '#5c2d91', '#b146c2', '#e3008c', '#8e562e',
];

export const NOTE_COLORS = ['#fff3b8', '#ffe0a3', '#ffd0c7', '#d8f0d0', '#cfe8fb', '#e2d9f7', '#f4d4ea', '#e6e6e6'];

export const BACKGROUNDS: BackgroundKind[] = ['dot', 'grid', 'line', 'none'];
