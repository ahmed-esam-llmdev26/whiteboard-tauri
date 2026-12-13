import { contentBounds } from '../canvas/geometry';
import { NoteObj, Obj, ShapeName, ShapeObj, TextObj } from './types';

export type TemplateId = 'brainstorm' | 'kanban' | 'weekly' | 'retro' | 'swot' | 'flow' | 'cnn' | 'matrix' | 'network' | 'axes';

export type Template = { id: TemplateId; name: string; hint: string };

export const TEMPLATES: Template[] = [
    { id: 'brainstorm', name: 'Brainstorm', hint: 'A title and four idea notes' },
    { id: 'kanban', name: 'Kanban board', hint: 'To do, doing, done columns' },
    { id: 'weekly', name: 'Weekly planner', hint: 'Seven day columns' },
    { id: 'retro', name: 'Retrospective', hint: 'Went well, to improve, actions' },
    { id: 'swot', name: 'SWOT analysis', hint: 'Strengths, weaknesses, opportunities, threats' },
    { id: 'flow', name: 'Flowchart', hint: 'Three steps joined by arrows' },
    { id: 'cnn', name: 'CNN layer stack', hint: 'Convolution, pooling, dense' },
    { id: 'matrix', name: 'Matrix', hint: '3 x 3 grid with brackets' },
    { id: 'network', name: 'Neural network', hint: 'Three layers of nodes' },
    { id: 'axes', name: 'Axes', hint: 'Labelled x and y axes' },
];

function title(x: number, y: number, value: string, size = 26, width = 460): TextObj {
    return { id: crypto.randomUUID(), kind: 'text', x, y, w: width, text: value, color: '#1b1b1b', fontSize: size, createdAt: Date.now() };
}

function note(x: number, y: number, value: string, color = '#fff3b8', w = 180, h = 180): NoteObj {
    return { id: crypto.randomUUID(), kind: 'note', x, y, w, h, color, text: value, createdAt: Date.now() };
}

function frame(x: number, y: number, w: number, h: number, shape: ShapeName = 'rect'): ShapeObj {
    return { id: crypto.randomUUID(), kind: 'shape', shape, x, y, w, h, stroke: '#0f6cbd', fill: null, lineWidth: 2, createdAt: Date.now() };
}

function arrow(x: number, y: number, w: number, h: number): ShapeObj {
    return { id: crypto.randomUUID(), kind: 'shape', shape: 'arrow', x, y, w, h, stroke: '#0f6cbd', fill: null, lineWidth: 2, createdAt: Date.now() };
}

