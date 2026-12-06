import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookmarkPlus,
  Brush,
  Circle,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid3X3,
  ImagePlus,
  Keyboard,
  Layers,
  Lock,
  Minus,
  MousePointer2,
  PaintBucket,
  Pipette,
  Redo2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  ROBLOX_UV_REGIONS,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  type AITailorResponse,
  type BodyGroupId,
  type ClothingKind,
  type ExtractedTemplatesPayload,
  type UVRegion,
} from '../types/roblox';
import {
  applyBucketFillAt,
  applySmartEraserAt,
  BASE_DRAWING_LAYER_ID,
  buildAvatarCompositeTextures,
  buildTemplateMaskedExportCanvas,
  createDefaultClothingState,
  DEFAULT_IMAGE_ADJUSTMENTS,
  ensureBaseDrawingLayer,
  normalizeClothingStateLayers,
  OUTFIT_PRESETS,
  PANTS_CUT_OPTIONS,
  renderPreLayeredClothing,
  SHIRT_CUT_OPTIONS,
  STUDIO_FONTS,
  type ClothingProjectState,
  type CutPreset,
  type DecalItem,
  type FabricPattern,
  type ShadingStyle,
} from '../utils/robloxClothingEngine';
import { analyzeAndTailorGarmentLocally } from '../utils/localGarmentVisionAI';
import {
  DEFAULT_STUDIO_UI_SETTINGS,
  ensureDaemonBootSession,
  loadSnapshotFromIndexedDb,
  loadStudioSettings,
  saveStudioSettings,
  StudioTabSyncClient,
  type SyncedWorkspaceSnapshot,
} from '../utils/tabSync';
import {
  deleteSavedOutfitRecord,
  listSavedOutfits,
  saveOutfitRecord,
  type SavedOutfitRecord,
} from '../utils/outfitStorage';
import { Roblox3DAssetViewport } from './Roblox3DAssetViewport';
import { DecalTypographyInspector } from './DecalTypographyInspector';
import { EditorShortcutsModal } from './EditorShortcutsModal';
import { SavedOutfitsModal } from './SavedOutfitsModal';

export type PaintTool =
  | 'select'
  | 'brush'
  | 'smart-eraser'
  | 'eraser'
  | 'fill'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'text'
  | 'eyedropper';

interface HistoryEntry {
  paint: ImageData;
  mask: ImageData;
  decals: DecalItem[];
}

interface ClassicClothingEditorProps {
  templatesPayload: ExtractedTemplatesPayload | null;
  templatesLoading: boolean;
  templatesError: string | null;
  onRefreshTemplates: () => void;
  exportTrigger: number;
  sectionFocus?: { kind: ClothingKind; regionId: string };
}

function findRegionAt(x: number, y: number): UVRegion | undefined {
  return ROBLOX_UV_REGIONS.find(
    (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
  );
}

function createBlankTemplateCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = TEMPLATE_WIDTH;
  c.height = TEMPLATE_HEIGHT;
  return c;
}

function drawDataUrlOntoCanvas(dataUrl: string, canvas: HTMLCanvasElement): Promise<void> {
  return new Promise((resolve) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve();
      return;
    }
    if (!dataUrl) {
      ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
      resolve();
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
      ctx.drawImage(img, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = dataUrl;
  });
}

