import React, { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  ROBLOX_UV_REGIONS,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  type ClothingKind,
  type ExtractedTemplatesPayload,
  type UVRegion,
} from '../types/roblox';
import { isSectionOpenInAnyTab } from '../utils/tabSync';

interface TemplateInspectorViewProps {
  payload: ExtractedTemplatesPayload | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenEditor: () => void;
}

export const TemplateInspectorView: React.FC<TemplateInspectorViewProps> = ({
  payload,
  loading,
  error,
  onRefresh,
  onOpenEditor,
}) => {
  const [inspectKind, setInspectKind] = useState<ClothingKind>('shirt');
  const [hoveredRegion, setHoveredRegion] = useState<UVRegion | null>(null);

  const activeTemplate = payload?.templates[inspectKind];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-[1440px] w-full mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-50">
            Official Roblox Classic Clothing Archive
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Downloaded and extracted server-side from{' '}
            <span className="font-mono text-slate-300">
              prod.docsiteassets.roblox.com/.../Classic-Clothing-Templates.zip
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Extract ZIP</span>
          </button>
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
          >
            <span>Open Pre-Layered Editor</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-900/60 bg-red-950/40 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6 items-start">
        {/* Extracted Template Image + Interactive 18-Cut Map */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              {(['shirt', 'pants'] as ClothingKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setInspectKind(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    inspectKind === k
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {k === 'shirt' ? 'Template-Shirts-R15.png' : 'Template-Pants-R15.png'}
                </button>
              ))}
            </div>

            {activeTemplate && (
              <div className="text-xs font-mono tabular-nums text-slate-400">
                {activeTemplate.width}×{activeTemplate.height} px ·{' '}
                {(activeTemplate.bytes / 1024).toFixed(1)} KB
              </div>
            )}
          </div>

          <div className="flex justify-center overflow-auto bg-[#0B0F17] p-4 rounded-lg border border-slate-800">
            {activeTemplate ? (
              <div
                className="relative select-none"
                style={{ width: TEMPLATE_WIDTH, height: TEMPLATE_HEIGHT }}
              >
                <img
                  src={activeTemplate.dataUrl}
                  alt={activeTemplate.filename}
                  width={TEMPLATE_WIDTH}
                  height={TEMPLATE_HEIGHT}
                  referrerPolicy="no-referrer"
                  className="block w-full h-full"
                />
                <svg
                  viewBox={`0 0 ${TEMPLATE_WIDTH} ${TEMPLATE_HEIGHT}`}
                  className="absolute inset-0 w-full h-full"
                >
                  {ROBLOX_UV_REGIONS.map((r) => {
                    const isHovered = hoveredRegion?.id === r.id;
                    return (
                      <rect
                        key={r.id}
                        x={r.x}
                        y={r.y}
                        width={r.w}
                        height={r.h}
                        fill={isHovered ? 'rgba(59, 130, 246, 0.28)' : 'transparent'}
                        stroke={isHovered ? '#60A5FA' : 'rgba(255,255,255,0.22)'}
                        strokeWidth={isHovered ? 2 : 1}
                        onMouseEnter={() => setHoveredRegion(r)}
                        onMouseLeave={() => setHoveredRegion(null)}
                        onDoubleClick={() => {
                          const params = new URLSearchParams(window.location.search);
                          if (
                            params.get('mode') === 'section' &&
                            params.get('kind') === inspectKind &&
                            params.get('region') === r.id
                          ) {
                            return;
                          }
                          if (isSectionOpenInAnyTab(inspectKind, r.id)) {
                            return;
                          }
                          const url = new URL(window.location.href);
                          url.searchParams.set('mode', 'section');
                          url.searchParams.set('kind', inspectKind);
                          url.searchParams.set('region', r.id);
                          const a = document.createElement('a');
                          a.href = url.toString();
                          a.target = '_blank';
                          a.rel = 'noopener noreferrer';
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }}
                        className="cursor-crosshair"
                      />
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="w-[585px] h-[559px] flex items-center justify-center text-xs text-slate-400">
                {loading ? 'Downloading and extracting Classic-Clothing-Templates.zip...' : 'No template loaded'}
              </div>
            )}
          </div>
        </div>

        {/* Exact Pixel Cut Coordinate Table */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
          <div className="p-4 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">
              Pre-Layered UV Cut Coordinates
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {hoveredRegion
                ? `Inspecting: ${hoveredRegion.label} (${hoveredRegion.w}×${hoveredRegion.h} px)`
                : 'Hover any box on the template or list to inspect pixel bounds'}
            </p>
          </div>

          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-800/70">
            {ROBLOX_UV_REGIONS.map((r) => {
              const isHovered = hoveredRegion?.id === r.id;
              return (
                <div
                  key={r.id}
                  onMouseEnter={() => setHoveredRegion(r)}
                  onMouseLeave={() => setHoveredRegion(null)}
                  className={`px-4 py-2.5 flex items-center justify-between text-xs transition-colors ${
                    isHovered ? 'bg-blue-600/15 text-slate-50' : 'text-slate-300'
                  }`}
                >
                  <div>
                    <div className="font-medium">{r.label}</div>
                    <div className="text-[11px] text-slate-400">
                      {r.group} · {r.face}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-300 text-right">
                    x:{r.x} y:{r.y} · {r.w}×{r.h}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
