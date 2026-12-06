import { useCallback, useEffect, useMemo, useState } from 'react';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { ClassicClothingEditor } from './components/ClassicClothingEditor';
import { AssetTrackerDashboard } from './components/AssetTrackerDashboard';
import { TemplateInspectorView } from './components/TemplateInspectorView';
import {
  ROBLOX_UV_REGIONS,
  type ClothingKind,
  type ExtractedTemplatesPayload,
} from './types/roblox';

export default function App() {
  const sectionFocus = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') !== 'section') return undefined;
    const rawKind = params.get('kind');
    const rawRegion = params.get('region');
    if ((rawKind !== 'shirt' && rawKind !== 'pants') || !rawRegion) return undefined;
    const regionExists = ROBLOX_UV_REGIONS.some((r) => r.id === rawRegion);
    if (!regionExists) return undefined;
    return {
      kind: rawKind as ClothingKind,
      regionId: rawRegion,
    };
  }, []);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [templatesPayload, setTemplatesPayload] =
    useState<ExtractedTemplatesPayload | null>(null);
  const [templatesLoading, setTemplatesLoading] = useState<boolean>(true);
  const [templatesError, setTemplatesError] = useState<string | null>(null);

  const [exportTrigger, setExportTrigger] = useState(0);
  const [trackModalTrigger, setTrackModalTrigger] = useState(0);

  useEffect(() => {
    if (!sectionFocus) return;
    const reg = ROBLOX_UV_REGIONS.find((r) => r.id === sectionFocus.regionId);
    if (reg) {
      document.title = `${reg.label} (${sectionFocus.kind === 'shirt' ? 'Shirt' : 'Pants'}) — ZENDERBYTE`;
    }
  }, [sectionFocus]);

  const fetchOfficialTemplates = useCallback(async (forceRefresh = false) => {
    setTemplatesLoading(true);
    setTemplatesError(null);
    try {
      const url = forceRefresh
        ? '/api/templates/classic-clothing?refresh=1'
        : '/api/templates/classic-clothing';
      const res = await fetch(url);
      const data = (await res.json()) as ExtractedTemplatesPayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setTemplatesPayload(data);
    } catch (err) {
      setTemplatesError(
        err instanceof Error
          ? err.message
          : 'Failed to download and extract official Roblox templates.',
      );
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOfficialTemplates(false);
  }, [fetchOfficialTemplates]);

  const handlePrimaryAction = () => {
    if (activeTab === 'studio') {
      setExportTrigger((n) => n + 1);
    } else if (activeTab === 'telemetry') {
      setTrackModalTrigger((n) => n + 1);
    } else {
      fetchOfficialTemplates(true);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B0F17] text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onPrimaryAction={handlePrimaryAction}
        isBusy={templatesLoading && activeTab === 'templates'}
      />

      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeTab === 'studio' && (
          <ClassicClothingEditor
            templatesPayload={templatesPayload}
            templatesLoading={templatesLoading}
            templatesError={templatesError}
            onRefreshTemplates={() => fetchOfficialTemplates(true)}
            exportTrigger={exportTrigger}
            sectionFocus={sectionFocus}
          />
        )}

        {activeTab === 'telemetry' && (
          <AssetTrackerDashboard openTrackModalSignal={trackModalTrigger} />
        )}

        {activeTab === 'templates' && (
          <TemplateInspectorView
            payload={templatesPayload}
            loading={templatesLoading}
            error={templatesError}
            onRefresh={() => fetchOfficialTemplates(true)}
            onOpenEditor={() => setActiveTab('studio')}
          />
        )}
      </main>
    </div>
  );
}
