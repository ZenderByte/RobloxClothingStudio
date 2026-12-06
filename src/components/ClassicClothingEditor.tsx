import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  MousePointer2,
  Pipette,
  RefreshCw,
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
  buildAvatarCompositeTextures,
  createDefaultClothingState,
  OUTFIT_PRESETS,
  PANTS_CUT_OPTIONS,
  renderPreLayeredClothing,
  SHIRT_CUT_OPTIONS,
  type ClothingProjectState,
  type CutPreset,
  type DecalItem,
  type FabricPattern,
  type ShadingStyle,
} from '../utils/robloxClothingEngine';
import { analyzeAndTailorGarmentLocally } from '../utils/localGarmentVisionAI';
import { Roblox3DAssetViewport } from './Roblox3DAssetViewport';

type PaintTool = 'select' | 'brush' | 'eraser' | 'eyedropper';

interface ClassicClothingEditorProps {
  templatesPayload: ExtractedTemplatesPayload | null;
  templatesLoading: boolean;
  templatesError: string | null;
  onRefreshTemplates: () => void;
  exportTrigger: number;
}

function findRegionAt(x: number, y: number): UVRegion | undefined {
  return ROBLOX_UV_REGIONS.find(
    (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
  );
}

export const ClassicClothingEditor: React.FC<ClassicClothingEditorProps> = ({
  templatesPayload,
  templatesLoading,
  templatesError,
  onRefreshTemplates,
  exportTrigger,
}) => {
  const [activeKind, setActiveKind] = useState<ClothingKind>('shirt');
  const [shirtState, setShirtState] = useState<ClothingProjectState>(() =>
    createDefaultClothingState('shirt'),
  );
  const [pantsState, setPantsState] = useState<ClothingProjectState>(() =>
    createDefaultClothingState('pants'),
  );

  const [activeTool, setActiveTool] = useState<PaintTool>('select');
  const [brushColor, setBrushColor] = useState('#38BDF8');
  const [brushSize, setBrushSize] = useState(8);
  const [mirrorSymmetry, setMirrorSymmetry] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<BodyGroupId | 'all'>('all');
  const [selectedDecalId, setSelectedDecalId] = useState<string | null>(null);
  const [showRegionOutlines, setShowRegionOutlines] = useState(true);
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; region?: string } | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [avatarSkinColor, setAvatarSkinColor] = useState('#E0AC69');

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

  // Separate freehand paint canvases for Shirt & Pants
  const shirtPaintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pantsPaintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintUndoStackRef = useRef<{ shirt: ImageData[]; pants: ImageData[] }>({
    shirt: [],
    pants: [],
  });

  // Offscreen clean render canvases (no guide overlay) for 3D avatar & PNG export
  const shirtCleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pantsCleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Composite 3D textures
  const [avatarTextures, setAvatarTextures] = useState<{
    torsoArmCanvas: HTMLCanvasElement;
    legCanvas: HTMLCanvasElement;
    version: number;
  } | null>(null);
  const [paintVersion, setPaintVersion] = useState(0);

  // Loaded official template HTMLImageElements + custom decal images
  const templateImagesRef = useRef<{
    shirt: HTMLImageElement | null;
    pants: HTMLImageElement | null;
  }>({ shirt: null, pants: null });
  const decalImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [templateImagesReady, setTemplateImagesReady] = useState(0);

  // Initialize offscreen canvases once
  useEffect(() => {
    const initCanvas = () => {
      const c = document.createElement('canvas');
      c.width = TEMPLATE_WIDTH;
      c.height = TEMPLATE_HEIGHT;
      return c;
    };
    if (!shirtPaintCanvasRef.current) shirtPaintCanvasRef.current = initCanvas();
    if (!pantsPaintCanvasRef.current) pantsPaintCanvasRef.current = initCanvas();
    if (!shirtCleanCanvasRef.current) shirtCleanCanvasRef.current = initCanvas();
    if (!pantsCleanCanvasRef.current) pantsCleanCanvasRef.current = initCanvas();
  }, []);

  // Load extracted official Roblox template PNGs from dataUrl
  useEffect(() => {
    if (!templatesPayload) return;

    const loadImg = (src: string, target: 'shirt' | 'pants') => {
      const img = new Image();
      img.onload = () => {
        templateImagesRef.current[target] = img;
        setTemplateImagesReady((v) => v + 1);
      };
      img.src = src;
    };

    loadImg(templatesPayload.templates.shirt.dataUrl, 'shirt');
    loadImg(templatesPayload.templates.pants.dataUrl, 'pants');
  }, [templatesPayload]);

  // Re-render 2D canvas + 3D composite textures whenever state or paint changes
  useEffect(() => {
    const shirtClean = shirtCleanCanvasRef.current;
    const pantsClean = pantsCleanCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!shirtClean || !pantsClean || !display) return;

    renderPreLayeredClothing(
      shirtClean,
      shirtState,
      shirtPaintCanvasRef.current,
      templateImagesRef.current.shirt,
      decalImagesRef.current,
      false,
    );
    renderPreLayeredClothing(
      pantsClean,
      pantsState,
      pantsPaintCanvasRef.current,
      templateImagesRef.current.pants,
      decalImagesRef.current,
      false,
    );

    const activePaint =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const activeTemplateImg =
      activeKind === 'shirt' ? templateImagesRef.current.shirt : templateImagesRef.current.pants;

    renderPreLayeredClothing(
      display,
      activeState,
      activePaint,
      activeTemplateImg,
      decalImagesRef.current,
      true,
    );

    // Optional crisp UV cut boundary guides
    if (showRegionOutlines) {
      const ctx = display.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        for (const r of ROBLOX_UV_REGIONS) {
          ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        }
        ctx.setLineDash([]);
        // Highlight selected decal bounding box
        if (selectedDecalId) {
          const dec = activeState.decals.find((d) => d.id === selectedDecalId);
          if (dec && dec.visible) {
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(dec.x - 2, dec.y - 2, dec.width + 4, dec.height + 4);
          }
        }
        ctx.restore();
      }
    }

    // Build 3D avatar composite synced with active skin tone
    const composite = buildAvatarCompositeTextures(avatarSkinColor, shirtClean, pantsClean);
    setAvatarTextures((prev) => ({
      torsoArmCanvas: composite.torsoLimbArmCanvas,
      legCanvas: composite.legCanvas,
      version: (prev?.version ?? 0) + 1,
    }));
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
    photoLoadedTick,
  ]);

  // Export clean 585x559 PNG
  const handleExportPng = useCallback(() => {
    const cleanCanvas =
      activeKind === 'shirt' ? shirtCleanCanvasRef.current : pantsCleanCanvasRef.current;
    if (!cleanCanvas) return;

    const dataUrl = cleanCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    const slug = activeState.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = dataUrl;
    a.download = `${slug || activeKind}-585x559.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setExportNotice(
      `Exported ${activeKind === 'shirt' ? 'Shirt' : 'Pants'} (${TEMPLATE_WIDTH}×${TEMPLATE_HEIGHT} PNG) ready for Roblox Creator Dashboard.`,
    );
    setTimeout(() => setExportNotice(null), 4000);
  }, [activeKind, activeState.name]);

  // Trigger export from TopBar CTA
  const lastExportTriggerRef = useRef(exportTrigger);
  useEffect(() => {
    if (exportTrigger > 0 && exportTrigger !== lastExportTriggerRef.current) {
      lastExportTriggerRef.current = exportTrigger;
      handleExportPng();
    }
  }, [exportTrigger, handleExportPng]);

  // Pointer interaction on 2D 585x559 Canvas (Painting, Erasing, Eyedropper, Dragging Decals)
  const isDrawingRef = useRef(false);
  const draggingDecalRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * TEMPLATE_WIDTH);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * TEMPLATE_HEIGHT);
    return {
      x: Math.max(0, Math.min(TEMPLATE_WIDTH - 1, x)),
      y: Math.max(0, Math.min(TEMPLATE_HEIGHT - 1, y)),
    };
  };

  const pushPaintUndo = () => {
    const paintCanvas =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const ctx = paintCanvas?.getContext('2d');
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    const stack = paintUndoStackRef.current[activeKind];
    stack.push(snap);
    if (stack.length > 20) stack.shift();
  };

  const handleUndoPaint = () => {
    const stack = paintUndoStackRef.current[activeKind];
    const snap = stack.pop();
    const paintCanvas =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const ctx = paintCanvas?.getContext('2d');
    if (snap && ctx) {
      ctx.putImageData(snap, 0, 0);
      setPaintVersion((v) => v + 1);
    }
  };

  const handleClearPaint = () => {
    pushPaintUndo();
    const paintCanvas =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const ctx = paintCanvas?.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
      setPaintVersion((v) => v + 1);
    }
  };

  const strokeAt = (x1: number, y1: number, x2: number, y2: number) => {
    const paintCanvas =
      activeKind === 'shirt' ? shirtPaintCanvasRef.current : pantsPaintCanvasRef.current;
    const ctx = paintCanvas?.getContext('2d');
    if (!ctx) return;

    const drawSegment = (ax: number, ay: number, bx: number, by: number) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brushSize;
      if (activeTool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = brushColor;
      }
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
    };

    drawSegment(x1, y1, x2, y2);

    // Symmetry mirror across Torso Front center (x=295) or Left<->Right Limb
    if (mirrorSymmetry) {
      const reg = findRegionAt(x1, y1);
      if (reg?.id === 'torso-front' || reg?.id === 'torso-back') {
        const center = reg.x + reg.w / 2;
        drawSegment(center * 2 - x1, y1, center * 2 - x2, y2);
      } else if (reg?.group === 'rightLimb' && reg.face === 'FRONT') {
        const dx1 = x1 - 217;
        const dx2 = x2 - 217;
        drawSegment(308 + (64 - dx1), y1, 308 + (64 - dx2), y2);
      } else if (reg?.group === 'leftLimb' && reg.face === 'FRONT') {
        const dx1 = x1 - 308;
        const dx2 = x2 - 308;
        drawSegment(217 + (64 - dx1), y1, 217 + (64 - dx2), y2);
      }
    }

    setPaintVersion((v) => v + 1);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'eyedropper') {
      const display = displayCanvasRef.current;
      const ctx = display?.getContext('2d');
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

    if (activeTool === 'select') {
      const hitDecal = [...activeState.decals]
        .reverse()
        .find(
          (d) =>
            d.visible &&
            x >= d.x &&
            x <= d.x + d.width &&
            y >= d.y &&
            y <= d.y + d.height,
        );
      if (hitDecal) {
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

    pushPaintUndo();
    isDrawingRef.current = true;
    lastPointRef.current = { x, y };
    strokeAt(x, y, x, y);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    const region = findRegionAt(x, y);
    setHoverInfo({ x, y, region: region?.label });

    if (draggingDecalRef.current) {
      const drag = draggingDecalRef.current;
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

    if (isDrawingRef.current && lastPointRef.current) {
      strokeAt(lastPointRef.current.x, lastPointRef.current.y, x, y);
      lastPointRef.current = { x, y };
    }
  };

  const handleCanvasPointerUp = () => {
    isDrawingRef.current = false;
    draggingDecalRef.current = null;
    lastPointRef.current = null;
  };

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
    const id = `decal-${Date.now()}`;
    const base: DecalItem =
      type === 'text'
        ? {
            id,
            type: 'text',
            label: 'Custom Text',
            x: 245,
            y: 120,
            width: 100,
            height: 28,
            color: '#FFFFFF',
            text: 'STUDIO',
            visible: true,
          }
        : type === 'pocket'
          ? {
              id,
              type: 'pocket',
              label: 'Pocket',
              x: 312,
              y: 112,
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
                x: 287,
                y: 80,
                width: 16,
                height: 118,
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
                    label: 'Chest Stripe',
                    x: 231,
                    y: 132,
                    width: 128,
                    height: 14,
                    color: '#3B82F6',
                    visible: true,
                  }
                : {
                    id,
                    type: 'badge',
                    label: 'Crest Badge',
                    x: 316,
                    y: 100,
                    width: 26,
                    height: 26,
                    color: '#F59E0B',
                    secondaryColor: '#FEF3C7',
                    visible: true,
                  };

    setActiveState((prev) => ({ ...prev, decals: [...prev.decals, base] }));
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
        decalImagesRef.current.set(dataUrl, img);
        const id = `decal-img-${Date.now()}`;
        const aspect = img.width / Math.max(1, img.height);
        const width = 64;
        const height = Math.max(16, Math.min(110, Math.round(64 / aspect)));
        const newDecal: DecalItem = {
          id,
          type: 'image',
          label: file.name.slice(0, 22),
          x: 263,
          y: 104,
          width,
          height,
          color: '#FFFFFF',
          imageDataUrl: dataUrl,
          visible: true,
        };
        setActiveState((prev) => ({ ...prev, decals: [...prev.decals, newDecal] }));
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
    ) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const data: AITailorResponse = await analyzeAndTailorGarmentLocally(
          sourceUrl,
          mode,
          note,
        );

        const targetKind = data.detectedKind;
        const nextStateUpdater = (prev: ClothingProjectState): ClothingProjectState => ({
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
          decals: [],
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
        });

        if (targetKind === 'shirt') {
          setShirtState(nextStateUpdater);
        } else {
          setPantsState(nextStateUpdater);
        }
        setActiveKind(targetKind);
        setSelectedDecalId(null);
        setPhotoLoadedTick((t) => t + 1);
      } catch (err) {
        setAiError(
          err instanceof Error ? err.message : 'Unable to analyze uploaded garment image.',
        );
      } finally {
        setAiLoading(false);
      }
    },
    [],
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

  const handleRunAITailor = async () => {
    if (!aiSourceDataUrl) return;
    await runLocalAITailor(aiSourceDataUrl, aiTargetMode, aiPromptNote);
  };

  const selectedDecal = activeState.decals.find((d) => d.id === selectedDecalId) || null;
  const cutOptions = activeKind === 'shirt' ? SHIRT_CUT_OPTIONS : PANTS_CUT_OPTIONS;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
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
              Retry ZIP Extraction
            </button>
          )}
        </div>
      )}

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[340px_1fr_390px] min-h-0 overflow-hidden">
        {/* LEFT PANEL: Pre-Layered Controls & Cuts */}
        <aside className="border-r border-slate-800/90 bg-[#0D131F] overflow-y-auto p-4 space-y-5">
          {/* Garment Switcher + Name */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Active Garment Layer</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">585×559 px</span>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              {(['shirt', 'pants'] as ClothingKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setActiveKind(kind);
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
                <span>{aiSourceDataUrl ? 'Change Photo' : 'Upload Garment Photo'}</span>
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
                  {activeState.photoProjection?.torsoFront && (
                    <div
                      aria-hidden="true"
                      style={{
                        left: `${activeState.photoProjection.torsoFront.sx * 100}%`,
                        top: `${activeState.photoProjection.torsoFront.sy * 100}%`,
                        width: `${activeState.photoProjection.torsoFront.sw * 100}%`,
                        height: `${activeState.photoProjection.torsoFront.sh * 100}%`,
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
                          void runLocalAITailor(aiSourceDataUrl, m.id, aiPromptNote);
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
                  {aiLoading ? 'Segmenting & Fitting Cuts...' : 'Re-Fit Garment with Built-In AI'}
                </button>
              </div>
            )}

            {aiError && (
              <p className="text-[11px] text-red-300 leading-relaxed">{aiError}</p>
            )}

            {activeState.photoProjection && (
              <div className="pt-2 border-t border-slate-800/80 space-y-2">
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {activeState.photoProjection.tailoringNotes}
                </p>

                <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span>Scale</span>
                      <span className="font-mono tabular-nums">
                        {activeState.photoProjection.scaleAdjust.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.02}
                      value={activeState.photoProjection.scaleAdjust}
                      onChange={(e) =>
                        setActiveState((prev) =>
                          prev.photoProjection
                            ? {
                                ...prev,
                                photoProjection: {
                                  ...prev.photoProjection,
                                  scaleAdjust: Number(e.target.value),
                                },
                              }
                            : prev,
                        )
                      }
                      className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span>Shift X</span>
                      <span className="font-mono tabular-nums">
                        {activeState.photoProjection.offsetX}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-28}
                      max={28}
                      step={1}
                      value={activeState.photoProjection.offsetX}
                      onChange={(e) =>
                        setActiveState((prev) =>
                          prev.photoProjection
                            ? {
                                ...prev,
                                photoProjection: {
                                  ...prev.photoProjection,
                                  offsetX: Number(e.target.value),
                                },
                              }
                            : prev,
                        )
                      }
                      className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span>Shift Y</span>
                      <span className="font-mono tabular-nums">
                        {activeState.photoProjection.offsetY}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-32}
                      max={32}
                      step={1}
                      value={activeState.photoProjection.offsetY}
                      onChange={(e) =>
                        setActiveState((prev) =>
                          prev.photoProjection
                            ? {
                                ...prev,
                                photoProjection: {
                                  ...prev.photoProjection,
                                  offsetY: Number(e.target.value),
                                },
                              }
                            : prev,
                        )
                      }
                      className="w-full accent-blue-500 h-1.5 bg-slate-800 rounded"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeState.photoProjection.removeBackground}
                      onChange={(e) =>
                        setActiveState((prev) =>
                          prev.photoProjection
                            ? {
                                ...prev,
                                photoProjection: {
                                  ...prev.photoProjection,
                                  removeBackground: e.target.checked,
                                },
                              }
                            : prev,
                        )
                      }
                      className="accent-blue-500"
                    />
                    <span>Knock out bg</span>
                  </label>

                  {activeState.photoProjection.removeBackground && (
                    <input
                      type="range"
                      min={10}
                      max={85}
                      step={1}
                      value={activeState.photoProjection.backgroundTolerance}
                      onChange={(e) =>
                        setActiveState((prev) =>
                          prev.photoProjection
                            ? {
                                ...prev,
                                photoProjection: {
                                  ...prev.photoProjection,
                                  backgroundTolerance: Number(e.target.value),
                                },
                              }
                            : prev,
                        )
                      }
                      title="Background knockout tolerance"
                      className="w-20 accent-blue-500 h-1.5 bg-slate-800 rounded"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setActiveState((prev) => ({ ...prev, photoProjection: undefined }))
                    }
                    className="text-slate-400 hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>

          <hr className="border-slate-800/80" />

          {/* Extracted Official Roblox ZIP Status & Guide Layer */}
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
                  title="Re-download Classic-Clothing-Templates.zip from Roblox"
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
                  title="Toggle template guide overlay"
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
                  : templatesLoading
                    ? 'Downloading official Roblox ZIP...'
                    : 'Waiting for template'}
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
                    setActiveState(preset.build());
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

          {/* Garment Cutout Presets (Neck, Sleeve, Hem Transparent Cuts) */}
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

          {/* Base Fabric Layer (Region + Pattern + Colors) */}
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

            <div className="grid grid-cols-4 gap-1">
              {(
                [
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

            {/* Collar & Cuff Trim */}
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

          <hr className="border-slate-800/80" />

          {/* Layer 3: Decals & Graphic Stamps */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Layer 3 · Decals &amp; Details
              </span>
              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Upload PNG</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadDecalImage}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => addQuickDecal('text')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-slate-300"
              >
                <Type className="w-3 h-3" /> Text
              </button>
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

            {activeState.decals.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {activeState.decals.map((dec) => {
                  const isSel = dec.id === selectedDecalId;
                  return (
                    <div
                      key={dec.id}
                      onClick={() => {
                        setSelectedDecalId(dec.id);
                        setActiveTool('select');
                      }}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-blue-600/15 border-blue-500/80 text-slate-100'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="truncate">{dec.label}</span>
                      <div className="flex items-center gap-1 shrink-0">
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
                          title="Toggle decal visibility"
                        >
                          {dec.visible ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveState((prev) => ({
                              ...prev,
                              decals: prev.decals.filter((d) => d.id !== dec.id),
                            }));
                            if (selectedDecalId === dec.id) setSelectedDecalId(null);
                          }}
                          className="p-1 text-slate-400 hover:text-red-400"
                          title="Delete decal"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedDecal && (
              <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg space-y-2">
                {selectedDecal.type === 'text' && (
                  <input
                    type="text"
                    value={selectedDecal.text || ''}
                    onChange={(e) =>
                      setActiveState((prev) => ({
                        ...prev,
                        decals: prev.decals.map((d) =>
                          d.id === selectedDecal.id ? { ...d, text: e.target.value } : d,
                        ),
                      }))
                    }
                    className="w-full px-2 py-1 text-xs bg-slate-950 border border-slate-800 rounded text-slate-100"
                    placeholder="Text stamp..."
                  />
                )}
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <label className="space-y-1 text-slate-400">
                    <span>Width</span>
                    <input
                      type="number"
                      min={8}
                      max={200}
                      value={selectedDecal.width}
                      onChange={(e) =>
                        setActiveState((prev) => ({
                          ...prev,
                          decals: prev.decals.map((d) =>
                            d.id === selectedDecal.id
                              ? { ...d, width: Math.max(8, Number(e.target.value)) }
                              : d,
                          ),
                        }))
                      }
                      className="w-full px-2 py-1 bg-slate-950 border border-slate-800 rounded font-mono text-slate-200"
                    />
                  </label>
                  <label className="space-y-1 text-slate-400">
                    <span>Height</span>
                    <input
                      type="number"
                      min={8}
                      max={200}
                      value={selectedDecal.height}
                      onChange={(e) =>
                        setActiveState((prev) => ({
                          ...prev,
                          decals: prev.decals.map((d) =>
                            d.id === selectedDecal.id
                              ? { ...d, height: Math.max(8, Number(e.target.value)) }
                              : d,
                          ),
                        }))
                      }
                      className="w-full px-2 py-1 bg-slate-950 border border-slate-800 rounded font-mono text-slate-200"
                    />
                  </label>
                  <label className="space-y-1 text-slate-400">
                    <span>Color</span>
                    <input
                      type="color"
                      value={selectedDecal.color}
                      onChange={(e) =>
                        setActiveState((prev) => ({
                          ...prev,
                          decals: prev.decals.map((d) =>
                            d.id === selectedDecal.id ? { ...d, color: e.target.value } : d,
                          ),
                        }))
                      }
                      className="w-full h-7 bg-slate-950 border border-slate-800 rounded cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANEL: Pre-Layered 585x559 UV Cut Canvas */}
        <section className="flex flex-col min-w-0 min-h-0 bg-[#090D14]">
          {/* Paint & Canvas Toolbar */}
          <div className="px-4 py-2.5 border-b border-slate-800/90 bg-[#0D131F] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'select', label: 'Move Decal', icon: MousePointer2 },
                  { id: 'brush', label: 'Brush', icon: Brush },
                  { id: 'eraser', label: 'Cut Eraser', icon: Eraser },
                  { id: 'eyedropper', label: 'Pick', icon: Pipette },
                ] as Array<{ id: PaintTool; label: string; icon: React.ComponentType<{ className?: string }> }>
              ).map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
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

              {(activeTool === 'brush' || activeTool === 'eraser') && (
                <div className="flex items-center gap-2 ml-2 pl-2 border-l border-slate-800">
                  {activeTool === 'brush' && (
                    <input
                      type="color"
                      value={brushColor}
                      onChange={(e) => setBrushColor(e.target.value)}
                      title="Brush color"
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  )}
                  <input
                    type="range"
                    min={2}
                    max={28}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-20 accent-blue-500 h-1.5 bg-slate-800 rounded"
                    title="Brush size"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {brushSize}px
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMirrorSymmetry((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  mirrorSymmetry
                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
                title="Mirror brush strokes symmetrically"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Mirror</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRegionOutlines((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  showRegionOutlines
                    ? 'bg-slate-800 border-slate-700 text-slate-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                Cut Guides
              </button>

              <button
                type="button"
                onClick={handleUndoPaint}
                className="p-1.5 text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg"
                title="Undo brush stroke"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleClearPaint}
                className="px-2 py-1.5 text-xs text-slate-400 hover:text-red-300 bg-slate-900 border border-slate-800 rounded-lg"
                title="Clear freehand paint"
              >
                Clear Paint
              </button>

              <select
                value={canvasZoom}
                onChange={(e) => setCanvasZoom(Number(e.target.value))}
                aria-label="Canvas zoom"
                className="px-2 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 font-mono"
              >
                <option value={0.85}>85%</option>
                <option value={1}>100%</option>
                <option value={1.25}>125%</option>
                <option value={1.5}>150%</option>
              </select>
            </div>
          </div>

          {/* Centered UV Template Canvas */}
          <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-6">
            <div className="relative shadow-2xl border border-slate-700/80 rounded-lg overflow-hidden uv-checkerboard">
              <canvas
                ref={displayCanvasRef}
                width={TEMPLATE_WIDTH}
                height={TEMPLATE_HEIGHT}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerLeave={() => {
                  handleCanvasPointerUp();
                  setHoverInfo(null);
                }}
                style={{
                  width: `${Math.round(TEMPLATE_WIDTH * canvasZoom)}px`,
                  height: `${Math.round(TEMPLATE_HEIGHT * canvasZoom)}px`,
                }}
                className={`block touch-none ${
                  activeTool === 'select'
                    ? 'cursor-grab active:cursor-grabbing'
                    : activeTool === 'eyedropper'
                      ? 'cursor-crosshair'
                      : 'cursor-cell'
                }`}
              />
            </div>

            <div className="mt-3 flex items-center justify-between w-full max-w-[585px] text-xs text-slate-400">
              <div className="font-mono tabular-nums">
                {hoverInfo
                  ? `X:${hoverInfo.x} Y:${hoverInfo.y} · ${hoverInfo.region || 'Transparent Cut Margin'}`
                  : 'All 18 Roblox UV cuts auto-masked · Transparent outside bounds'}
              </div>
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
        </section>

        {/* RIGHT PANEL: Real-Time 3D Roblox R6 / R15 Avatar Preview */}
        <aside className="border-l border-slate-800/90 bg-[#0B0F17] p-4 flex flex-col gap-3 min-h-[420px]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Live 3D Avatar Fit</h2>
              <p className="text-xs text-slate-400">
                Wears your Shirt + Pants simultaneously
              </p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              18 UV Faces
            </span>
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
    </div>
  );
};
