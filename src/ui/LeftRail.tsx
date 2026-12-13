import { Tool } from '../model/types';
import { LassoIcon, PenIcon, PlusIcon, PointerIcon } from './icons';

type Props = {
    tool: Tool;
    createOpen: boolean;
    onSelect: () => void;
    onLasso: () => void;
    onInk: () => void;
    onToggleCreate: () => void;
};

export function LeftRail({ tool, createOpen, onSelect, onLasso, onInk, onToggleCreate }: Props) {
    const inkActive = tool === 'pen' || tool === 'highlighter' || tool === 'eraser' || tool === 'laser';
    return <div className="wb-rail">
        <button type="button" className={'wb-rail-btn' + (tool === 'select' ? ' is-active' : '')} title="Select (Alt+S)" onClick={onSelect}><PointerIcon /></button>
        <button type="button" className={'wb-rail-btn' + (tool === 'lasso' ? ' is-active' : '')} title="Lasso select (Alt+Q)" onClick={onLasso}><LassoIcon /></button>
        <button type="button" className={'wb-rail-btn' + (inkActive ? ' is-active' : '')} title="Ink (Alt+W)" onClick={onInk}><PenIcon /></button>
        <button type="button" className={'wb-rail-btn' + (createOpen ? ' is-active' : '')} title="Create" onClick={onToggleCreate}><PlusIcon /></button>
    </div>;
}
