import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface EditorShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string; desc: string }>;
}> = [
  {
    title: 'Tools',
    items: [
      { keys: 'V', desc: 'Select & Move / Resize' },
      { keys: 'B', desc: 'Paint Brush' },
      { keys: 'M', desc: 'Smart Eraser (Color-Aware)' },
      { keys: 'E', desc: 'Cut Eraser (Transparency)' },
      { keys: 'G', desc: 'Bucket Flood Fill' },
      { keys: 'L', desc: 'Straight Line (Shift snaps 45°)' },
      { keys: 'U', desc: 'Rectangle Shape' },
      { keys: 'O', desc: 'Ellipse / Circle' },
      { keys: 'T', desc: 'Click-to-Place Text' },
      { keys: 'I', desc: 'Eyedropper Color Pick' },
    ],
  },
  {
    title: 'Canvas & Editing',
    items: [
      { keys: '[  /  ]', desc: 'Decrease / Increase Brush Size' },
      { keys: 'X', desc: 'Toggle Mirror Symmetry' },
      { keys: 'H', desc: 'Toggle Template Overlay' },
      { keys: 'Ctrl + Z', desc: 'Undo' },
      { keys: 'Ctrl + Shift + Z', desc: 'Redo (or Ctrl + Y)' },
      { keys: 'Ctrl + D', desc: 'Duplicate Selected Text / Decal' },
      { keys: 'Delete', desc: 'Delete Selected Text / Decal' },
      { keys: 'Ctrl + = / - / 0', desc: 'Zoom In / Out / Reset' },
      { keys: 'Double-Click', desc: 'Open UV Section in Synced Tab' },
    ],
  },
];

export const EditorShortcutsModal: React.FC<EditorShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#111827] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-blue-400" />
            <h3 id="shortcuts-title" className="text-sm font-semibold text-slate-100">
              Image Editor Keyboard Shortcuts
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                {group.title}
              </h4>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-3 text-xs py-1 border-b border-slate-800/50 last:border-0"
                  >
                    <span className="text-slate-300">{item.desc}</span>
                    <kbd className="px-2 py-0.5 font-mono text-[11px] bg-slate-900 border border-slate-700 rounded text-blue-300 whitespace-nowrap shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
