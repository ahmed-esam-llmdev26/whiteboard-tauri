import { DocumentIcon, EquationIcon, ImageIcon, NoteIcon, ReactionIcon, RulerIcon, ShapesIcon, TemplateIcon, TextIcon } from './icons';

type Props = {
    onNotes: () => void;
    onStep: () => void;
    onQuiz: () => void;
    onText: () => void;
    onShape: () => void;
    onImage: () => void;
    onReactions: () => void;
    onEquation: () => void;
    onRuler: () => void;
    onTemplates: () => void;
    onDocument: () => void;
    onClose: () => void;
};

export function CreatePanel({ onNotes, onStep, onQuiz, onText, onShape, onImage, onReactions, onEquation, onRuler, onTemplates, onDocument, onClose }: Props) {
    return <div className="wb-create">
        <div className="wb-create-head">
            <span>Create</span>
            <button type="button" className="wb-icon-btn" title="Close" onClick={onClose}>×</button>
        </div>
        <div className="wb-create-grid">
            <button type="button" className="wb-create-item" onClick={onNotes}><NoteIcon /><span>Notes</span></button>
            <button type="button" className="wb-create-item" onClick={onText}><TextIcon /><span>Text</span></button>
            <button type="button" className="wb-create-item" onClick={onShape}><ShapesIcon /><span>Shapes</span></button>
            <button type="button" className="wb-create-item" onClick={onReactions}><ReactionIcon /><span>Reactions</span></button>
            <button type="button" className="wb-create-item" onClick={onImage}><ImageIcon /><span>Images</span></button>
            <button type="button" className="wb-create-item" onClick={onTemplates}><TemplateIcon /><span>Templates</span></button>
            <button type="button" className="wb-create-item" onClick={onDocument}><DocumentIcon /><span>Documents</span></button>
            <button type="button" className="wb-create-item" onClick={onEquation}><EquationIcon /><span>Equations</span></button>
            <button type="button" className="wb-create-item" onClick={onRuler}><RulerIcon /><span>Ruler</span></button>
            <button type="button" className="wb-create-item" onClick={onStep}><span className="wb-step-icon">1</span><span>Steps</span></button>
            <button type="button" className="wb-create-item" onClick={onQuiz}><span className="wb-quiz-icon">?</span><span>Quiz</span></button>
        </div>
    </div>;
}