export const ClassicClothingEditor: React.FC<ClassicClothingEditorProps> = ({
  templatesPayload,
  templatesLoading,
  templatesError,
  onRefreshTemplates,
  exportTrigger,
  sectionFocus,
}) => {
  const focusedRegion = useMemo(
    () =>
      sectionFocus
        ? ROBLOX_UV_REGIONS.find((r) => r.id === sectionFocus.regionId) ?? null
        : null,
    [sectionFocus],
  );

  const initialSettings = useMemo(() => loadStudioSettings(), []);

  const [activeKind, setActiveKind] = useState<ClothingKind>(sectionFocus?.kind ?? 'shirt');
  const [shirtState, setShirtState] = useState<ClothingProjectState>(() =>
    createDefaultClothingState('shirt'),
  );
  const [pantsState, setPantsState] = useState<ClothingProjectState>(() =>
    createDefaultClothingState('pants'),
  );
  // By default do NOT auto-equip default pants when starting in Shirt mode (or shirt when focused on Pants)
  const [wearShirt, setWearShirt] = useState<boolean>(() =>
    sectionFocus ? sectionFocus.kind === 'shirt' : true,
  );
  const [wearPants, setWearPants] = useState<boolean>(() =>
    sectionFocus ? sectionFocus.kind === 'pants' : false,
  );

  const [activeTool, setActiveTool] = useState<PaintTool>('brush');
  const [brushColor, setBrushColor] = useState('#38BDF8');
  const [brushSize, setBrushSize] = useState(8);
  const [brushOpacity, setBrushOpacity] = useState(1);
  const [smartEraserMode, setSmartEraserMode] = useState<'brush' | 'wand'>('brush');
  const [smartEraserTolerance, setSmartEraserTolerance] = useState(28);
  const [shapeFilled, setShapeFilled] = useState(false);

  const [mirrorSymmetry, setMirrorSymmetry] = useState(initialSettings.mirrorSymmetry);
  const [selectedGroup, setSelectedGroup] = useState<BodyGroupId | 'all'>('all');
  const [selectedDecalId, setSelectedDecalId] = useState<string | null>(null);
  const [showRegionOutlines, setShowRegionOutlines] = useState(initialSettings.showRegionOutlines);
  const [showPixelGrid, setShowPixelGrid] = useState(
    Boolean(focusedRegion) || initialSettings.showPixelGrid,
  );
  const [viewFullSheetInSection, setViewFullSheetInSection] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState<number>(focusedRegion ? 3 : 1);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; region?: string } | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [avatarSkinColor, setAvatarSkinColor] = useState('#E0AC69');
  const [maskExportWithTemplate, setMaskExportWithTemplate] = useState(
    initialSettings.maskExportWithTemplate,
  );
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Horizontal-only resizable side panel widths
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(initialSettings.leftPanelWidth);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(initialSettings.rightPanelWidth);

  // Saved Outfits & unsaved changes close guard
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfitRecord[]>([]);
  const [outfitsModalOpen, setOutfitsModalOpen] = useState(false);
  const [loadedOutfitId, setLoadedOutfitId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);

  // AI Photo Tailor state
  const [aiSourceDataUrl, setAiSourceDataUrl] = useState<string | null>(null);
  const [aiTargetMode, setAiTargetMode] = useState<'auto' | ClothingKind>('auto');
  const [aiPromptNote, setAiPromptNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [photoLoadedTick, setPhotoLoadedTick] = useState(0);

  const activeState = activeKind === 'shirt' ? shirtState : pantsState;
  const setActiveState = useCallback(
    (updater: React.SetStateAction<ClothingProjectState>) => {
      if (activeKind === 'shirt') setShirtState(updater);
      else setPantsState(updater);
    },
    [activeKind],
  );

  // Offscreen freehand paint canvases + cut/smart-eraser mask canvases
  const shirtPaintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pantsPaintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shirtMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pantsMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const historyRef = useRef<{
    shirt: { undo: HistoryEntry[]; redo: HistoryEntry[] };
    pants: { undo: HistoryEntry[]; redo: HistoryEntry[] };
  }>({
    shirt: { undo: [], redo: [] },
    pants: { undo: [], redo: [] },
  });

  // Offscreen clean render canvases (no guide overlay) for sampling, 3D avatar & PNG export
  const shirtCleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pantsCleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCompositeDisplayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [avatarTextures, setAvatarTextures] = useState<{
    torsoArmCanvas: HTMLCanvasElement;
    legCanvas: HTMLCanvasElement;
    version: number;
    diagnostics: {
      shirtRendered: boolean;
      pantsRendered: boolean;
      shirtHasTorso: boolean;
      pantsHasTorso: boolean;
    };
  } | null>(null);
  const [paintVersion, setPaintVersion] = useState(0);

  // Live shape rubber-band preview state
  const [shapePreview, setShapePreview] = useState<{
    tool: 'line' | 'rect' | 'ellipse';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    shiftKey: boolean;
  } | null>(null);

  // Loaded official template HTMLImageElements + custom decal images
  const templateImagesRef = useRef<{
    shirt: HTMLImageElement | null;
    pants: HTMLImageElement | null;
  }>({ shirt: null, pants: null });
  const decalImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [templateImagesReady, setTemplateImagesReady] = useState(0);

  // Multi-tab Sync & Hydration Refs
  const syncClientRef = useRef<StudioTabSyncClient | null>(null);
  const syncRevisionRef = useRef<number>(0);
  const isApplyingRemoteRef = useRef<boolean>(false);
  const hydrationReadyRef = useRef<boolean>(false);
  const suppressDirtyRef = useRef<boolean>(false);
  const isDrawingRef = useRef(false);

  // Initialize offscreen canvases once
  useEffect(() => {
    if (!shirtPaintCanvasRef.current) shirtPaintCanvasRef.current = createBlankTemplateCanvas();
    if (!pantsPaintCanvasRef.current) pantsPaintCanvasRef.current = createBlankTemplateCanvas();
    if (!shirtMaskCanvasRef.current) shirtMaskCanvasRef.current = createBlankTemplateCanvas();
    if (!pantsMaskCanvasRef.current) pantsMaskCanvasRef.current = createBlankTemplateCanvas();
    if (!shirtCleanCanvasRef.current) shirtCleanCanvasRef.current = createBlankTemplateCanvas();
    if (!pantsCleanCanvasRef.current) pantsCleanCanvasRef.current = createBlankTemplateCanvas();
    if (!fullCompositeDisplayCanvasRef.current) {
      fullCompositeDisplayCanvasRef.current = createBlankTemplateCanvas();
    }
  }, []);

  // Helper to make sure any photoProjection or image decal URL is loaded in decalImagesRef
  const ensureExternalImagesCached = useCallback((state: ClothingProjectState) => {
    const urls: string[] = [];
    if (state.photoProjection?.imageDataUrl) urls.push(state.photoProjection.imageDataUrl);
    for (const d of state.decals) {
      if (d.imageDataUrl) urls.push(d.imageDataUrl);
      if (d.photoProjection?.imageDataUrl) urls.push(d.photoProjection.imageDataUrl);
    }
    for (const url of urls) {
      if (!decalImagesRef.current.has(url)) {
        const img = new Image();
        img.onload = () => setPhotoLoadedTick((t) => t + 1);
        img.src = url;
        decalImagesRef.current.set(url, img);
      }
    }
  }, []);

  const buildCurrentSnapshot = useCallback(
    (rev?: number): SyncedWorkspaceSnapshot | null => {
      const client = syncClientRef.current;
      if (!client) return null;
      return {
        revision: rev ?? syncRevisionRef.current,
        senderId: client.tabId,
        updatedAt: Date.now(),
        activeKind,
        avatarSkinColor,
        wearShirt,
        wearPants,
        shirtState,
        pantsState,
        shirtPaintDataUrl: shirtPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsPaintDataUrl: pantsPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        shirtMaskDataUrl: shirtMaskCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsMaskDataUrl: pantsMaskCanvasRef.current?.toDataURL('image/png') ?? '',
      };
    },
    [activeKind, avatarSkinColor, wearShirt, wearPants, shirtState, pantsState],
  );

  const latestSnapshotGetterRef = useRef<() => SyncedWorkspaceSnapshot | null>(() => null);
  useEffect(() => {
    latestSnapshotGetterRef.current = () => buildCurrentSnapshot();
  }, [buildCurrentSnapshot]);

  const applyRemoteSnapshot = useCallback(
    async (snap: SyncedWorkspaceSnapshot) => {
      if (snap.revision <= syncRevisionRef.current) return;
      syncRevisionRef.current = snap.revision;
      const wasHydrated = hydrationReadyRef.current;
      if (!wasHydrated) suppressDirtyRef.current = true;
      isApplyingRemoteRef.current = true;

      try {
        const normShirt = normalizeClothingStateLayers(snap.shirtState);
        const normPants = normalizeClothingStateLayers(snap.pantsState);
        ensureExternalImagesCached(normShirt);
        ensureExternalImagesCached(normPants);

        await Promise.all([
          shirtPaintCanvasRef.current
            ? drawDataUrlOntoCanvas(snap.shirtPaintDataUrl, shirtPaintCanvasRef.current)
            : Promise.resolve(),
          pantsPaintCanvasRef.current
            ? drawDataUrlOntoCanvas(snap.pantsPaintDataUrl, pantsPaintCanvasRef.current)
            : Promise.resolve(),
          shirtMaskCanvasRef.current
            ? drawDataUrlOntoCanvas(snap.shirtMaskDataUrl, shirtMaskCanvasRef.current)
            : Promise.resolve(),
          pantsMaskCanvasRef.current
            ? drawDataUrlOntoCanvas(snap.pantsMaskDataUrl, pantsMaskCanvasRef.current)
            : Promise.resolve(),
        ]);

        setShirtState(normShirt);
        setPantsState(normPants);
        setAvatarSkinColor(snap.avatarSkinColor);
        if (typeof snap.wearShirt === 'boolean') setWearShirt(snap.wearShirt);
        if (typeof snap.wearPants === 'boolean') setWearPants(snap.wearPants);
        // Only overwrite activeKind during initial hydration on Main Tab; keep Section Tabs locked to their section kind
        if (!sectionFocus && !wasHydrated) {
          setActiveKind(snap.activeKind);
        }
        setPaintVersion((v) => v + 1);
      } finally {
        hydrationReadyRef.current = true;
        window.setTimeout(() => {
          isApplyingRemoteRef.current = false;
          suppressDirtyRef.current = false;
        }, 60);
      }
    },
    [ensureExternalImagesCached, sectionFocus],
  );

  // Set up BroadcastChannel + IndexedDB cross-tab synchronization & daemon boot session check
  useEffect(() => {
    let cancelled = false;
    const client = new StudioTabSyncClient(
      (snap) => {
        void applyRemoteSnapshot(snap);
      },
      () => latestSnapshotGetterRef.current(),
      sectionFocus,
    );
    syncClientRef.current = client;

    void (async () => {
      const { resetToDefault } = await ensureDaemonBootSession();
      if (cancelled) return;

      void listSavedOutfits().then((list) => {
        if (!cancelled) setSavedOutfits(list);
      });

      if (resetToDefault) {
        suppressDirtyRef.current = true;
        isApplyingRemoteRef.current = true;
        shirtPaintCanvasRef.current?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
        pantsPaintCanvasRef.current?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
        shirtMaskCanvasRef.current?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
        pantsMaskCanvasRef.current?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
        setShirtState(createDefaultClothingState('shirt'));
        setPantsState(createDefaultClothingState('pants'));
        setWearShirt(sectionFocus ? sectionFocus.kind === 'shirt' : true);
        setWearPants(sectionFocus ? sectionFocus.kind === 'pants' : false);
        setActiveKind(sectionFocus?.kind ?? 'shirt');
        setAvatarSkinColor('#E0AC69');
        setLeftPanelWidth(DEFAULT_STUDIO_UI_SETTINGS.leftPanelWidth);
        setRightPanelWidth(DEFAULT_STUDIO_UI_SETTINGS.rightPanelWidth);
        setMaskExportWithTemplate(DEFAULT_STUDIO_UI_SETTINGS.maskExportWithTemplate);
        setMirrorSymmetry(DEFAULT_STUDIO_UI_SETTINGS.mirrorSymmetry);
        setShowRegionOutlines(DEFAULT_STUDIO_UI_SETTINGS.showRegionOutlines);
        setShowPixelGrid(Boolean(focusedRegion) || DEFAULT_STUDIO_UI_SETTINGS.showPixelGrid);
        setSelectedDecalId(null);
        setLoadedOutfitId(null);
        setIsDirty(false);
        setPaintVersion((v) => v + 1);
        hydrationReadyRef.current = true;
        window.setTimeout(() => {
          isApplyingRemoteRef.current = false;
          suppressDirtyRef.current = false;
        }, 80);
        return;
      }

      const stored = await loadSnapshotFromIndexedDb();
      if (cancelled) return;
      if (stored) {
        await applyRemoteSnapshot(stored);
      } else {
        hydrationReadyRef.current = true;
      }
      client.requestSyncFromPeers();
    })();

    return () => {
      cancelled = true;
      client.dispose();
      syncClientRef.current = null;
    };
  }, [applyRemoteSnapshot, focusedRegion, sectionFocus]);

  // Publish local edits to all open browser tabs & track unsaved changes (isDirty)
  useEffect(() => {
    if (!hydrationReadyRef.current) return;
    if (!suppressDirtyRef.current) {
      setIsDirty(true);
    }
    if (isApplyingRemoteRef.current || isDrawingRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (isApplyingRemoteRef.current || isDrawingRef.current || !syncClientRef.current) return;
      const nextRev = Math.max(syncRevisionRef.current + 1, Date.now());
      syncRevisionRef.current = nextRev;
      const snap = buildCurrentSnapshot(nextRev);
      if (snap) {
        void syncClientRef.current.publish(snap);
      }
    }, 55);
    return () => window.clearTimeout(timer);
  }, [shirtState, pantsState, avatarSkinColor, wearShirt, wearPants, paintVersion, buildCurrentSnapshot]);

  // Prevent accidentally closing the main tab (http://localhost:3000) when outfit has unsaved progress
  useEffect(() => {
    if (sectionFocus || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [sectionFocus, isDirty]);

  // Persist UI toggle settings whenever changed by the user
  useEffect(() => {
    if (!hydrationReadyRef.current) return;
    saveStudioSettings({
      maskExportWithTemplate,
      mirrorSymmetry,
      showRegionOutlines,
      showPixelGrid,
    });
  }, [maskExportWithTemplate, mirrorSymmetry, showRegionOutlines, showPixelGrid]);

  // Save & Load Outfits handlers (distinct from PNG export)
  const buildOutfitPreviewThumbnail = useCallback((): string => {
    const srcCanvas =
      (wearShirt || !wearPants ? shirtCleanCanvasRef.current : pantsCleanCanvasRef.current) ??
      shirtCleanCanvasRef.current;
    if (!srcCanvas) return '';
    const thumb = document.createElement('canvas');
    thumb.width = 144;
    thumb.height = 138;
    const ctx = thumb.getContext('2d');
    if (ctx) {
      ctx.drawImage(srcCanvas, 0, 0, thumb.width, thumb.height);
    }
    return thumb.toDataURL('image/png');
  }, [wearShirt, wearPants]);

  const handleSaveOutfitNew = useCallback(
    async (name: string) => {
      const now = Date.now();
      const record: SavedOutfitRecord = {
        id: `outfit-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || 'Untitled Outfit',
        createdAt: now,
        updatedAt: now,
        activeKind,
        shirtState,
        pantsState,
        shirtPaintDataUrl: shirtPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsPaintDataUrl: pantsPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        shirtMaskDataUrl: shirtMaskCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsMaskDataUrl: pantsMaskCanvasRef.current?.toDataURL('image/png') ?? '',
        wearShirt,
        wearPants,
        avatarSkinColor,
        previewDataUrl: buildOutfitPreviewThumbnail(),
      };
      await saveOutfitRecord(record);
      const list = await listSavedOutfits();
      setSavedOutfits(list);
      setLoadedOutfitId(record.id);
      setIsDirty(false);
      setOutfitsModalOpen(false);
      setExportNotice(`Saved outfit "${record.name}" to your library.`);
      window.setTimeout(() => setExportNotice(null), 3500);
    },
    [
      activeKind,
      avatarSkinColor,
      buildOutfitPreviewThumbnail,
      pantsState,
      shirtState,
      wearPants,
      wearShirt,
    ],
  );

  const handleOverwriteOutfit = useCallback(
    async (id: string, name: string) => {
      const existing = savedOutfits.find((o) => o.id === id);
      const now = Date.now();
      const record: SavedOutfitRecord = {
        id,
        name: name.trim() || existing?.name || 'Saved Outfit',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        activeKind,
        shirtState,
        pantsState,
        shirtPaintDataUrl: shirtPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsPaintDataUrl: pantsPaintCanvasRef.current?.toDataURL('image/png') ?? '',
        shirtMaskDataUrl: shirtMaskCanvasRef.current?.toDataURL('image/png') ?? '',
        pantsMaskDataUrl: pantsMaskCanvasRef.current?.toDataURL('image/png') ?? '',
        wearShirt,
        wearPants,
        avatarSkinColor,
        previewDataUrl: buildOutfitPreviewThumbnail(),
      };
      await saveOutfitRecord(record);
      const list = await listSavedOutfits();
      setSavedOutfits(list);
      setLoadedOutfitId(record.id);
      setIsDirty(false);
      setOutfitsModalOpen(false);
      setExportNotice(`Updated saved outfit "${record.name}".`);
      window.setTimeout(() => setExportNotice(null), 3500);
    },
    [
      activeKind,
      avatarSkinColor,
      buildOutfitPreviewThumbnail,
      pantsState,
      savedOutfits,
      shirtState,
      wearPants,
      wearShirt,
    ],
  );

  const handleLoadOutfit = useCallback(
    async (outfit: SavedOutfitRecord) => {
      suppressDirtyRef.current = true;
      isApplyingRemoteRef.current = true;
      try {
        const normShirt = normalizeClothingStateLayers(outfit.shirtState);
        const normPants = normalizeClothingStateLayers(outfit.pantsState);
        ensureExternalImagesCached(normShirt);
        ensureExternalImagesCached(normPants);

        await Promise.all([
          shirtPaintCanvasRef.current
            ? drawDataUrlOntoCanvas(outfit.shirtPaintDataUrl, shirtPaintCanvasRef.current)
            : Promise.resolve(),
          pantsPaintCanvasRef.current
            ? drawDataUrlOntoCanvas(outfit.pantsPaintDataUrl, pantsPaintCanvasRef.current)
            : Promise.resolve(),
          shirtMaskCanvasRef.current
            ? drawDataUrlOntoCanvas(outfit.shirtMaskDataUrl, shirtMaskCanvasRef.current)
            : Promise.resolve(),
          pantsMaskCanvasRef.current
            ? drawDataUrlOntoCanvas(outfit.pantsMaskDataUrl, pantsMaskCanvasRef.current)
            : Promise.resolve(),
        ]);

        const nextKind = sectionFocus ? sectionFocus.kind : outfit.activeKind || activeKind;
        setShirtState(normShirt);
        setPantsState(normPants);
        if (!sectionFocus && outfit.activeKind) {
          setActiveKind(outfit.activeKind);
        }
        setWearShirt(outfit.wearShirt);
        setWearPants(outfit.wearPants);
        setAvatarSkinColor(outfit.avatarSkinColor);
        setLoadedOutfitId(outfit.id);
        setSelectedDecalId(null);
        setIsDirty(false);
        setOutfitsModalOpen(false);
        setPaintVersion((v) => v + 1);
        setExportNotice(`Loaded outfit "${outfit.name}".`);
        window.setTimeout(() => setExportNotice(null), 3500);

        if (syncClientRef.current) {
          const nextRev = Math.max(syncRevisionRef.current + 1, Date.now());
          syncRevisionRef.current = nextRev;
          const snap: SyncedWorkspaceSnapshot = {
            revision: nextRev,
            senderId: syncClientRef.current.tabId,
            updatedAt: Date.now(),
            activeKind: nextKind,
            avatarSkinColor: outfit.avatarSkinColor,
            wearShirt: outfit.wearShirt,
            wearPants: outfit.wearPants,
            shirtState: normShirt,
            pantsState: normPants,
            shirtPaintDataUrl: outfit.shirtPaintDataUrl,
            pantsPaintDataUrl: outfit.pantsPaintDataUrl,
            shirtMaskDataUrl: outfit.shirtMaskDataUrl,
            pantsMaskDataUrl: outfit.pantsMaskDataUrl,
          };
          void syncClientRef.current.publish(snap);
        }
      } finally {
        window.setTimeout(() => {
          isApplyingRemoteRef.current = false;
          suppressDirtyRef.current = false;
        }, 80);
      }
    },
    [activeKind, ensureExternalImagesCached, sectionFocus],
  );

  const handleDeleteOutfit = useCallback(
    async (id: string) => {
      await deleteSavedOutfitRecord(id);
      const list = await listSavedOutfits();
      setSavedOutfits(list);
      if (loadedOutfitId === id) setLoadedOutfitId(null);
    },
    [loadedOutfitId],
  );

  // Horizontal-only side panel resizing ("ONLY left and right")
  const startSidePanelResize = useCallback(
    (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = side === 'left' ? leftPanelWidth : rightPanelWidth;
      let latestWidth = startWidth;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        if (side === 'left') {
          latestWidth = Math.max(250, Math.min(560, startWidth + dx));
          setLeftPanelWidth(latestWidth);
        } else {
          latestWidth = Math.max(260, Math.min(640, startWidth - dx));
          setRightPanelWidth(latestWidth);
        }
      };

      const onUp = () => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        if (side === 'left') {
          saveStudioSettings({ leftPanelWidth: latestWidth });
        } else {
          saveStudioSettings({ rightPanelWidth: latestWidth });
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [leftPanelWidth, rightPanelWidth],
  );

  // Load bundled Roblox template PNGs immediately from static files & sync payload updates
  useEffect(() => {
    const loadImg = (src: string, target: 'shirt' | 'pants') => {
      const img = new Image();
      img.onload = () => {
        templateImagesRef.current[target] = img;
        setTemplateImagesReady((v) => v + 1);
      };
      img.src = src;
    };

    const shirtSrc =
      templatesPayload?.templates.shirt.dataUrl ??
      '/assets/aistudio/Template-Shirts-R15_c87e4dfb.png';
    const pantsSrc =
      templatesPayload?.templates.pants.dataUrl ??
      '/assets/aistudio/Template-Pants-R15_c57244d5.png';

    loadImg(shirtSrc, 'shirt');
    loadImg(pantsSrc, 'pants');
  }, [templatesPayload]);

  const isCroppedSectionView = Boolean(focusedRegion && !viewFullSheetInSection);
  const displayWidth = isCroppedSectionView && focusedRegion ? focusedRegion.w : TEMPLATE_WIDTH;
  const displayHeight = isCroppedSectionView && focusedRegion ? focusedRegion.h : TEMPLATE_HEIGHT;

  // Re-render 2D canvas + 3D composite textures whenever state or paint changes
  useEffect(() => {
    const shirtClean = shirtCleanCanvasRef.current;
    const pantsClean = pantsCleanCanvasRef.current;
    const fullDisplay = fullCompositeDisplayCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!shirtClean || !pantsClean || !fullDisplay || !display) return;

    renderPreLayeredClothing(
      shirtClean,
      shirtState,
      shirtPaintCanvasRef.current,
      templateImagesRef.current.shirt,
      decalImagesRef.current,
      false,
      shirtMaskCanvasRef.current,
    );
    renderPreLayeredClothing(
      pantsClean,
      pantsState,
      pantsPaintCanvasRef.current,
      templateImagesRef.current.pants,
      decalImagesRef.current,
      false,
      pantsMaskCanvasRef.current,
    );

    const activePaint =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const activeMask =
      activeKind === 'shirt' ? shirtMaskCanvasRef.current : pantsMaskCanvasRef.current;
    const activeTemplateImg =
      activeKind === 'shirt' ? templateImagesRef.current.shirt : templateImagesRef.current.pants;

    renderPreLayeredClothing(
      fullDisplay,
      activeState,
      activePaint,
      activeTemplateImg,
      decalImagesRef.current,
      true,
      activeMask,
    );

    const fCtx = fullDisplay.getContext('2d');
    if (fCtx) {
      // Optional crisp UV cut boundary guides
      if (showRegionOutlines) {
        fCtx.save();
        fCtx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
        fCtx.lineWidth = 1;
        fCtx.setLineDash([4, 3]);
        for (const r of ROBLOX_UV_REGIONS) {
          fCtx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        }
        fCtx.setLineDash([]);
        if (selectedDecalId) {
          const dec = activeState.decals.find((d) => d.id === selectedDecalId);
          if (
            dec &&
            dec.visible &&
            dec.type !== 'base-paint' &&
            dec.type !== 'ai-garment'
          ) {
            fCtx.strokeStyle = '#38BDF8';
            fCtx.lineWidth = 1.5;
            fCtx.strokeRect(dec.x - 2, dec.y - 2, dec.width + 4, dec.height + 4);
          }
        }
        fCtx.restore();
      }

      // Live shape rubber-band preview
      if (shapePreview) {
        fCtx.save();
        fCtx.strokeStyle = brushColor;
        fCtx.fillStyle = brushColor;
        fCtx.globalAlpha = Math.min(0.85, brushOpacity);
        fCtx.lineWidth = Math.max(1, brushSize);
        fCtx.lineCap = 'round';
        fCtx.lineJoin = 'round';

        let { x1, y1, x2, y2 } = shapePreview;
        if (shapePreview.shiftKey && shapePreview.tool !== 'line') {
          const side = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
          x2 = x1 + Math.sign(x2 - x1 || 1) * side;
          y2 = y1 + Math.sign(y2 - y1 || 1) * side;
        } else if (shapePreview.shiftKey && shapePreview.tool === 'line') {
          const dx = x2 - x1;
          const dy = y2 - y1;
          const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const dist = Math.hypot(dx, dy);
          x2 = Math.round(x1 + Math.cos(angle) * dist);
          y2 = Math.round(y1 + Math.sin(angle) * dist);
        }

        if (shapePreview.tool === 'line') {
          fCtx.beginPath();
          fCtx.moveTo(x1, y1);
          fCtx.lineTo(x2, y2);
          fCtx.stroke();
        } else if (shapePreview.tool === 'rect') {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);
          if (shapeFilled) fCtx.fillRect(rx, ry, rw, rh);
          else fCtx.strokeRect(rx, ry, rw, rh);
        } else if (shapePreview.tool === 'ellipse') {
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          const rx = Math.max(1, Math.abs(x2 - x1) / 2);
          const ry = Math.max(1, Math.abs(y2 - y1) / 2);
          fCtx.beginPath();
          fCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          if (shapeFilled) fCtx.fill();
          else fCtx.stroke();
        }
        fCtx.restore();
      }
    }

    // Blit either full 585x559 sheet or cropped Section Tab canvas
    display.width = displayWidth;
    display.height = displayHeight;
    const dCtx = display.getContext('2d');
    if (dCtx) {
      dCtx.clearRect(0, 0, displayWidth, displayHeight);
      if (isCroppedSectionView && focusedRegion) {
        dCtx.drawImage(
          fullDisplay,
          focusedRegion.x,
          focusedRegion.y,
          focusedRegion.w,
          focusedRegion.h,
          0,
          0,
          focusedRegion.w,
          focusedRegion.h,
        );
      } else {
        dCtx.drawImage(fullDisplay, 0, 0);
      }
    }

    // Build 3D avatar composite synced with active skin tone (skip during shape rubber-band drag for 60fps preview)
    if (!shapePreview) {
      const composite = buildAvatarCompositeTextures(avatarSkinColor, shirtClean, pantsClean, {
        wearShirt,
        wearPants,
      });
      setAvatarTextures((prev) => ({
        torsoArmCanvas: composite.torsoLimbArmCanvas,
        legCanvas: composite.legCanvas,
        diagnostics: composite.diagnostics,
        version: (prev?.version ?? 0) + 1,
      }));
    }
  }, [
    shirtState,
    pantsState,
    activeKind,
    activeState,
    paintVersion,
    templateImagesReady,
    showRegionOutlines,
    selectedDecalId,
    avatarSkinColor,
    wearShirt,
    wearPants,
    photoLoadedTick,
    shapePreview,
    brushColor,
    brushOpacity,
    brushSize,
    shapeFilled,
    isCroppedSectionView,
    focusedRegion,
    displayWidth,
    displayHeight,
  ]);

  // Open a UV section in a new synced browser tab (blocks duplicates if already in or open elsewhere)
  const openSectionInNewTab = useCallback(
    (kind: ClothingKind, regionId: string) => {
      // Do not re-open the same section when already inside its open section tab
      if (focusedRegion && activeKind === kind && focusedRegion.id === regionId) {
        return;
      }

      const client = syncClientRef.current;
      if (client?.isSectionOpenElsewhere(kind, regionId)) {
        const reg = ROBLOX_UV_REGIONS.find((r) => r.id === regionId);
        setExportNotice(`${reg?.label ?? 'Section'} is already open in another tab.`);
        window.setTimeout(() => setExportNotice(null), 2600);
        return;
      }

      if (client) {
        const nextRev = Math.max(syncRevisionRef.current + 1, Date.now());
        syncRevisionRef.current = nextRev;
        const snap = latestSnapshotGetterRef.current();
        if (snap) {
          void client.publish({ ...snap, revision: nextRev });
        }
      }

      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'section');
      url.searchParams.set('kind', kind);
      url.searchParams.set('region', regionId);
      const link = document.createElement('a');
      link.href = url.toString();
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },
    [activeKind, focusedRegion],
  );

  // Export 585x559 PNG (masked with the bundled template image by default)
  const handleExportPng = useCallback(() => {
    const cleanCanvas =
      activeKind === 'shirt' ? shirtCleanCanvasRef.current : pantsCleanCanvasRef.current;
    if (!cleanCanvas) return;

    const activeTemplateImg =
      activeKind === 'shirt' ? templateImagesRef.current.shirt : templateImagesRef.current.pants;
    const exportCanvas = maskExportWithTemplate
      ? buildTemplateMaskedExportCanvas(cleanCanvas, activeTemplateImg)
      : cleanCanvas;

    const dataUrl = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    const slug = activeState.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = dataUrl;
    a.download = `${slug || activeKind}-585x559.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setExportNotice(
      `Exported ${activeKind === 'shirt' ? 'Shirt' : 'Pants'} (${TEMPLATE_WIDTH}×${TEMPLATE_HEIGHT} PNG${maskExportWithTemplate ? ', masked with template' : ''}) ready for Roblox Creator Dashboard.`,
    );
    setTimeout(() => setExportNotice(null), 4000);
  }, [activeKind, activeState.name, maskExportWithTemplate]);

  const lastExportTriggerRef = useRef(exportTrigger);
  useEffect(() => {
    if (exportTrigger > 0 && exportTrigger !== lastExportTriggerRef.current) {
      lastExportTriggerRef.current = exportTrigger;
      handleExportPng();
    }
  }, [exportTrigger, handleExportPng]);

  // History (Undo & Redo)
  const getActiveCanvases = useCallback(() => {
    return {
      paint: activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current,
      mask: activeKind === 'shirt' ? shirtMaskCanvasRef.current : pantsMaskCanvasRef.current,
      clean: activeKind === 'shirt' ? shirtCleanCanvasRef.current : pantsCleanCanvasRef.current,
    };
  }, [activeKind]);

  const pushHistory = useCallback(() => {
    const { paint, mask } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    const mCtx = mask?.getContext('2d');
    if (!pCtx || !mCtx) return;

    const entry: HistoryEntry = {
      paint: pCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      mask: mCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      decals: activeState.decals.map((d) => ({ ...d })),
    };

    const bucket = historyRef.current[activeKind];
    bucket.undo.push(entry);
    if (bucket.undo.length > 25) bucket.undo.shift();
    bucket.redo = [];
  }, [activeKind, activeState.decals, getActiveCanvases]);

  const handleUndo = useCallback(() => {
    const bucket = historyRef.current[activeKind];
    const snap = bucket.undo.pop();
    if (!snap) return;

    const { paint, mask } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    const mCtx = mask?.getContext('2d');
    if (!pCtx || !mCtx) return;

    bucket.redo.push({
      paint: pCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      mask: mCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      decals: activeState.decals.map((d) => ({ ...d })),
    });

    pCtx.putImageData(snap.paint, 0, 0);
    mCtx.putImageData(snap.mask, 0, 0);
    setActiveState((prev) => ({ ...prev, decals: snap.decals }));
    setPaintVersion((v) => v + 1);
  }, [activeKind, activeState.decals, getActiveCanvases, setActiveState]);

  const handleRedo = useCallback(() => {
    const bucket = historyRef.current[activeKind];
    const snap = bucket.redo.pop();
    if (!snap) return;

    const { paint, mask } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    const mCtx = mask?.getContext('2d');
    if (!pCtx || !mCtx) return;

    bucket.undo.push({
      paint: pCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      mask: mCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT),
      decals: activeState.decals.map((d) => ({ ...d })),
    });

    pCtx.putImageData(snap.paint, 0, 0);
    mCtx.putImageData(snap.mask, 0, 0);
    setActiveState((prev) => ({ ...prev, decals: snap.decals }));
    setPaintVersion((v) => v + 1);
  }, [activeKind, activeState.decals, getActiveCanvases, setActiveState]);

  const handleClearPaint = () => {
    pushHistory();
    const { paint, mask } = getActiveCanvases();
    paint?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    mask?.getContext('2d')?.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    setPaintVersion((v) => v + 1);
  };

  const handleFlipPaint = (axis: 'h' | 'v') => {
    const { paint } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    if (!paint || !pCtx) return;

    pushHistory();
    const targetRegion =
      isCroppedSectionView && focusedRegion
        ? focusedRegion
        : { x: 0, y: 0, w: TEMPLATE_WIDTH, h: TEMPLATE_HEIGHT };

    const temp = document.createElement('canvas');
    temp.width = targetRegion.w;
    temp.height = targetRegion.h;
    const tCtx = temp.getContext('2d');
    if (!tCtx) return;

    tCtx.drawImage(
      paint,
      targetRegion.x,
      targetRegion.y,
      targetRegion.w,
      targetRegion.h,
      0,
      0,
      targetRegion.w,
      targetRegion.h,
    );

    pCtx.save();
    pCtx.clearRect(targetRegion.x, targetRegion.y, targetRegion.w, targetRegion.h);
    pCtx.translate(
      axis === 'h' ? targetRegion.x + targetRegion.w : targetRegion.x,
      axis === 'v' ? targetRegion.y + targetRegion.h : targetRegion.y,
    );
    pCtx.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1);
    pCtx.drawImage(temp, 0, 0);
    pCtx.restore();
    setPaintVersion((v) => v + 1);
  };

  // Pointer interaction on 2D UV Canvas
  const draggingDecalRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const smartSeedColorRef = useRef<[number, number, number] | null>(null);
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const baseX = isCroppedSectionView && focusedRegion ? focusedRegion.x : 0;
    const baseY = isCroppedSectionView && focusedRegion ? focusedRegion.y : 0;
    const spanW = isCroppedSectionView && focusedRegion ? focusedRegion.w : TEMPLATE_WIDTH;
    const spanH = isCroppedSectionView && focusedRegion ? focusedRegion.h : TEMPLATE_HEIGHT;

    const x = baseX + Math.floor(((e.clientX - rect.left) / rect.width) * spanW);
    const y = baseY + Math.floor(((e.clientY - rect.top) / rect.height) * spanH);
    return {
      x: Math.max(0, Math.min(TEMPLATE_WIDTH - 1, x)),
      y: Math.max(0, Math.min(TEMPLATE_HEIGHT - 1, y)),
    };
  };

  const getBasePaintOffset = useCallback(() => {
    const base = activeState.decals.find(
      (d) => d.type === 'base-paint' || d.id === BASE_DRAWING_LAYER_ID,
    );
    return {
      x: base?.x ?? 0,
      y: base?.y ?? 0,
      visible: base?.visible ?? true,
      id: base?.id ?? BASE_DRAWING_LAYER_ID,
    };
  }, [activeState.decals]);

  const ensureBasePaintVisible = useCallback(() => {
    const base = activeState.decals.find(
      (d) => d.type === 'base-paint' || d.id === BASE_DRAWING_LAYER_ID,
    );
    if (base && !base.visible) {
      setActiveState((prev) => ({
        ...prev,
        decals: prev.decals.map((d) => (d.id === base.id ? { ...d, visible: true } : d)),
      }));
    }
  }, [activeState.decals, setActiveState]);

  const drawBrushOrCutSegment = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    mode: 'brush' | 'eraser',
  ) => {
    const { paint, mask } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    const mCtx = mask?.getContext('2d');
    if (!pCtx || !mCtx) return;

    const baseOffset = getBasePaintOffset();

    const drawSeg = (ax: number, ay: number, bx: number, by: number) => {
      pCtx.save();
      pCtx.lineCap = 'round';
      pCtx.lineJoin = 'round';
      pCtx.lineWidth = brushSize;

      mCtx.save();
      mCtx.lineCap = 'round';
      mCtx.lineJoin = 'round';
      mCtx.lineWidth = brushSize;

      if (mode === 'eraser') {
        pCtx.globalCompositeOperation = 'destination-out';
        pCtx.strokeStyle = 'rgba(0,0,0,1)';
        mCtx.globalCompositeOperation = 'source-over';
        mCtx.strokeStyle = '#000000';
      } else {
        pCtx.globalCompositeOperation = 'source-over';
        pCtx.globalAlpha = brushOpacity;
        pCtx.strokeStyle = brushColor;
        // Clear any previously erased mask holes under the new brush stroke
        mCtx.globalCompositeOperation = 'destination-out';
        mCtx.strokeStyle = 'rgba(0,0,0,1)';
      }

      pCtx.beginPath();
      pCtx.moveTo(ax - baseOffset.x, ay - baseOffset.y);
      pCtx.lineTo(bx - baseOffset.x, by - baseOffset.y);
      pCtx.stroke();
      pCtx.restore();

      mCtx.beginPath();
      mCtx.moveTo(ax, ay);
      mCtx.lineTo(bx, by);
      mCtx.stroke();
      mCtx.restore();
    };

    drawSeg(x1, y1, x2, y2);

    if (mirrorSymmetry) {
      const reg = findRegionAt(x1, y1);
      if (reg?.id === 'torso-front' || reg?.id === 'torso-back') {
        const center = reg.x + reg.w / 2;
        drawSeg(center * 2 - x1, y1, center * 2 - x2, y2);
      } else if (reg?.group === 'rightLimb' && reg.face === 'FRONT') {
        const dx1 = x1 - 217;
        const dx2 = x2 - 217;
        drawSeg(308 + (64 - dx1), y1, 308 + (64 - dx2), y2);
      } else if (reg?.group === 'leftLimb' && reg.face === 'FRONT') {
        const dx1 = x1 - 308;
        const dx2 = x2 - 308;
        drawSeg(217 + (64 - dx1), y1, 217 + (64 - dx2), y2);
      }
    }

    setPaintVersion((v) => v + 1);
  };

  const commitShape = (
    tool: 'line' | 'rect' | 'ellipse',
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    shiftKey: boolean,
  ) => {
    const { paint, mask } = getActiveCanvases();
    const pCtx = paint?.getContext('2d');
    const mCtx = mask?.getContext('2d');
    if (!pCtx || !mCtx) return;

    const baseOffset = getBasePaintOffset();
    ensureBasePaintVisible();

    let fx2 = x2;
    let fy2 = y2;
    if (shiftKey && tool !== 'line') {
      const side = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
      fx2 = x1 + Math.sign(x2 - x1 || 1) * side;
      fy2 = y1 + Math.sign(y2 - y1 || 1) * side;
    } else if (shiftKey && tool === 'line') {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const dist = Math.hypot(dx, dy);
      fx2 = Math.round(x1 + Math.cos(angle) * dist);
      fy2 = Math.round(y1 + Math.sin(angle) * dist);
    }

    const renderToCtx = (ctx: CanvasRenderingContext2D, isMaskClear: boolean) => {
      const ox = isMaskClear ? 0 : baseOffset.x;
      const oy = isMaskClear ? 0 : baseOffset.y;
      const sx1 = x1 - ox;
      const sy1 = y1 - oy;
      const sx2 = fx2 - ox;
      const sy2 = fy2 - oy;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1, brushSize);
      if (isMaskClear) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.fillStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalAlpha = brushOpacity;
        ctx.strokeStyle = brushColor;
        ctx.fillStyle = brushColor;
      }

      if (tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      } else if (tool === 'rect') {
        const rx = Math.min(sx1, sx2);
        const ry = Math.min(sy1, sy2);
        const rw = Math.max(1, Math.abs(sx2 - sx1));
        const rh = Math.max(1, Math.abs(sy2 - sy1));
        if (shapeFilled) ctx.fillRect(rx, ry, rw, rh);
        else ctx.strokeRect(rx, ry, rw, rh);
      } else if (tool === 'ellipse') {
        const cx = (sx1 + sx2) / 2;
        const cy = (sy1 + sy2) / 2;
        const rx = Math.max(1, Math.abs(sx2 - sx1) / 2);
        const ry = Math.max(1, Math.abs(sy2 - sy1) / 2);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        if (shapeFilled) ctx.fill();
        else ctx.stroke();
      }
      ctx.restore();
    };

    renderToCtx(pCtx, false);
    renderToCtx(mCtx, true);
    setPaintVersion((v) => v + 1);
  };

  const addTextAt = useCallback(
    (x: number, y: number, initialText = 'ZENDER') => {
      pushHistory();
      const id = `decal-text-${Date.now()}`;
      const newDecal: DecalItem = {
        id,
        type: 'text',
        label: initialText,
        x: Math.max(0, Math.min(TEMPLATE_WIDTH - 90, x - 45)),
        y: Math.max(0, Math.min(TEMPLATE_HEIGHT - 26, y - 13)),
        width: 96,
        height: 28,
        color: brushColor,
        text: initialText,
        fontFamily: STUDIO_FONTS[0].css,
        fontSize: 18,
        fontWeight: '700',
        italic: false,
        letterSpacing: 0,
        strokeColor: '#0F172A',
        strokeWidth: 0,
        rotation: 0,
        opacity: 1,
        align: 'center',
        visible: true,
      };
      setActiveState((prev) => ({
        ...prev,
        decals: ensureBaseDrawingLayer([...prev.decals, newDecal]),
      }));
      setSelectedDecalId(id);
      setActiveTool('select');
    },
    [brushColor, pushHistory, setActiveState],
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.detail >= 2) {
      return;
    }
    const { x, y } = getCanvasCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'eyedropper') {
      const full = fullCompositeDisplayCanvasRef.current;
      const ctx = full?.getContext('2d');
      if (ctx) {
        const pixel = ctx.getImageData(x, y, 1, 1).data;
        if (pixel[3] > 0) {
          const hex =
            '#' +
            [pixel[0], pixel[1], pixel[2]]
              .map((v) => v.toString(16).padStart(2, '0'))
              .join('');
          setBrushColor(hex);
          setActiveTool('brush');
        }
      }
      return;
    }

    if (activeTool === 'text') {
      addTextAt(x, y, 'TEXT');
      return;
    }

    if (activeTool === 'select') {
      // Check graphic/text decals first so full-canvas layers (Base Drawing / AI Garment) don't steal clicks
      let hitDecal = [...activeState.decals]
        .reverse()
        .find(
          (d) =>
            d.visible &&
            d.type !== 'base-paint' &&
            d.type !== 'ai-garment' &&
            x >= d.x &&
            x <= d.x + d.width &&
            y >= d.y &&
            y <= d.y + d.height,
        );

      if (!hitDecal && selectedDecalId) {
        const selectedLayer = activeState.decals.find((d) => d.id === selectedDecalId);
        if (
          selectedLayer &&
          selectedLayer.visible &&
          (selectedLayer.type === 'base-paint' || selectedLayer.type === 'ai-garment')
        ) {
          hitDecal = selectedLayer;
        }
      }

      if (!hitDecal) {
        const baseLayer = activeState.decals.find(
          (d) => d.type === 'base-paint' || d.id === BASE_DRAWING_LAYER_ID,
        );
        const paintCtx = getActiveCanvases().paint?.getContext('2d');
        if (baseLayer && baseLayer.visible && paintCtx) {
          const px = Math.round(x - baseLayer.x);
          const py = Math.round(y - baseLayer.y);
          if (px >= 0 && px < TEMPLATE_WIDTH && py >= 0 && py < TEMPLATE_HEIGHT) {
            const alpha = paintCtx.getImageData(px, py, 1, 1).data[3];
            if (alpha > 10) hitDecal = baseLayer;
          }
        }
      }

      if (hitDecal) {
        pushHistory();
        setSelectedDecalId(hitDecal.id);
        draggingDecalRef.current = {
          id: hitDecal.id,
          offsetX: x - hitDecal.x,
          offsetY: y - hitDecal.y,
        };
      } else {
        setSelectedDecalId(null);
      }
      return;
    }

    const { paint, mask, clean } = getActiveCanvases();
    if (!paint || !mask || !clean) return;
    const baseOffset = getBasePaintOffset();

    if (activeTool === 'fill') {
      pushHistory();
      ensureBasePaintVisible();
      const filled = applyBucketFillAt({
        sampleCanvas: clean,
        paintCanvas: paint,
        maskCanvas: mask,
        startX: x,
        startY: y,
        fillHex: brushColor,
        tolerance: 26,
        paintOffsetX: baseOffset.x,
        paintOffsetY: baseOffset.y,
      });
      if (filled) setPaintVersion((v) => v + 1);
      return;
    }

    if (activeTool === 'smart-eraser') {
      pushHistory();
      isDrawingRef.current = smartEraserMode === 'brush';
      lastPointRef.current = { x, y };
      const picked = applySmartEraserAt({
        sampleCanvas: clean,
        paintCanvas: paint,
        maskCanvas: mask,
        startX: x,
        startY: y,
        tolerance: smartEraserTolerance,
        mode: smartEraserMode,
        brushRadius: Math.max(3, brushSize / 2),
        paintOffsetX: baseOffset.x,
        paintOffsetY: baseOffset.y,
      });
      smartSeedColorRef.current = picked;
      if (picked) setPaintVersion((v) => v + 1);
      return;
    }

    if (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse') {
      isDrawingRef.current = true;
      shapeStartRef.current = { x, y };
      setShapePreview({
        tool: activeTool,
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        shiftKey: e.shiftKey,
      });
      return;
    }

    // Brush or Cut Eraser
    pushHistory();
    if (activeTool !== 'eraser') ensureBasePaintVisible();
    isDrawingRef.current = true;
    lastPointRef.current = { x, y };
    drawBrushOrCutSegment(x, y, x, y, activeTool === 'eraser' ? 'eraser' : 'brush');
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    const region = findRegionAt(x, y);
    setHoverInfo({ x, y, region: region?.label });

    if (draggingDecalRef.current) {
      const drag = draggingDecalRef.current;
      isDrawingRef.current = true;
      setActiveState((prev) => ({
        ...prev,
        decals: prev.decals.map((d) =>
          d.id === drag.id
            ? {
                ...d,
                x: Math.round(x - drag.offsetX),
                y: Math.round(y - drag.offsetY),
              }
            : d,
        ),
      }));
      return;
    }

    if (shapeStartRef.current && (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse')) {
      setShapePreview({
        tool: activeTool,
        x1: shapeStartRef.current.x,
        y1: shapeStartRef.current.y,
        x2: x,
        y2: y,
        shiftKey: e.shiftKey,
      });
      return;
    }

    if (isDrawingRef.current && activeTool === 'smart-eraser' && smartEraserMode === 'brush') {
      const { paint, mask, clean } = getActiveCanvases();
      const baseOffset = getBasePaintOffset();
      if (paint && mask && clean && smartSeedColorRef.current) {
        applySmartEraserAt({
          sampleCanvas: clean,
          paintCanvas: paint,
          maskCanvas: mask,
          startX: x,
          startY: y,
          tolerance: smartEraserTolerance,
          mode: 'brush',
          brushRadius: Math.max(3, brushSize / 2),
          targetColor: smartSeedColorRef.current,
          paintOffsetX: baseOffset.x,
          paintOffsetY: baseOffset.y,
        });
        setPaintVersion((v) => v + 1);
      }
      return;
    }

    if (isDrawingRef.current && lastPointRef.current && (activeTool === 'brush' || activeTool === 'eraser')) {
      drawBrushOrCutSegment(
        lastPointRef.current.x,
        lastPointRef.current.y,
        x,
        y,
        activeTool === 'eraser' ? 'eraser' : 'brush',
      );
      lastPointRef.current = { x, y };
    }
  };

  const handleCanvasPointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (shapeStartRef.current && shapePreview) {
      pushHistory();
      commitShape(
        shapePreview.tool,
        shapePreview.x1,
        shapePreview.y1,
        shapePreview.x2,
        shapePreview.y2,
        e?.shiftKey ?? shapePreview.shiftKey,
      );
      shapeStartRef.current = null;
      setShapePreview(null);
    }

    const wasInteracting = isDrawingRef.current || Boolean(draggingDecalRef.current);
    isDrawingRef.current = false;
    draggingDecalRef.current = null;
    lastPointRef.current = null;
    smartSeedColorRef.current = null;

    if (wasInteracting) {
      // Trigger cross-tab publish on pointer release
      setPaintVersion((v) => v + 1);
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // When already inside an open focused section tab, do not open another tab on double-click
    if (focusedRegion && !viewFullSheetInSection) {
      return;
    }
    const { x, y } = getCanvasCoords(e);
    const region = findRegionAt(x, y);
    if (!region) return;
    // Also skip if double-clicking the currently open section while viewing the full sheet
    if (focusedRegion && region.id === focusedRegion.id) {
      return;
    }
    // Open this exact UV section in a new synced browser tab
    openSectionInNewTab(activeKind, region.id);
  };

  // Duplicate, Delete, or Reorder Layers (protects Base Drawing layer from deletion/duplication)
  const duplicateSelectedDecal = useCallback(() => {
    if (!selectedDecalId) return;
    const orig = activeState.decals.find((d) => d.id === selectedDecalId);
    if (!orig || orig.type === 'base-paint' || orig.lockedDelete) return;
    pushHistory();
    const copyId = `${orig.id}-copy-${Date.now()}`;
    const copy: DecalItem = {
      ...orig,
      id: copyId,
      label: `${orig.label} Copy`,
      x: orig.x + 8,
      y: orig.y + 8,
    };
    setActiveState((prev) => ({
      ...prev,
      decals: ensureBaseDrawingLayer([...prev.decals, copy]),
    }));
    setSelectedDecalId(copyId);
  }, [activeState.decals, pushHistory, selectedDecalId, setActiveState]);

  const deleteSelectedDecal = useCallback(() => {
    if (!selectedDecalId) return;
    const target = activeState.decals.find((d) => d.id === selectedDecalId);
    if (!target || target.type === 'base-paint' || target.lockedDelete) return;
    pushHistory();
    setActiveState((prev) => ({
      ...prev,
      decals: ensureBaseDrawingLayer(prev.decals.filter((d) => d.id !== selectedDecalId)),
    }));
    setSelectedDecalId(null);
  }, [activeState.decals, pushHistory, selectedDecalId, setActiveState]);

  const moveDecalLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      pushHistory();
      setActiveState((prev) => {
        const list = ensureBaseDrawingLayer(prev.decals);
        const idx = list.findIndex((d) => d.id === id);
        if (idx === -1) return prev;
        // 'up' in visual stack = higher array index (drawn later, on top)
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;
        const copy = [...list];
        const [item] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, item);
        return { ...prev, decals: copy };
      });
    },
    [pushHistory, setActiveState],
  );

  const reorderDecalLayer = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      pushHistory();
      setActiveState((prev) => {
        const list = ensureBaseDrawingLayer(prev.decals);
        const fromIdx = list.findIndex((d) => d.id === sourceId);
        const toIdx = list.findIndex((d) => d.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const copy = [...list];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { ...prev, decals: copy };
      });
    },
    [pushHistory, setActiveState],
  );

  // Keyboard Shortcuts (ignored while typing inside input/textarea/select)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelectedDecal();
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        e.preventDefault();
        setCanvasZoom((z) => Math.min(5, Number((z + 0.25).toFixed(2))));
        return;
      }
      if (mod && key === '-') {
        e.preventDefault();
        setCanvasZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        setCanvasZoom(isCroppedSectionView ? 3 : 1);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedDecalId) {
          e.preventDefault();
          deleteSelectedDecal();
        }
        return;
      }

      if (e.key === 'Escape') {
        setSelectedDecalId(null);
        shapeStartRef.current = null;
        setShapePreview(null);
        setShowShortcutsModal(false);
        return;
      }

      if (mod || e.altKey) return;

      switch (key) {
        case 'v':
          setActiveTool('select');
          break;
        case 'b':
          setActiveTool('brush');
          break;
        case 'm':
          setActiveTool('smart-eraser');
          break;
        case 'e':
          setActiveTool('eraser');
          break;
        case 'g':
          setActiveTool('fill');
          break;
        case 'l':
          setActiveTool('line');
          break;
        case 'u':
          setActiveTool('rect');
          break;
        case 'o':
          setActiveTool('ellipse');
          break;
        case 't':
          setActiveTool('text');
          break;
        case 'i':
          setActiveTool('eyedropper');
          break;
        case 'x':
          setMirrorSymmetry((v) => !v);
          break;
        case 'h':
          setActiveState((prev) => ({
            ...prev,
            showTemplateOverlay: !prev.showTemplateOverlay,
          }));
          break;
        case '[':
          setBrushSize((s) => Math.max(1, s - 2));
          break;
        case ']':
          setBrushSize((s) => Math.min(32, s + 2));
          break;
        case '?':
          setShowShortcutsModal((v) => !v);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    deleteSelectedDecal,
    duplicateSelectedDecal,
    handleRedo,
    handleUndo,
    isCroppedSectionView,
    selectedDecalId,
    setActiveState,
  ]);

  // Region styling updater
  const updateRegionStyle = (
    patch: Partial<{ pattern: FabricPattern; primaryColor: string; secondaryColor: string }>,
  ) => {
    setActiveState((prev) => {
      const groups: BodyGroupId[] =
        selectedGroup === 'all' ? ['torso', 'rightLimb', 'leftLimb'] : [selectedGroup];
      const nextRegions = { ...prev.regions };
      for (const g of groups) {
        nextRegions[g] = { ...nextRegions[g], ...patch };
      }
      return { ...prev, regions: nextRegions };
    });
  };

  const currentRegionStyle = useMemo(() => {
    const targetGroup: BodyGroupId = selectedGroup === 'all' ? 'torso' : selectedGroup;
    return activeState.regions[targetGroup];
  }, [activeState.regions, selectedGroup]);

  // Add Decal helpers
  const addQuickDecal = (type: DecalItem['type']) => {
    pushHistory();
    const defaultX = focusedRegion ? focusedRegion.x + Math.round(focusedRegion.w * 0.12) : 245;
    const defaultY = focusedRegion ? focusedRegion.y + Math.round(focusedRegion.h * 0.4) : 120;
    const id = `decal-${Date.now()}`;
    const base: DecalItem =
      type === 'text'
        ? {
            id,
            type: 'text',
            label: 'STUDIO',
            x: defaultX,
            y: defaultY,
            width: focusedRegion ? Math.min(100, focusedRegion.w - 8) : 100,
            height: 28,
            color: '#FFFFFF',
            text: 'STUDIO',
            fontFamily: STUDIO_FONTS[0].css,
            fontSize: 18,
            fontWeight: '700',
            italic: false,
            letterSpacing: 0,
            strokeColor: '#0F172A',
            strokeWidth: 0,
            rotation: 0,
            opacity: 1,
            align: 'center',
            visible: true,
          }
        : type === 'pocket'
          ? {
              id,
              type: 'pocket',
              label: 'Pocket',
              x: defaultX,
              y: defaultY,
              width: 30,
              height: 32,
              color: '#1E293B',
              secondaryColor: '#94A3B8',
              visible: true,
            }
          : type === 'zipper'
            ? {
                id,
                type: 'zipper',
                label: 'Center Zipper',
                x: focusedRegion ? focusedRegion.x + Math.round(focusedRegion.w / 2) - 8 : 287,
                y: focusedRegion ? focusedRegion.y + 6 : 80,
                width: 16,
                height: 112,
                color: '#334155',
                secondaryColor: '#E2E8F0',
                visible: true,
              }
            : type === 'drawstrings'
              ? {
                  id,
                  type: 'drawstrings',
                  label: 'Hoodie Strings',
                  x: 274,
                  y: 78,
                  width: 42,
                  height: 48,
                  color: '#F8FAFC',
                  visible: true,
                }
              : type === 'stripe'
                ? {
                    id,
                    type: 'stripe',
                    label: 'Accent Stripe',
                    x: focusedRegion ? focusedRegion.x : 231,
                    y: defaultY,
                    width: focusedRegion ? focusedRegion.w : 128,
                    height: 14,
                    color: '#3B82F6',
                    visible: true,
                  }
                : {
                    id,
                    type: 'badge',
                    label: 'ZenderByte Logo',
                    x: defaultX,
                    y: defaultY,
                    width: 32,
                    height: 32,
                    color: '#3b82f6',
                    secondaryColor: '#141414',
                    badgeVariant: 'zenderbyte',
                    visible: true,
                  };

    setActiveState((prev) => ({
      ...prev,
      decals: ensureBaseDrawingLayer([...prev.decals, base]),
    }));
    setSelectedDecalId(id);
    setActiveTool('select');
  };

  const handleUploadDecalImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) return;
      const img = new Image();
      img.onload = () => {
        pushHistory();
        decalImagesRef.current.set(dataUrl, img);
        const id = `decal-img-${Date.now()}`;
        const aspect = img.width / Math.max(1, img.height);
        const width = 56;
        const height = Math.max(16, Math.min(110, Math.round(width / aspect)));
        const newDecal: DecalItem = {
          id,
          type: 'image',
          label: file.name.slice(0, 22),
          x: focusedRegion ? focusedRegion.x + Math.round((focusedRegion.w - width) / 2) : 263,
          y: focusedRegion ? focusedRegion.y + Math.round((focusedRegion.h - height) / 2) : 104,
          width,
          height,
          color: '#FFFFFF',
          opacity: 1,
          rotation: 0,
          imageDataUrl: dataUrl,
          visible: true,
        };
        setActiveState((prev) => ({
          ...prev,
          decals: ensureBaseDrawingLayer([...prev.decals, newDecal]),
        }));
        setSelectedDecalId(id);
        setActiveTool('select');
      };
      img.onerror = () => {
        setAiError('Could not load uploaded decal image.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setAiError('Failed to read uploaded decal file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runLocalAITailor = useCallback(
    async (
      sourceUrl: string,
      mode: 'auto' | ClothingKind,
      note: string,
      reFitLayerId?: string,
    ) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const data: AITailorResponse = await analyzeAndTailorGarmentLocally(
          sourceUrl,
          mode,
          note,
        );

        const targetKind = sectionFocus?.kind ?? data.detectedKind;
        const newLayerId = reFitLayerId ?? `decal-garment-${Date.now()}`;
        const aiLayer: DecalItem = {
          id: newLayerId,
          type: 'ai-garment',
          label: `${data.itemName} Photo`,
          x: 0,
          y: 0,
          width: TEMPLATE_WIDTH,
          height: TEMPLATE_HEIGHT,
          color: data.primaryColor,
          opacity: 1,
          visible: true,
          photoProjection: {
            imageDataUrl: sourceUrl,
            opacity: 1,
            scaleAdjust: 1,
            offsetX: 0,
            offsetY: 0,
            removeBackground: data.removeBackground,
            backgroundHex: data.backgroundHex,
            backgroundTolerance: data.backgroundTolerance,
            torsoFront: data.torsoFront,
            torsoBack: data.torsoBack,
            torsoBackUseSwatch: data.torsoBackUseSwatch,
            rightLimb: data.rightLimb,
            leftLimb: data.leftLimb,
            waistband: data.waistband,
            fabricSwatch: data.fabricSwatch,
            tailoringNotes: data.tailoringNotes,
          },
        };

        const nextStateUpdater = (prev: ClothingProjectState): ClothingProjectState => {
          const existingLayers = ensureBaseDrawingLayer(prev.decals);
          const nextLayers =
            reFitLayerId && existingLayers.some((d) => d.id === reFitLayerId)
              ? existingLayers.map((d) => (d.id === reFitLayerId ? aiLayer : d))
              : [...existingLayers, aiLayer];

          return {
            ...prev,
            kind: targetKind,
            name: data.itemName,
            cutPreset: data.cutPreset as CutPreset,
            shadingStyle: data.shadingStyle,
            shadingOpacity: 0.35,
            collarColor: data.collarColor,
            cuffColor: data.cuffColor,
            showCollar: false,
            showCuffs: false,
            regions: {
              torso: {
                pattern: 'solid',
                primaryColor: data.primaryColor,
                secondaryColor: data.secondaryColor,
              },
              rightLimb: {
                pattern: 'solid',
                primaryColor: data.sleeveColor,
                secondaryColor: data.secondaryColor,
              },
              leftLimb: {
                pattern: 'solid',
                primaryColor: data.sleeveColor,
                secondaryColor: data.secondaryColor,
              },
            },
            decals: nextLayers,
            photoProjection: undefined,
          };
        };

        if (targetKind === 'shirt') {
          setShirtState(nextStateUpdater);
          setWearShirt(true);
        } else {
          setPantsState(nextStateUpdater);
          setWearPants(true);
        }
        if (!sectionFocus) setActiveKind(targetKind);
        setSelectedDecalId(newLayerId);
        setActiveTool('select');
        setPhotoLoadedTick((t) => t + 1);
      } catch (err) {
        setAiError(
          err instanceof Error ? err.message : 'Unable to analyze uploaded garment image.',
        );
      } finally {
        setAiLoading(false);
      }
    },
    [sectionFocus],
  );

  const handleSelectPhotoForAI = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl.startsWith('data:image/')) {
        setAiError('Please select a PNG, JPEG, or WebP image file.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const optimizedUrl = c.toDataURL('image/png');
          const readyImg = new Image();
          readyImg.onload = () => {
            decalImagesRef.current.set(optimizedUrl, readyImg);
            setAiSourceDataUrl(optimizedUrl);
            setPhotoLoadedTick((t) => t + 1);
            void runLocalAITailor(optimizedUrl, aiTargetMode, aiPromptNote);
          };
          readyImg.onerror = () => {
            setAiError('Failed to decode processed garment photo.');
          };
          readyImg.src = optimizedUrl;
        }
      };
      img.onerror = () => {
        setAiError('Could not decode image file. Try a PNG, JPEG, or WebP photo.');
      };
      img.src = rawUrl;
    };
    reader.onerror = () => {
      setAiError('Failed to read garment photo from disk.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const selectedDecal = activeState.decals.find((d) => d.id === selectedDecalId) || null;
  const activeAiLayer =
    selectedDecal?.type === 'ai-garment'
      ? selectedDecal
      : [...activeState.decals].reverse().find((d) => d.type === 'ai-garment') || null;
  const layersTopToBottom = useMemo(
    () => [...ensureBaseDrawingLayer(activeState.decals)].reverse(),
    [activeState.decals],
  );

  const handleRunAITailor = async () => {
    if (!aiSourceDataUrl) return;
    const targetLayerId =
      selectedDecal?.type === 'ai-garment' &&
      selectedDecal.photoProjection?.imageDataUrl === aiSourceDataUrl
        ? selectedDecal.id
        : undefined;
    await runLocalAITailor(aiSourceDataUrl, aiTargetMode, aiPromptNote, targetLayerId);
  };

  const cutOptions = activeKind === 'shirt' ? SHIRT_CUT_OPTIONS : PANTS_CUT_OPTIONS;
  const adjustments = activeState.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS;
  const hoveredRegionObj = hoverInfo ? findRegionAt(hoverInfo.x, hoverInfo.y) : undefined;

  const toolItems: Array<{
    id: PaintTool;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'select', label: 'Move', shortcut: 'V', icon: MousePointer2 },
    { id: 'brush', label: 'Brush', shortcut: 'B', icon: Brush },
    { id: 'smart-eraser', label: 'Smart Erase', shortcut: 'M', icon: Sparkles },
    { id: 'eraser', label: 'Cut Erase', shortcut: 'E', icon: Eraser },
    { id: 'fill', label: 'Fill', shortcut: 'G', icon: PaintBucket },
    { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
    { id: 'rect', label: 'Rect', shortcut: 'U', icon: Square },
    { id: 'ellipse', label: 'Circle', shortcut: 'O', icon: Circle },
    { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
    { id: 'eyedropper', label: 'Pick', shortcut: 'I', icon: Pipette },
  ];

  const mainStudioUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.delete('kind');
    url.searchParams.delete('region');
    return url.toString();
  }, []);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Section Tab Context Banner (when opened via double-clicking a UV section) */}
      {focusedRegion && (
        <div className="px-4 py-2 bg-blue-950/35 border-b border-blue-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <a
              href={mainStudioUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Full Studio</span>
            </a>
            <div>
              <span className="font-semibold text-slate-100">
                {activeKind === 'shirt' ? 'Classic Shirt' : 'Classic Pants'} · {focusedRegion.label}
              </span>
              <span className="ml-2 font-mono tabular-nums text-[11px] text-blue-300">
                {focusedRegion.w}×{focusedRegion.h} px (x:{focusedRegion.x}, y:{focusedRegion.y})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextFull = !viewFullSheetInSection;
                setViewFullSheetInSection(nextFull);
                setCanvasZoom(nextFull ? 1 : 3);
              }}
              className="px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-md text-slate-200"
            >
              {viewFullSheetInSection ? `Focus ${focusedRegion.label}` : 'Show Full Sheet'}
            </button>

            <select
              value={focusedRegion.id}
              onChange={(e) => openSectionInNewTab(activeKind, e.target.value)}
              aria-label="Open another section in new synced tab"
              className="px-2.5 py-1 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-200"
            >
              <option value={focusedRegion.id}>+ Open Another Section Tab...</option>
              {ROBLOX_UV_REGIONS.filter((r) => r.id !== focusedRegion.id).map((r) => (
                <option key={r.id} value={r.id}>
                  Open {r.label} ({r.w}×{r.h})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Notification bar on export or error */}
      {(exportNotice || templatesError) && (
        <div
          className={`px-6 py-2 text-xs font-medium flex items-center justify-between border-b ${
            templatesError
              ? 'bg-red-950/60 border-red-900/60 text-red-200'
              : 'bg-emerald-950/60 border-emerald-900/60 text-emerald-200'
          }`}
        >
          <span>{templatesError || exportNotice}</span>
          {templatesError && (
            <button
              type="button"
              onClick={onRefreshTemplates}
              className="underline hover:text-white ml-4"
            >
              Retry Template Load
            </button>
          )}
        </div>
      )}

      {/* Main 3-Column Studio Workspace (horizontally resizable side panels) */}
      <div
        className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden"
        style={
          {
            '--left-panel-w': `${leftPanelWidth}px`,
            '--right-panel-w': `${rightPanelWidth}px`,
          } as React.CSSProperties
        }
      >
        {/* LEFT PANEL: Outfits, Layers, Typography & Image Adjustments */}
        <aside className="w-full lg:w-[var(--left-panel-w)] lg:shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/90 bg-[#0D131F] overflow-y-auto p-4 space-y-5">
          {/* Save & Load Outfits (distinct from PNG Export) */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setOutfitsModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700/90 rounded-lg text-slate-100 transition-colors"
              title="Save current Shirt + Pants outfit for later"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="truncate">Save Outfit</span>
              {isDirty && !focusedRegion && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                  title="Unsaved changes"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setOutfitsModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-200 transition-colors"
              title="Load a previously saved outfit"
            >
              <FolderOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Load ({savedOutfits.length})</span>
            </button>
          </div>

          {/* Garment Switcher + Name */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Active Garment Layer</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">585×559 px</span>
            </div>

            {!focusedRegion && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                {(['shirt', 'pants'] as ClothingKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setActiveKind(kind);
                      if (kind === 'shirt') setWearShirt(true);
                      else setWearPants(true);
                      setSelectedDecalId(null);
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      activeKind === kind
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {kind === 'shirt' ? 'Classic Shirt' : 'Classic Pants'}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={activeState.name}
              onChange={(e) => setActiveState((prev) => ({ ...prev, name: e.target.value }))}
              aria-label="Clothing item name"
              className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              placeholder="Garment name..."
            />
          </div>

          <hr className="border-slate-800/80" />

          {/* Layer Stack: Base Drawing, AI Garment Photos, Text & Decals */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Layers &amp; Graphics
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addQuickDecal('text')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors"
                >
                  <Type className="w-3 h-3" />
                  <span>+ Add Text</span>
                </button>
                <label className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>PNG</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadDecalImage}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => addQuickDecal('badge')}
                className="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                + Badge
              </button>
              <button
                type="button"
                onClick={() => addQuickDecal('pocket')}
                className="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                + Pocket
              </button>
              <button
                type="button"
                onClick={() => addQuickDecal('zipper')}
                className="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                + Zipper
              </button>
              <button
                type="button"
                onClick={() => addQuickDecal('drawstrings')}
                className="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                + Strings
              </button>
              <button
                type="button"
                onClick={() => addQuickDecal('stripe')}
                className="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                + Stripe
              </button>
            </div>

            <div className="space-y-1.5 pt-1 max-h-52 overflow-y-auto">
              {layersTopToBottom.map((dec, visualIdx) => {
                const isSel = dec.id === selectedDecalId;
                const isCore = dec.type === 'base-paint' || Boolean(dec.lockedDelete);
                const isAi = dec.type === 'ai-garment';
                const canMoveUp = visualIdx > 0;
                const canMoveDown = visualIdx < layersTopToBottom.length - 1;

                return (
                  <div
                    key={dec.id}
                    draggable
                    onDragStart={() => setDraggedLayerId(dec.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedLayerId && draggedLayerId !== dec.id) {
                        reorderDecalLayer(draggedLayerId, dec.id);
                      }
                      setDraggedLayerId(null);
                    }}
                    onDragEnd={() => setDraggedLayerId(null)}
                    onClick={() => {
                      setSelectedDecalId(dec.id);
                      setActiveTool('select');
                    }}
                    className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-blue-600/15 border-blue-500/80 text-slate-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    } ${!dec.visible ? 'opacity-60' : ''}`}
                    title="Click to select · Drag or use arrows to reorder layer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isCore ? (
                        <Brush className="w-3 h-3 text-sky-400 shrink-0" />
                      ) : isAi ? (
                        <Wand2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <Layers className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate">
                        {dec.type === 'text'
                          ? `T · ${dec.text || 'Text'}`
                          : dec.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={!canMoveUp}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveDecalLayer(dec.id, 'up');
                        }}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Move layer up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={!canMoveDown}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveDecalLayer(dec.id, 'down');
                        }}
                        className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                        title="Move layer down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveState((prev) => ({
                            ...prev,
                            decals: prev.decals.map((d) =>
                              d.id === dec.id ? { ...d, visible: !d.visible } : d,
                            ),
                          }));
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                        title="Toggle visibility"
                      >
                        {dec.visible ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3" />
                        )}
                      </button>
                      {isCore ? (
                        <span
                          className="p-1 text-slate-500"
                          title="Base Drawing layer cannot be deleted"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            pushHistory();
                            setActiveState((prev) => ({
                              ...prev,
                              decals: ensureBaseDrawingLayer(
                                prev.decals.filter((d) => d.id !== dec.id),
                              ),
                            }));
                            if (selectedDecalId === dec.id) setSelectedDecalId(null);
                          }}
                          className="p-1 text-slate-400 hover:text-red-400"
                          title="Delete layer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedDecal && (
              <DecalTypographyInspector
                decal={selectedDecal}
                onChange={(patch) =>
                  setActiveState((prev) => ({
                    ...prev,
                    decals: prev.decals.map((d) =>
                      d.id === selectedDecal.id ? { ...d, ...patch } : d,
                    ),
                  }))
                }
                onDuplicate={duplicateSelectedDecal}
                onDelete={deleteSelectedDecal}
              />
            )}
          </div>

          <hr className="border-slate-800/80" />

          {/* Image & Color Grading Adjustments */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
                <span>Color &amp; Tone Adjustments</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  setActiveState((prev) => ({
                    ...prev,
                    adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
                  }))
                }
                className="text-[11px] text-slate-400 hover:text-blue-300"
              >
                Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-slate-400">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums">{adjustments.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={adjustments.brightness}
                  onChange={(e) =>
                    setActiveState((prev) => ({
                      ...prev,
                      adjustments: {
                        ...(prev.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS),
                        brightness: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums">{adjustments.contrast}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={adjustments.contrast}
                  onChange={(e) =>
                    setActiveState((prev) => ({
                      ...prev,
                      adjustments: {
                        ...(prev.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS),
                        contrast: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Saturation</span>
                  <span className="font-mono tabular-nums">{adjustments.saturation}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={adjustments.saturation}
                  onChange={(e) =>
                    setActiveState((prev) => ({
                      ...prev,
                      adjustments: {
                        ...(prev.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS),
                        saturation: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Hue Shift</span>
                  <span className="font-mono tabular-nums">{adjustments.hueRotate}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={adjustments.hueRotate}
                  onChange={(e) =>
                    setActiveState((prev) => ({
                      ...prev,
                      adjustments: {
                        ...(prev.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS),
                        hueRotate: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                />
              </label>
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* AI Photo Tailor: 100% Free Built-In Vision AI */}
          <div className="space-y-3 rounded-xl border border-blue-500/30 bg-blue-950/15 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-blue-400" />
                <span>Built-In AI Tailor</span>
              </span>
              <span className="text-[11px] text-slate-400">Free · On-device</span>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-200 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                <span>{aiSourceDataUrl ? 'Add Garment Photo Layer' : 'Upload Garment Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSelectPhotoForAI}
                  className="hidden"
                />
              </label>

              {aiSourceDataUrl && (
                <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950">
                  <img
                    src={aiSourceDataUrl}
                    alt="Uploaded garment reference"
                    className="w-full h-full object-cover"
                  />
                  {activeAiLayer?.photoProjection?.torsoFront && (
                    <div
                      aria-hidden="true"
                      style={{
                        left: `${activeAiLayer.photoProjection.torsoFront.sx * 100}%`,
                        top: `${activeAiLayer.photoProjection.torsoFront.sy * 100}%`,
                        width: `${activeAiLayer.photoProjection.torsoFront.sw * 100}%`,
                        height: `${activeAiLayer.photoProjection.torsoFront.sh * 100}%`,
                      }}
                      className="absolute border border-emerald-400/90 pointer-events-none"
                    />
                  )}
                </div>
              )}
            </div>

            {aiSourceDataUrl && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'shirt', label: 'Shirt' },
                      { id: 'pants', label: 'Pants' },
                    ] as Array<{ id: 'auto' | ClothingKind; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setAiTargetMode(m.id);
                        if (aiSourceDataUrl) {
                          const targetLayerId =
                            selectedDecal?.type === 'ai-garment' &&
                            selectedDecal.photoProjection?.imageDataUrl === aiSourceDataUrl
                              ? selectedDecal.id
                              : undefined;
                          void runLocalAITailor(aiSourceDataUrl, m.id, aiPromptNote, targetLayerId);
                        }
                      }}
                      className={`py-1 text-[11px] font-medium rounded transition-colors ${
                        aiTargetMode === m.id
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={aiPromptNote}
                  onChange={(e) => setAiPromptNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !aiLoading) {
                      e.preventDefault();
                      void handleRunAITailor();
                    }
                  }}
                  placeholder="Optional fit hint (e.g. hoodie, shorts, crop)..."
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
                />

                <button
                  type="button"
                  onClick={handleRunAITailor}
                  disabled={aiLoading}
                  className="w-full py-2 px-3 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white rounded-lg transition-colors"
                >
                  {aiLoading ? 'Segmenting & Fitting Cuts...' : 'Re-Fit Garment Layer with AI'}
                </button>
              </div>
            )}

            {aiError && (
              <p className="text-[11px] text-red-300 leading-relaxed">{aiError}</p>
            )}

            {activeAiLayer && (
              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>Added as layer: {activeAiLayer.label}</span>
                {selectedDecalId !== activeAiLayer.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDecalId(activeAiLayer.id);
                      setActiveTool('select');
                    }}
                    className="text-blue-400 hover:text-blue-300 font-medium"
                  >
                    Edit Layer
                  </button>
                )}
              </div>
            )}
          </div>

          <hr className="border-slate-800/80" />

          {/* Bundled Roblox Template Guide Layer */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>Official Template Guide</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRefreshTemplates}
                  disabled={templatesLoading}
                  title="Reload bundled Roblox R15 templates"
                  className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${templatesLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveState((prev) => ({
                      ...prev,
                      showTemplateOverlay: !prev.showTemplateOverlay,
                    }))
                  }
                  className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 transition-colors"
                  title="Toggle template guide overlay (H)"
                >
                  {activeState.showTemplateOverlay ? (
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 flex items-center justify-between">
              <span className="truncate">
                {templatesPayload
                  ? templatesPayload.templates[activeKind].filename
                  : activeKind === 'shirt'
                    ? 'Template-Shirts-R15.png'
                    : 'Template-Pants-R15.png'}
              </span>
              <span className="font-mono tabular-nums text-slate-500 shrink-0 ml-2">
                {Math.round(activeState.templateOverlayOpacity * 100)}%
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={activeState.templateOverlayOpacity}
              onChange={(e) =>
                setActiveState((prev) => ({
                  ...prev,
                  templateOverlayOpacity: Number(e.target.value),
                }))
              }
              aria-label="Template guide overlay opacity"
              className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
            />

            <label className="flex items-center justify-between text-[11px] text-slate-300 pt-1 cursor-pointer">
              <span>Mask exported PNG with template</span>
              <input
                type="checkbox"
                checked={maskExportWithTemplate}
                onChange={(e) => setMaskExportWithTemplate(e.target.checked)}
                className="accent-blue-500"
              />
            </label>
          </div>

          <hr className="border-slate-800/80" />

          {/* One-Click Outfit Starters */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-200 block">
              Quick Starter Styles
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {OUTFIT_PRESETS.filter((p) => p.kind === activeKind).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    pushHistory();
                    setActiveState(preset.build());
                    if (activeKind === 'shirt') setWearShirt(true);
                    else setWearPants(true);
                    setSelectedDecalId(null);
                  }}
                  className="px-2.5 py-2 text-left text-xs font-medium text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors truncate"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* Garment Cutout Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Garment Cut Shape
              </span>
              <span className="text-[11px] text-slate-400">Auto-punches alpha cuts</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {cutOptions.map((opt) => {
                const active = activeState.cutPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setActiveState((prev) => ({
                        ...prev,
                        cutPreset: opt.id as CutPreset,
                      }))
                    }
                    className={`p-2 text-left rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-600/15 border-blue-500 text-slate-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.summary}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* Base Fabric Layer */}
          <div className="space-y-3">
            <span className="text-xs font-semibold text-slate-200 block">
              Layer 1 · Fabric &amp; Region Fill
            </span>

            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'torso', label: 'Torso' },
                  { id: 'rightLimb', label: activeKind === 'shirt' ? 'R Arm' : 'R Leg' },
                  { id: 'leftLimb', label: activeKind === 'shirt' ? 'L Arm' : 'L Leg' },
                ] as Array<{ id: BodyGroupId | 'all'; label: string }>
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroup(g.id)}
                  className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedGroup === g.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-slate-400">
                <span>Primary Color</span>
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5">
                  <input
                    type="color"
                    value={currentRegionStyle.primaryColor}
                    onChange={(e) => updateRegionStyle({ primaryColor: e.target.value })}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-200 uppercase">
                    {currentRegionStyle.primaryColor}
                  </span>
                </div>
              </label>

              <label className="space-y-1 text-[11px] text-slate-400">
                <span>Secondary Color</span>
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5">
                  <input
                    type="color"
                    value={currentRegionStyle.secondaryColor}
                    onChange={(e) => updateRegionStyle({ secondaryColor: e.target.value })}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                  <span className="font-mono text-xs text-slate-200 uppercase">
                    {currentRegionStyle.secondaryColor}
                  </span>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'transparent', label: 'Bare (None)' },
                  { id: 'solid', label: 'Solid' },
                  { id: 'gradient', label: 'Fade' },
                  { id: 'stripes-h', label: 'H-Stripe' },
                  { id: 'stripes-v', label: 'V-Stripe' },
                  { id: 'plaid', label: 'Plaid' },
                  { id: 'denim', label: 'Denim' },
                  { id: 'camo', label: 'Camo' },
                  { id: 'carbon', label: 'Carbon' },
                ] as Array<{ id: FabricPattern; label: string }>
              ).map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => updateRegionStyle({ pattern: pat.id })}
                  className={`py-1.5 px-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                    currentRegionStyle.pattern === pat.id
                      ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeState.showCollar}
                    onChange={(e) =>
                      setActiveState((prev) => ({ ...prev, showCollar: e.target.checked }))
                    }
                    className="accent-blue-500"
                  />
                  <span>{activeKind === 'shirt' ? 'Collar' : 'Waist'}</span>
                </label>
                <input
                  type="color"
                  value={activeState.collarColor}
                  onChange={(e) =>
                    setActiveState((prev) => ({ ...prev, collarColor: e.target.value }))
                  }
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
              </div>

              <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeState.showCuffs}
                    onChange={(e) =>
                      setActiveState((prev) => ({ ...prev, showCuffs: e.target.checked }))
                    }
                    className="accent-blue-500"
                  />
                  <span>Cuffs</span>
                </label>
                <input
                  type="color"
                  value={activeState.cuffColor}
                  onChange={(e) =>
                    setActiveState((prev) => ({ ...prev, cuffColor: e.target.value }))
                  }
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* Layer 2: Procedural Shading & Seams */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Layer 2 · Shading &amp; Folds
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {Math.round(activeState.shadingOpacity * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'none', label: 'Off' },
                  { id: 'tshirt', label: 'Tee Folds' },
                  { id: 'hoodie', label: 'Hoodie' },
                  { id: 'denim', label: 'Denim Stitch' },
                  { id: 'athletic', label: 'Athletic' },
                ] as Array<{ id: ShadingStyle; label: string }>
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveState((prev) => ({ ...prev, shadingStyle: s.id }))}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                    activeState.shadingStyle === s.id
                      ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={activeState.shadingOpacity}
              onChange={(e) =>
                setActiveState((prev) => ({ ...prev, shadingOpacity: Number(e.target.value) }))
              }
              aria-label="Shading intensity"
              className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>
        </aside>

        {/* Horizontal-only resize handle between Left Panel & Center Editor */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize left sidebar horizontally"
          onPointerDown={(e) => startSidePanelResize('left', e)}
          title="Drag left or right to resize sidebar"
          className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-slate-900/70 hover:bg-blue-500/40 active:bg-blue-500/60 border-r border-slate-800/80 transition-colors"
        >
          <div className="w-0.5 h-10 rounded-full bg-slate-700 pointer-events-none" />
        </div>

        {/* CENTER PANEL: Advanced UV Image Editor */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#090D14]">
          {/* Row 1: Primary Paint / Smart Erase / Shape / Text Tools */}
          <div className="px-4 py-2 border-b border-slate-800/90 bg-[#0D131F] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {toolItems.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    title={`${tool.label} (${tool.shortcut})`}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                className="p-1.5 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                className="p-1.5 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg"
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(true)}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg"
                title="Keyboard Shortcuts (?)"
              >
                <Keyboard className="w-3.5 h-3.5 text-blue-400" />
                <span>Keys</span>
              </button>
            </div>
          </div>

          {/* Row 2: Contextual Tool Options & Canvas Actions */}
          <div className="px-4 py-2 border-b border-slate-800/70 bg-[#0B101B] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {/* Active Color Swatch for Brush / Fill / Shapes / Text */}
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => setBrushColor(e.target.value)}
                  title="Active color"
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[11px] text-slate-400 uppercase">{brushColor}</span>
              </div>

              {/* Brush / Line / Shape / Eraser Size */}
              {(activeTool === 'brush' ||
                activeTool === 'eraser' ||
                activeTool === 'smart-eraser' ||
                activeTool === 'line' ||
                activeTool === 'rect' ||
                activeTool === 'ellipse') && (
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800">
                  <span className="text-[11px] text-slate-400">Size</span>
                  <input
                    type="range"
                    min={1}
                    max={32}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-16 accent-blue-500 h-1.5 bg-slate-800 rounded"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-300 w-7">
                    {brushSize}px
                  </span>
                </div>
              )}

              {/* Opacity for Brush & Shapes */}
              {(activeTool === 'brush' ||
                activeTool === 'line' ||
                activeTool === 'rect' ||
                activeTool === 'ellipse') && (
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800">
                  <span className="text-[11px] text-slate-400">Opacity</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={brushOpacity}
                    onChange={(e) => setBrushOpacity(Number(e.target.value))}
                    className="w-14 accent-blue-500 h-1.5 bg-slate-800 rounded"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-300">
                    {Math.round(brushOpacity * 100)}%
                  </span>
                </div>
              )}

              {/* Shape Fill vs Outline */}
              {(activeTool === 'rect' || activeTool === 'ellipse') && (
                <button
                  type="button"
                  onClick={() => setShapeFilled((v) => !v)}
                  className={`px-2 py-1 text-[11px] rounded border ${
                    shapeFilled
                      ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {shapeFilled ? 'Filled Shape' : 'Outline Shape'}
                </button>
              )}

              {/* Smart Eraser Controls */}
              {activeTool === 'smart-eraser' && (
                <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                  <div className="flex items-center bg-slate-900 p-0.5 rounded border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSmartEraserMode('brush')}
                      className={`px-2 py-0.5 text-[11px] rounded ${
                        smartEraserMode === 'brush'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Smart Brush
                    </button>
                    <button
                      type="button"
                      onClick={() => setSmartEraserMode('wand')}
                      className={`px-2 py-0.5 text-[11px] rounded ${
                        smartEraserMode === 'wand'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Magic Wand
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">Tol</span>
                  <input
                    type="range"
                    min={6}
                    max={90}
                    value={smartEraserTolerance}
                    onChange={(e) => setSmartEraserTolerance(Number(e.target.value))}
                    className="w-16 accent-blue-500 h-1.5 bg-slate-800 rounded"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-300 w-5">
                    {smartEraserTolerance}
                  </span>
                </div>
              )}
            </div>

            {/* View & Transform Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMirrorSymmetry((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  mirrorSymmetry
                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title="Mirror brush strokes (X)"
              >
                <FlipHorizontal2 className="w-3 h-3" />
                <span>Mirror</span>
              </button>

              <button
                type="button"
                onClick={() => handleFlipPaint('h')}
                className="p-1 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded"
                title="Flip paint layer horizontally"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleFlipPaint('v')}
                className="p-1 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded"
                title="Flip paint layer vertically"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowPixelGrid((v) => !v)}
                className={`p-1 rounded border ${
                  showPixelGrid
                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle pixel grid"
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowRegionOutlines((v) => !v)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  showRegionOutlines
                    ? 'bg-slate-800 border-slate-700 text-slate-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Guides
              </button>

              <button
                type="button"
                onClick={handleClearPaint}
                className="px-2 py-1 text-[11px] text-slate-400 hover:text-red-300 bg-slate-900 border border-slate-800 rounded"
                title="Clear paint & smart-eraser cuts"
              >
                Clear
              </button>

              <select
                value={canvasZoom}
                onChange={(e) => setCanvasZoom(Number(e.target.value))}
                aria-label="Canvas zoom"
                className="px-2 py-1 text-[11px] bg-slate-900 border border-slate-800 rounded text-slate-200 font-mono"
              >
                <option value={0.85}>85%</option>
                <option value={1}>100%</option>
                <option value={1.25}>125%</option>
                <option value={1.5}>150%</option>
                <option value={2}>200%</option>
                <option value={3}>300%</option>
                <option value={4}>400%</option>
              </select>
            </div>
          </div>

          {/* Centered UV Template / Focused Section Canvas */}
          <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-6">
            <div className="relative shadow-2xl border border-slate-700/80 rounded-lg overflow-hidden uv-checkerboard">
              <canvas
                ref={displayCanvasRef}
                width={displayWidth}
                height={displayHeight}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={(e) => handleCanvasPointerUp(e)}
                onPointerLeave={() => {
                  handleCanvasPointerUp();
                  setHoverInfo(null);
                }}
                onDoubleClick={handleCanvasDoubleClick}
                style={{
                  width: `${Math.round(displayWidth * canvasZoom)}px`,
                  height: `${Math.round(displayHeight * canvasZoom)}px`,
                  imageRendering: canvasZoom >= 2 ? 'pixelated' : 'auto',
                }}
                className={`block touch-none ${
                  activeTool === 'select'
                    ? 'cursor-grab active:cursor-grabbing'
                    : activeTool === 'eyedropper' || activeTool === 'text'
                      ? 'cursor-crosshair'
                      : 'cursor-cell'
                }`}
              />

              {showPixelGrid && canvasZoom >= 2 && (
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                    backgroundSize: `${canvasZoom}px ${canvasZoom}px`,
                  }}
                  className="absolute inset-0 pointer-events-none"
                />
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 w-full max-w-[640px] text-xs text-slate-400">
              <div className="font-mono tabular-nums truncate">
                {hoverInfo
                  ? `X:${hoverInfo.x} Y:${hoverInfo.y} · ${hoverInfo.region || 'Cut Margin'}`
                  : focusedRegion && !viewFullSheetInSection
                    ? `Editing ${focusedRegion.label} · Synced live with all tabs`
                    : 'Double-click any UV section to open a synced editor tab'}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {hoveredRegionObj && !focusedRegion && (
                  <button
                    type="button"
                    onClick={() => openSectionInNewTab(activeKind, hoveredRegionObj.id)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Pop Out {hoveredRegionObj.label}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download 585×559 PNG</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal-only resize handle between Center Editor & Right 3D Panel */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize right preview panel horizontally"
          onPointerDown={(e) => startSidePanelResize('right', e)}
          title="Drag left or right to resize 3D preview panel"
          className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-slate-900/70 hover:bg-blue-500/40 active:bg-blue-500/60 border-l border-slate-800/80 transition-colors"
        >
          <div className="w-0.5 h-10 rounded-full bg-slate-700 pointer-events-none" />
        </div>

        {/* RIGHT PANEL: Real-Time 3D Roblox R6 / R15 Avatar Preview */}
        <aside className="w-full lg:w-[var(--right-panel-w)] lg:shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800/90 bg-[#0B0F17] p-4 flex flex-col gap-3 min-h-[420px] overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100">Live 3D Avatar Fit</h2>
              <p className="text-xs text-slate-400 truncate">
                {(() => {
                  const diag = avatarTextures?.diagnostics;
                  if (!diag) return 'Roblox-accurate garment compositor';
                  if (diag.shirtRendered && diag.pantsRendered) return 'Wearing Shirt + Pants · Synced live';
                  if (diag.shirtRendered && !diag.pantsRendered) return 'Shirt only · Bare legs (no auto pants)';
                  if (!diag.shirtRendered && diag.pantsRendered) return 'Pants only · Bare upper torso & arms';
                  return 'Bare skin + modesty trunks (no torso clothing)';
                })()}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Equipped avatar layers">
              <button
                type="button"
                onClick={() => setWearShirt((v) => !v)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  wearShirt
                    ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle Shirt layer on 3D avatar"
              >
                Shirt
              </button>
              <button
                type="button"
                onClick={() => setWearPants((v) => !v)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  wearPants
                    ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle Pants layer on 3D avatar"
              >
                Pants
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[380px]">
            <Roblox3DAssetViewport
              mode="avatar"
              torsoArmCanvas={avatarTextures?.torsoArmCanvas}
              legCanvas={avatarTextures?.legCanvas}
              textureVersion={avatarTextures?.version}
              skinColor={avatarSkinColor}
              onSkinColorChange={setAvatarSkinColor}
            />
          </div>
        </aside>
      </div>

      <EditorShortcutsModal
        open={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      <SavedOutfitsModal
        open={outfitsModalOpen}
        outfits={savedOutfits}
        currentName={`${shirtState.name || 'Outfit'}`}
        loadedOutfitId={loadedOutfitId}
        onClose={() => setOutfitsModalOpen(false)}
        onSaveNew={(name) => void handleSaveOutfitNew(name)}
        onOverwrite={(id, name) => void handleOverwriteOutfit(id, name)}
        onLoad={(outfit) => void handleLoadOutfit(outfit)}
        onDelete={(id) => void handleDeleteOutfit(id)}
      />
    </div>
  );
};
