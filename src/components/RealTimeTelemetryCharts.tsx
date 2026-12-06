import React, { useState } from 'react';
import type { TelemetrySample } from '../types/roblox';

type ChartMetric = 'fps' | 'frameTimeMs' | 'drawCalls' | 'vramMb';

interface RealTimeTelemetryChartsProps {
  samples: TelemetrySample[];
}

export const RealTimeTelemetryCharts: React.FC<RealTimeTelemetryChartsProps> = ({ samples }) => {
  const [metric, setMetric] = useState<ChartMetric>('frameTimeMs');

  const metricMeta: Record<
    ChartMetric,
    { label: string; unit: string; color: string; maxFloor: number }
  > = {
    frameTimeMs: { label: 'Frame Time', unit: 'ms', color: '#3B82F6', maxFloor: 16.7 },
    fps: { label: 'Viewport FPS', unit: 'fps', color: '#10B981', maxFloor: 60 },
    drawCalls: { label: 'Draw Calls', unit: 'calls', color: '#F59E0B', maxFloor: 24 },
    vramMb: { label: 'Texture VRAM', unit: 'MB', color: '#8B5CF6', maxFloor: 8 },
  };

  const current = metricMeta[metric];
  const latest = samples[samples.length - 1];
  const values = samples.map((s) => s[metric]);
  const minVal = 0;
  const maxVal = Math.max(current.maxFloor, ...values, 1);

  const width = 560;
  const height = 180;
  const padLeft = 40;
  const padRight = 12;
  const padTop = 14;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = samples.map((s, idx) => {
    const x =
      padLeft +
      (samples.length <= 1 ? plotW : (idx / (samples.length - 1)) * plotW);
    const ratio = (s[metric] - minVal) / Math.max(0.0001, maxVal - minVal);
    const y = padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
    return { x, y, value: s[metric], label: s.label };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.5, 1].map((t) => ({
    y: padTop + plotH - t * plotH,
    val: (minVal + t * (maxVal - minVal)).toFixed(metric === 'vramMb' || metric === 'frameTimeMs' ? 1 : 0),
  }));

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Real-Time WebGL Performance Stream
          </h3>
          <p className="text-xs text-slate-400">
            500ms live profiler sampling from active 3D viewport
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
          {(
            [
              { id: 'frameTimeMs', label: 'Frame ms' },
              { id: 'fps', label: 'FPS' },
              { id: 'drawCalls', label: 'Draw Calls' },
              { id: 'vramMb', label: 'VRAM' },
            ] as Array<{ id: ChartMetric; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMetric(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                metric === tab.id
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-baseline justify-between border-b border-slate-800/80 pb-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
            {latest ? latest[metric].toFixed(metric === 'vramMb' || metric === 'frameTimeMs' ? 2 : 0) : '—'}
          </span>
          <span className="text-xs text-slate-400 font-mono">{current.unit}</span>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          {samples.length} live samples · {latest ? latest.triangles.toLocaleString() : 0} active tris
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block">
          {/* Horizontal grid lines */}
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="#1E293B"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={tick.y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick.val}
              </text>
            </g>
          ))}

          {areaPath && (
            <path d={areaPath} fill={current.color} fillOpacity="0.14" />
          )}

          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={current.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {points.length > 0 && (
            <circle
              cx={points[points.length - 1].x}
              cy={points[points.length - 1].y}
              r="3.5"
              fill={current.color}
              stroke="#0B0F17"
              strokeWidth="1.5"
            />
          )}

          {/* First and last timestamps */}
          {points.length > 1 && (
            <>
              <text
                x={padLeft}
                y={height - 6}
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {points[0].label}
              </text>
              <text
                x={width - padRight}
                y={height - 6}
                textAnchor="end"
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {points[points.length - 1].label}
              </text>
            </>
          )}
        </svg>
      </div>
    </div>
  );
};
