import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Italic,
  Lock,
  RotateCcw,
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
  const isBasePaint = decal.type === 'base-paint';
  const isAiGarment = decal.type === 'ai-garment';
  const isLockedDelete = decal.lockedDelete || isBasePaint;

  return (
    <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="text-xs font-semibold text-slate-100 truncate">
          {isText ? 'Typography & Layer' : decal.label}
        </span>
        <div className="flex items-center gap-1">
          {isLockedDelete ? (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 bg-slate-800 rounded"
              title="Base drawing layer cannot be deleted"
            >
              <Lock className="w-2.5 h-2.5" />
              <span>Core</span>
            </span>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>

      {isBasePaint && (
        <div className="space-y-2.5 text-[11px] text-slate-400">
          <p className="leading-relaxed">
            Holds your Brush, Shape &amp; Fill strokes. Use ↑ / ↓ in the layer list to reorder it above or below decals and photos, or drag with Move (V).
          </p>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono tabular-nums text-slate-300">
              Offset X:{decal.x} Y:{decal.y}
            </span>
            {(decal.x !== 0 || decal.y !== 0) && (
              <button
                type="button"
                onClick={() => onChange({ x: 0, y: 0 })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Pos</span>
              </button>
            )}
          </div>
          <label className="space-y-1 block">
            <div className="flex justify-between">
              <span>Layer Opacity</span>
              <span className="font-mono tabular-nums">
                {Math.round((decal.opacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={decal.opacity ?? 1}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
            />
          </label>
        </div>
      )}

      {isAiGarment && decal.photoProjection && (
        <div className="space-y-2.5 text-[11px] text-slate-400">
          <p className="text-slate-300 leading-relaxed">
            {decal.photoProjection.tailoringNotes}
          </p>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Scale</span>
                <span className="font-mono tabular-nums">
                  {decal.photoProjection.scaleAdjust.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.02}
                value={decal.photoProjection.scaleAdjust}
                onChange={(e) =>
                  onChange({
                    photoProjection: {
                      ...decal.photoProjection!,
                      scaleAdjust: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Shift X</span>
                <span className="font-mono tabular-nums">{decal.photoProjection.offsetX}</span>
              </div>
              <input
                type="range"
                min={-28}
                max={28}
                step={1}
                value={decal.photoProjection.offsetX}
                onChange={(e) =>
                  onChange({
                    photoProjection: {
                      ...decal.photoProjection!,
                      offsetX: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Shift Y</span>
                <span className="font-mono tabular-nums">{decal.photoProjection.offsetY}</span>
              </div>
              <input
                type="range"
                min={-32}
                max={32}
                step={1}
                value={decal.photoProjection.offsetY}
                onChange={(e) =>
                  onChange({
                    photoProjection: {
                      ...decal.photoProjection!,
                      offsetY: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={decal.photoProjection.removeBackground}
                onChange={(e) =>
                  onChange({
                    photoProjection: {
                      ...decal.photoProjection!,
                      removeBackground: e.target.checked,
                    },
                  })
                }
                className="accent-blue-500"
              />
              <span>Knock out bg</span>
            </label>

            {decal.photoProjection.removeBackground && (
              <input
                type="range"
                min={10}
                max={85}
                step={1}
                value={decal.photoProjection.backgroundTolerance}
                onChange={(e) =>
                  onChange({
                    photoProjection: {
                      ...decal.photoProjection!,
                      backgroundTolerance: Number(e.target.value),
                    },
                  })
                }
                title="Background knockout tolerance"
                className="w-24 accent-blue-500 h-1.5 bg-slate-800 rounded"
              />
            )}
          </div>

          <label className="space-y-1 block">
            <div className="flex justify-between">
              <span>Layer Opacity</span>
              <span className="font-mono tabular-nums">
                {Math.round((decal.opacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={decal.opacity ?? 1}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
            />
          </label>
        </div>
      )}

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

      {/* Standard graphic & text transform controls */}
      {!isBasePaint && !isAiGarment && (
        <>
          {decal.type === 'badge' && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <label className="space-y-1 text-slate-400">
                <span>Badge Style</span>
                <select
                  value={
                    decal.badgeVariant ||
                    (decal.id === 'decal-chest-badge' ? 'zenderbyte' : 'crest')
                  }
                  onChange={(e) => {
                    const variant = e.target.value as 'zenderbyte' | 'crest';
                    onChange(
                      variant === 'zenderbyte'
                        ? {
                            badgeVariant: 'zenderbyte',
                            color: decal.color === '#F59E0B' ? '#3b82f6' : decal.color,
                            secondaryColor:
                              !decal.secondaryColor || decal.secondaryColor === '#FEF3C7'
                                ? '#141414'
                                : decal.secondaryColor,
                          }
                        : { badgeVariant: 'crest' },
                    );
                  }}
                  className="w-full px-2 py-1 bg-slate-950 border border-slate-800 rounded font-medium text-slate-200"
                >
                  <option value="zenderbyte">ZenderByte</option>
                  <option value="crest">Classic Crest</option>
                </select>
              </label>
              <label className="space-y-1 text-slate-400">
                <span>Fill / Trim</span>
                <input
                  type="color"
                  value={decal.secondaryColor || '#141414'}
                  onChange={(e) => onChange({ secondaryColor: e.target.value })}
                  className="w-full h-7 bg-slate-950 border border-slate-800 rounded cursor-pointer"
                />
              </label>
            </div>
          )}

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
              <span>{decal.type === 'badge' ? 'Ring' : 'Color'}</span>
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
        </>
      )}
    </div>
  );
};

