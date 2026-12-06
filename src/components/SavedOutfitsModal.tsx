import React, { useState } from 'react';
import { BookmarkPlus, FolderOpen, Save, Trash2, X } from 'lucide-react';
import type { SavedOutfitRecord } from '../utils/outfitStorage';

interface SavedOutfitsModalProps {
  open: boolean;
  outfits: SavedOutfitRecord[];
  currentName: string;
  loadedOutfitId: string | null;
  onClose: () => void;
  onSaveNew: (name: string) => void;
  onOverwrite: (id: string, name: string) => void;
  onLoad: (outfit: SavedOutfitRecord) => void;
  onDelete: (id: string) => void;
}

export const SavedOutfitsModal: React.FC<SavedOutfitsModalProps> = ({
  open,
  outfits,
  currentName,
  loadedOutfitId,
  onClose,
  onSaveNew,
  onOverwrite,
  onLoad,
  onDelete,
}) => {
  const [nameInput, setNameInput] = useState(currentName || 'My Roblox Outfit');

  React.useEffect(() => {
    if (open) {
      setNameInput(currentName || 'My Roblox Outfit');
    }
  }, [open, currentName]);

  if (!open) return null;

  const activeLoaded = loadedOutfitId
    ? outfits.find((o) => o.id === loadedOutfitId) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#111827] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-blue-400" />
              <span>Saved Outfits Library</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Save your complete Shirt + Pants workspace for later (separate from Roblox PNG export)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
            aria-label="Close saved outfits modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Section */}
        <div className="p-4 border-b border-slate-800 bg-[#0D131F] space-y-2.5">
          <div className="text-xs font-medium text-slate-300">Save Current Outfit</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter outfit name..."
              className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
            {activeLoaded && (
              <button
                type="button"
                onClick={() => onOverwrite(activeLoaded.id, nameInput.trim() || activeLoaded.name)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Update "{activeLoaded.name}"</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSaveNew(nameInput.trim() || 'Untitled Outfit')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save As New</span>
            </button>
          </div>
        </div>

        {/* Saved Outfits List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {outfits.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No saved outfits yet. Save your current design above to load it later anytime.
            </div>
          ) : (
            outfits.map((item) => {
              const isCurrent = item.id === loadedOutfitId;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-blue-950/25 border-blue-500/60'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0 uv-checkerboard">
                      {item.previewDataUrl && (
                        <img
                          src={item.previewDataUrl}
                          alt={item.name}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {item.shirtState.name} · {item.pantsState.name}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        Saved {new Date(item.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoad(item)}
                      className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-red-400 bg-slate-900 border border-slate-800 rounded-lg transition-colors"
                      title="Delete saved outfit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
