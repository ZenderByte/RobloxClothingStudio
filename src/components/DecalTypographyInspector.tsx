import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Italic,
  Trash2,
} from 'lucide-react';
import { STUDIO_FONTS, type DecalItem } from '../utils/robloxClothingEngine';

interface DecalTypographyInspectorProps {
  decal: DecalItem;
  onChange: (patch: Partial<DecalItem>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const DecalTypographyInspector: React.FC<DecalTypographyInspectorProps> = ({
  decal,
  onChange,
  onDuplicate,
  onDelete,
}) => {
  const isText = decal.type === 'text';

  return (
    <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="text-xs font-semibold text-slate-100 truncate">
          {isText ? 'Typography & Layer' : decal.label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate (Ctrl+D)"
            className="p-1 text-slate-400 hover:text-blue-300 rounded hover:bg-slate-800"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete (Del)"
            className="p-1 text-slate-400 hover:text-red-400 rounded hover:bg-slate-800"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {isText && (
        <div className="space-y-2.5">
          <input
            type="text"
            value={decal.text ?? ''}
            onChange={(e) => onChange({ text: e.target.value, label: e.target.value || 'Text' })}
            className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            placeholder="Enter text..."
          />

          {/* Font Family & Size */}
          <div className="grid grid-cols-[1fr_72px] gap-2">
            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Font</span>
              <select
                value={decal.fontFamily || STUDIO_FONTS[0].css}
                onChange={(e) => onChange({ fontFamily: e.target.value })}
                className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
              >
                {STUDIO_FONTS.map((f) => (
                  <option key={f.id} value={f.css}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-slate-400">
              <span>Size</span>
              <input
                type="number"
                min={7}
                max={72}
                value={decal.fontSize ?? Math.round(decal.height * 0.72)}
                onChange={(e) => {
                  const sz = Math.max(7, Math.min(72, Number(e.target.value) || 14));
                  onChange({
                    fontSize: sz,
                    height: Math.max(decal.height, Math.round(sz * 1.35)),
                  });
                }}
                className="w-full px-2 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-lg font-mono text-slate-100"
              />
            </label>
          </div>

          {/* Weight, Italic & Alignment */}
          <div className="flex items-center justify-between gap-2">
            <select
              value={decal.fontWeight || '700'}
              onChange={(e) =>
                onChange({ fontWeight: e.target.value as DecalItem['fontWeight'] })
              }
              aria-label="Font weight"
              className="px-2 py-1 text-[11px] bg-slate-950 border border-slate-800 rounded-lg text-slate-200"
            >
              <option value="400">Regular</option>
              <option value="600">SemiBold</option>
              <option value="700">Bold</option>
              <option value="800">ExtraBold</option>
            </select>

            <button
              type="button"
              onClick={() => onChange({ italic: !decal.italic })}
              title="Toggle Italic"
              className={`p-1.5 rounded-lg border transition-colors ${
                decal.italic
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Italic className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
              {(
                [
                  { id: 'left', icon: AlignLeft },
                  { id: 'center', icon: AlignCenter },
                  { id: 'right', icon: AlignRight },
                ] as const
              ).map((al) => {
                const Icon = al.icon;
                const active = (decal.align || 'center') === al.id;
                return (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => onChange({ align: al.id })}
                    className={`p-1 rounded ${
                      active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title={`Align ${al.id}`}
                  >
                    <Icon className="w-3 h-3" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Outline Stroke + Letter Spacing */}
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="space-y-1 text-slate-400">
              <div className="flex items-center justify-between">
                <span>Outline</span>
                <span className="font-mono tabular-nums">{decal.strokeWidth ?? 0}px</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={decal.strokeColor || '#0F172A'}
                  onChange={(e) => onChange({ strokeColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer shrink-0"
                  title="Outline color"
                />
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={decal.strokeWidth ?? 0}
                  onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
                  className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                />
              </div>
            </div>

            <label className="space-y-1 text-slate-400">
              <div className="flex items-center justify-between">
                <span>Tracking</span>
                <span className="font-mono tabular-nums">{decal.letterSpacing ?? 0}px</span>
              </div>
              <input
                type="range"
                min={-2}
                max={8}
                step={0.5}
                value={decal.letterSpacing ?? 0}
                onChange={(e) => onChange({ letterSpacing: Number(e.target.value) })}
                className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded mt-2"
              />
            </label>
          </div>
        </div>
      )}

      {/* Universal Transform Controls (Size, Color, Rotation, Opacity) */}
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <label className="space-y-1 text-slate-400">
          <span>Width</span>
          <input
            type="number"
            min={8}
            max={260}
            value={decal.width}
            onChange={(e) => onChange({ width: Math.max(8, Number(e.target.value) || 8) })}
            className="w-full px-2 py-1 bg-slate-950 border border-slate-800 rounded font-mono text-slate-200"
          />
        </label>
        <label className="space-y-1 text-slate-400">
          <span>Height</span>
          <input
            type="number"
            min={8}
            max={260}
            value={decal.height}
            onChange={(e) => onChange({ height: Math.max(8, Number(e.target.value) || 8) })}
            className="w-full px-2 py-1 bg-slate-950 border border-slate-800 rounded font-mono text-slate-200"
          />
        </label>
        <label className="space-y-1 text-slate-400">
          <span>Color</span>
          <input
            type="color"
            value={decal.color}
            onChange={(e) => onChange({ color: e.target.value })}
            className="w-full h-7 bg-slate-950 border border-slate-800 rounded cursor-pointer"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Rotate</span>
            <span className="font-mono tabular-nums">{decal.rotation ?? 0}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            value={decal.rotation ?? 0}
            onChange={(e) => onChange({ rotation: Number(e.target.value) })}
            className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Opacity</span>
            <span className="font-mono tabular-nums">
              {Math.round((decal.opacity ?? 1) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={decal.opacity ?? 1}
            onChange={(e) => onChange({ opacity: Number(e.target.value) })}
            className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
          />
        </label>
      </div>
    </div>
  );
};
