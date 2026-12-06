import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  AssetBudgetStatus,
  RobloxAssetCategory,
  TelemetrySample,
  TrackedRobloxAsset,
} from '../types/roblox';
import { RealTimeTelemetryCharts } from './RealTimeTelemetryCharts';
import { Roblox3DAssetViewport, type LiveRenderStats } from './Roblox3DAssetViewport';

interface AssetTrackerDashboardProps {
  openTrackModalSignal: number;
}

const CATEGORIES: Array<RobloxAssetCategory | 'All'> = [
  'All',
  'UGC Accessory',
  'MeshPart',
  'Layered Clothing',
  'Classic Shirt',
  'Classic Pants',
  'Avatar Bundle',
];

const BUDGET_FILTERS: Array<AssetBudgetStatus | 'All'> = [
  'All',
  'Nominal',
  'Warning',
  'Over-Budget',
];

function statusStyle(status: AssetBudgetStatus): string {
  if (status === 'Nominal') return 'text-emerald-400';
  if (status === 'Warning') return 'text-amber-400';
  return 'text-red-400';
}

export const AssetTrackerDashboard: React.FC<AssetTrackerDashboardProps> = ({
  openTrackModalSignal,
}) => {
  const [assets, setAssets] = useState<TrackedRobloxAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<RobloxAssetCategory | 'All'>('All');
  const [budgetFilter, setBudgetFilter] = useState<AssetBudgetStatus | 'All'>('All');

  const [liveStats, setLiveStats] = useState<LiveRenderStats>({
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 12,
    triangles: 3420,
    geometries: 8,
    textures: 4,
  });
  const [telemetrySamples, setTelemetrySamples] = useState<TelemetrySample[]>([]);

  // Track Asset Modal state
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [newAssetIdInput, setNewAssetIdInput] = useState('');
  const [trackSubmitting, setTrackSubmitting] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  useEffect(() => {
    if (openTrackModalSignal > 0) {
      setShowTrackModal(true);
      setTrackError(null);
    }
  }, [openTrackModalSignal]);

  useEffect(() => {
    let active = true;
    const loadAssets = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/assets');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { assets: TrackedRobloxAsset[] };
        if (!active) return;
        setAssets(data.assets);
        if (data.assets.length > 0) {
          setSelectedAssetId((prev) => prev || data.assets[0].id);
        }
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load tracked assets');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAssets();
    return () => {
      active = false;
    };
  }, []);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) || assets[0] || null,
    [assets, selectedAssetId],
  );

  // Append real WebGL stats into rolling 36-point telemetry stream
  const handleLiveStats = (stats: LiveRenderStats) => {
    setLiveStats(stats);
    const now = new Date();
    const label = now.toTimeString().slice(0, 8);
    const assetVramMb = selectedAsset
      ? Number((selectedAsset.vramKb / 1024).toFixed(2))
      : Number((stats.textures * 0.65).toFixed(2));
    const estimatedTriangles = selectedAsset
      ? selectedAsset.triangles + stats.triangles
      : stats.triangles;

    setTelemetrySamples((prev) => {
      const next: TelemetrySample[] = [
        ...prev,
        {
          timestamp: Date.now(),
          label,
          fps: stats.fps,
          frameTimeMs: stats.frameTimeMs,
          drawCalls: stats.drawCalls + (selectedAsset?.drawCalls ?? 0),
          triangles: estimatedTriangles,
          vramMb: assetVramMb,
          bandwidthMbps: Number(((assetVramMb * 8) / Math.max(0.2, selectedAsset?.avgFrameImpactMs ?? 0.5)).toFixed(1)),
        },
      ];
      return next.slice(-36);
    });
  };

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
      if (budgetFilter !== 'All' && a.budgetStatus !== budgetFilter) return false;
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          String(a.assetId).includes(q) ||
          a.creator.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assets, searchQuery, categoryFilter, budgetFilter]);

  const kpis = useMemo(() => {
    const totalTris = assets.reduce((sum, a) => sum + a.triangles, 0);
    const totalVramMb = assets.reduce((sum, a) => sum + a.vramKb, 0) / 1024;
    const nominalCount = assets.filter((a) => a.budgetStatus === 'Nominal').length;
    const compliancePct = assets.length > 0 ? Math.round((nominalCount / assets.length) * 100) : 100;
    return {
      totalTris,
      totalVramMb,
      compliancePct,
    };
  }, [assets]);

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newAssetIdInput.trim();
    if (!/^\d{1,15}$/.test(cleaned)) {
      setTrackError('Enter a valid numeric Roblox Asset ID (e.g. 14671688891).');
      return;
    }

    setTrackSubmitting(true);
    setTrackError(null);
    try {
      const res = await fetch('/api/assets/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: cleaned }),
      });
      const data = (await res.json()) as { asset?: TrackedRobloxAsset; error?: string };
      if (!res.ok || !data.asset) {
        throw new Error(data.error || 'Failed to track Roblox asset');
      }
      setAssets((prev) => {
        const exists = prev.some((a) => a.id === data.asset!.id);
        return exists ? prev : [data.asset!, ...prev];
      });
      setSelectedAssetId(data.asset.id);
      setNewAssetIdInput('');
      setShowTrackModal(false);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to track asset');
    } finally {
      setTrackSubmitting(false);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== id));
        if (selectedAssetId === id) setSelectedAssetId(null);
      }
    } catch {
      // ignore transient network failure
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-[1440px] w-full mx-auto">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Live Viewport Rate</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {liveStats.fps}
            </span>
            <span className="text-xs font-mono text-slate-400">
              fps · {liveStats.frameTimeMs} ms
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Tracked Triangle Load</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {kpis.totalTris.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">across {assets.length} assets</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Texture VRAM Footprint</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {kpis.totalVramMb.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-400">MB GPU memory</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Roblox Budget Compliance</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-50">
              {kpis.compliancePct}%
            </span>
            <span className="text-xs text-slate-400">under 4k tris target</span>
          </div>
        </div>
      </div>

      {/* 3D Inspector + Real-Time Charts Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 min-h-[380px] flex flex-col">
          <Roblox3DAssetViewport
            mode="asset-inspector"
            selectedAsset={selectedAsset}
            onLiveStats={handleLiveStats}
          />
        </div>

        <div className="lg:col-span-6 flex flex-col gap-4 justify-between">
          <RealTimeTelemetryCharts samples={telemetrySamples} />

          {selectedAsset && (
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span className="font-mono tabular-nums">ID {selectedAsset.assetId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedAsset.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={statusStyle(selectedAsset.budgetStatus)}>
                      {selectedAsset.budgetStatus}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-100 truncate mt-0.5">
                    {selectedAsset.name}
                  </h3>
                </div>

                <a
                  href={selectedAsset.robloxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 shrink-0"
                >
                  <span>Catalog</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-4 gap-3 pt-2 border-t border-slate-800/80 text-xs">
                <div>
                  <div className="text-slate-400">Triangles</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selectedAsset.triangles.toLocaleString()} / 10,000
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Draw Calls</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selectedAsset.drawCalls} calls
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Texture</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selectedAsset.textureSize}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Frame Cost</div>
                  <div className="font-mono tabular-nums text-slate-100 mt-0.5">
                    {selectedAsset.avgFrameImpactMs} ms
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tracked Roblox 3D Assets Table */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Tracked Roblox 3D Assets</h2>
            <p className="text-xs text-slate-400">
              Click any row to inspect geometry, LOD budget, and real-time render impact
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, asset, creator..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500 w-52"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as RobloxAssetCategory | 'All')}
              aria-label="Filter by asset category"
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={budgetFilter}
              onChange={(e) => setBudgetFilter(e.target.value as AssetBudgetStatus | 'All')}
              aria-label="Filter by budget status"
              className="px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200"
            >
              {BUDGET_FILTERS.map((b) => (
                <option key={b} value={b}>
                  {b === 'All' ? 'All Budgets' : b}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowTrackModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Asset ID</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 rounded bg-slate-800/40" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-xs text-red-300">{error}</div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">No tracked Roblox assets match your filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('All');
                setBudgetFilter('All');
              }}
              className="text-xs text-blue-400 hover:text-blue-300"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 px-4">Asset</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Triangles</th>
                  <th className="py-2.5 px-3 text-right">Draw Calls</th>
                  <th className="py-2.5 px-3 text-right">Texture</th>
                  <th className="py-2.5 px-3 text-right">VRAM</th>
                  <th className="py-2.5 px-3">Streaming</th>
                  <th className="py-2.5 px-3">Budget Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filteredAssets.map((asset) => {
                  const isSelected = selectedAsset?.id === asset.id;
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className={`h-11 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-600/10'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 px-4">
                        <div className="font-medium text-slate-100 truncate max-w-[260px]">
                          {asset.name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {asset.assetId} · {asset.creator}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                        {asset.category}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-200">
                        {asset.triangles.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-200">
                        {asset.drawCalls}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-300">
                        {asset.textureSize}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-200">
                        {(asset.vramKb / 1024).toFixed(1)} MB
                      </td>
                      <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                        {asset.streamingState} · LOD{asset.lodLevels}
                      </td>
                      <td className={`py-2 px-3 font-medium whitespace-nowrap ${statusStyle(asset.budgetStatus)}`}>
                        {asset.budgetStatus}
                      </td>
                      <td className="py-2 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAsset(asset.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-400 rounded transition-colors"
                          title="Untrack asset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Track Roblox Asset ID Modal */}
      {showTrackModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="track-asset-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="track-asset-title" className="text-base font-semibold text-slate-100">
                Track Roblox 3D Asset
              </h3>
              <button
                type="button"
                onClick={() => setShowTrackModal(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Enter any public Roblox Catalog or Studio Asset ID to query live Roblox metadata and
              profile its geometry &amp; texture budget.
            </p>

            <form onSubmit={handleTrackSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Roblox Asset ID
                </label>
                <input
                  type="text"
                  value={newAssetIdInput}
                  onChange={(e) => setNewAssetIdInput(e.target.value)}
                  placeholder="e.g. 1365767 or 14671688891"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>

              {trackError && (
                <p className="text-xs text-red-400">{trackError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTrackModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={trackSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg"
                >
                  {trackSubmitting ? 'Fetching Roblox API...' : 'Track Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