/** Objects for one template, laid out around the board origin. */
export function buildTemplate(id: TemplateId): Obj[] {
    switch (id) {
        case 'brainstorm':
            return [
                title(0, 0, 'Brainstorm'),
                note(0, 60, 'Idea one'),
                note(200, 60, 'Idea two', '#cfe8fb'),
                note(400, 60, 'Idea three', '#d8f0d0'),
                note(600, 60, 'Idea four', '#ffd0c7'),
            ];
        case 'kanban':
            return [
                title(0, 0, 'Kanban board'),
                frame(0, 60, 260, 420),
                frame(280, 60, 260, 420),
                frame(560, 60, 260, 420),
                title(14, 74, 'To do', 16, 220),
                title(294, 74, 'Doing', 16, 220),
                title(574, 74, 'Done', 16, 220),
                note(14, 116, 'First task', '#fff3b8', 232, 110),
                note(14, 246, 'Second task', '#fff3b8', 232, 110),
                note(294, 116, 'In progress', '#cfe8fb', 232, 110),
                note(574, 116, 'Shipped', '#d8f0d0', 232, 110),
            ];
        case 'weekly':
            return [
                title(0, 0, 'Weekly planner'),
                ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((day, index) => [
                    frame(index * 160, 60, 150, 380),
                    title(index * 160 + 10, 70, day, 15, 120),
                    note(index * 160 + 10, 104, 'Plan', '#fff3b8', 130, 90),
                ]),
            ];
        case 'retro':
            return [
                title(0, 0, 'Retrospective'),
                frame(0, 60, 300, 400),
                frame(320, 60, 300, 400),
                frame(640, 60, 300, 400),
                title(12, 74, 'Went well', 17, 260),
                title(332, 74, 'To improve', 17, 260),
                title(652, 74, 'Actions', 17, 260),
                note(12, 116, 'What worked', '#d8f0d0', 276, 100),
                note(332, 116, 'What slowed us down', '#ffe0a3', 276, 100),
                note(652, 116, 'One change to try', '#cfe8fb', 276, 100),
            ];
        case 'swot':
            return [
                title(0, 0, 'SWOT analysis'),
                frame(0, 60, 280, 180),
                frame(300, 60, 280, 180),
                frame(0, 260, 280, 180),
                frame(300, 260, 280, 180),
                title(12, 72, 'Strengths', 17, 240),
                title(312, 72, 'Weaknesses', 17, 240),
                title(12, 272, 'Opportunities', 17, 240),
                title(312, 272, 'Threats', 17, 240),
            ];
        case 'cnn': {
            const layers = ['Input', 'Conv 1', 'Pool 1', 'Conv 2', 'Dense'];
            const objects: Obj[] = [title(0, 0, 'Convolutional network', 22, 520)];
            layers.forEach((label, index) => {
                const x = index * 170;
                objects.push(frame(x, 60, 130, 130));
                for (let row = 0; row < 3; row += 1) {
                    for (let column = 0; column < 3; column += 1) {
                        objects.push(frame(x + 18 + column * 32, 78 + row * 32, 26, 26));
                    }
                }
                objects.push(title(x + 4, 200, label, 14, 140));
                if (index < layers.length - 1) objects.push(arrow(x + 136, 125, 30, 0));
            });
            return objects;
        }
        case 'matrix': {
            const objects: Obj[] = [title(0, 0, 'Matrix', 22, 300)];
            for (let row = 0; row < 3; row += 1) {
                for (let column = 0; column < 3; column += 1) {
                    objects.push(frame(column * 60, 60 + row * 60, 60, 60));
                }
            }
            objects.push(frame(-14, 50, 4, 186));
            objects.push(frame(190, 50, 4, 186));
            objects.push(title(240, 120, 'A', 28, 80));
            return objects;
        }
        case 'network': {
            const objects: Obj[] = [title(0, 0, 'Neural network', 22, 420)];
            const columns = [3, 4, 2];
            const nodes: { x: number; y: number }[][] = [];
            columns.forEach((count, columnIndex) => {
                const column: { x: number; y: number }[] = [];
                for (let index = 0; index < count; index += 1) {
                    const x = columnIndex * 220 + 40;
                    const y = 70 + index * 90;
                    column.push({ x, y });
                    objects.push(frame(x, y, 56, 56, 'circle'));
                }
                nodes.push(column);
            });
            for (let index = 1; index < nodes.length; index += 1) {
                for (const from of nodes[index - 1]) {
                    for (const to of nodes[index]) {
                        objects.push(frame(from.x + 56, from.y + 28, to.x - from.x - 56, to.y - from.y, 'line'));
                    }
                }
            }
            return objects;
        }
        case 'axes': {
            const objects: Obj[] = [title(0, 0, 'Plot', 20, 300)];
            objects.push(arrow(40, 260, 360, 0));
            objects.push(arrow(40, 260, 0, -220));
            objects.push(title(400, 262, 'x', 18, 40));
            objects.push(title(24, 20, 'y', 18, 40));
            objects.push(title(24, 272, '0', 16, 40));
            return objects;
        }
        case 'flow':
            return [
                title(0, 0, 'Flowchart'),
                frame(0, 60, 200, 90),
                frame(300, 60, 200, 90),
                frame(600, 60, 200, 90),
                title(20, 92, 'Step one', 17, 160),
                title(320, 92, 'Step two', 17, 160),
                title(620, 92, 'Step three', 17, 160),
                arrow(210, 105, 80, 0),
                arrow(510, 105, 80, 0),
            ];
    }
}

/** Moves a set of objects so the group's top left corner lands on the given point. */
export function placeObjects(objects: Obj[], x: number, y: number): Obj[] {
    const box = contentBounds(objects);
    if (!box) return objects;
    const dx = x - box.x;
    const dy = y - box.y;
    return objects.map((object) => {
        if (object.kind === 'ink') {
            return { ...object, points: object.points.map((point) => ({ x: point.x + dx, y: point.y + dy, p: point.p })) };
        }
        return { ...object, x: object.x + dx, y: object.y + dy };
    });
}
