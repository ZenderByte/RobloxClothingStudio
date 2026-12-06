import {
  ROBLOX_UV_REGIONS,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  type AIPhotoProjection,
  type BodyGroupId,
  type ClothingKind,
  type ImageAdjustments,
  type NormalizedCropBox,
  type UVRegion,
} from '../types/roblox';

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hueRotate: 0,
};

export const STUDIO_FONTS: Array<{ id: string; label: string; css: string }> = [
  { id: 'plus-jakarta', label: 'Modern Sans', css: '"Plus Jakarta Sans", sans-serif' },
  { id: 'dm-sans', label: 'Clean UI', css: '"DM Sans", sans-serif' },
  { id: 'anton', label: 'Varsity Block', css: '"Anton", Impact, sans-serif' },
  { id: 'bebas', label: 'Tall Athletic', css: '"Bebas Neue", sans-serif' },
  { id: 'jetbrains', label: 'Tech Mono', css: '"JetBrains Mono", monospace' },
  { id: 'playfair', label: 'Editorial Serif', css: '"Playfair Display", Georgia, serif' },
  { id: 'marker', label: 'Street Marker', css: '"Permanent Marker", cursive' },
  { id: 'pixel', label: 'Retro Arcade', css: '"Press Start 2P", monospace' },
];

export type ShirtCutPreset =
  | 'long-sleeve'
  | 't-shirt'
  | 'v-neck'
  | 'tank-top'
  | 'crop-top'
  | 'open-jacket';

export type PantsCutPreset = 'full-pants' | 'shorts' | 'joggers' | 'cargo';

export type CutPreset = ShirtCutPreset | PantsCutPreset;

export type FabricPattern =
  | 'transparent'
  | 'solid'
  | 'gradient'
  | 'stripes-h'
  | 'stripes-v'
  | 'plaid'
  | 'denim'
  | 'camo'
  | 'carbon';

export type ShadingStyle = 'none' | 'hoodie' | 'tshirt' | 'denim' | 'athletic';

export interface RegionStyle {
  pattern: FabricPattern;
  primaryColor: string;
  secondaryColor: string;
}

export type DecalLayerType =
  | 'base-paint'
  | 'ai-garment'
  | 'text'
  | 'stripe'
  | 'pocket'
  | 'zipper'
  | 'drawstrings'
  | 'badge'
  | 'image';

export const BASE_DRAWING_LAYER_ID = 'layer-base-paint';

export interface DecalItem {
  id: string;
  type: DecalLayerType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  secondaryColor?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: '400' | '600' | '700' | '800';
  italic?: boolean;
  letterSpacing?: number;
  strokeColor?: string;
  strokeWidth?: number;
  rotation?: number;
  opacity?: number;
  align?: 'left' | 'center' | 'right';
  imageDataUrl?: string;
  photoProjection?: AIPhotoProjection;
  badgeVariant?: 'crest' | 'zenderbyte';
  lockedDelete?: boolean;
  visible: boolean;
}

export function createBaseDrawingLayer(): DecalItem {
  return {
    id: BASE_DRAWING_LAYER_ID,
    type: 'base-paint',
    label: 'Base Drawing',
    x: 0,
    y: 0,
    width: TEMPLATE_WIDTH,
    height: TEMPLATE_HEIGHT,
    color: '#38BDF8',
    opacity: 1,
    lockedDelete: true,
    visible: true,
  };
}

export function ensureBaseDrawingLayer(decals: DecalItem[]): DecalItem[] {
  if (decals.some((d) => d.type === 'base-paint' || d.id === BASE_DRAWING_LAYER_ID)) {
    return decals.map((d) =>
      d.type === 'base-paint' || d.id === BASE_DRAWING_LAYER_ID
        ? { ...d, type: 'base-paint', lockedDelete: true }
        : d,
    );
  }
  return [createBaseDrawingLayer(), ...decals];
}

export function normalizeClothingStateLayers(state: ClothingProjectState): ClothingProjectState {
  let nextDecals = ensureBaseDrawingLayer(state.decals || []).map((d) => {
    if (d.id === 'decal-chest-badge' && !d.badgeVariant) {
      return {
        ...d,
        label: 'ZenderByte Logo',
        x: d.x === 312 ? 310 : d.x,
        y: d.y === 102 ? 98 : d.y,
        width: d.width === 28 ? 32 : d.width,
        height: d.height === 28 ? 32 : d.height,
        color: d.color === '#60A5FA' ? '#3b82f6' : d.color,
        secondaryColor: !d.secondaryColor || d.secondaryColor === '#EFF6FF' ? '#141414' : d.secondaryColor,
        badgeVariant: 'zenderbyte' as const,
      };
    }
    return d;
  });
  let nextPhotoProj = state.photoProjection;

  if (nextPhotoProj && !nextDecals.some((d) => d.type === 'ai-garment')) {
    const baseIdx = nextDecals.findIndex((d) => d.type === 'base-paint');
    const aiLayer: DecalItem = {
      id: `decal-garment-${Date.now()}`,
      type: 'ai-garment',
      label: `${state.name || 'Garment'} Photo`,
      x: 0,
      y: 0,
      width: TEMPLATE_WIDTH,
      height: TEMPLATE_HEIGHT,
      color: state.regions?.torso?.primaryColor ?? '#38BDF8',
      opacity: nextPhotoProj.opacity ?? 1,
      photoProjection: nextPhotoProj,
      visible: true,
    };
    const copy = [...nextDecals];
    copy.splice(Math.max(0, baseIdx + 1), 0, aiLayer);
    nextDecals = copy;
    nextPhotoProj = undefined;
  }

  return {
    ...state,
    decals: nextDecals,
    photoProjection: nextPhotoProj,
  };
}

export interface ClothingProjectState {
  kind: ClothingKind;
  name: string;
  cutPreset: CutPreset;
  shadingStyle: ShadingStyle;
  shadingOpacity: number;
  cuffColor: string;
  showCuffs: boolean;
  collarColor: string;
  showCollar: boolean;
  regions: Record<BodyGroupId, RegionStyle>;
  decals: DecalItem[];
  photoProjection?: AIPhotoProjection;
  adjustments?: ImageAdjustments;
  showTemplateOverlay: boolean;
  templateOverlayOpacity: number;
}

export const SHIRT_CUT_OPTIONS: Array<{ id: ShirtCutPreset; label: string; summary: string }> = [
  { id: 't-shirt', label: 'Crew T-Shirt', summary: 'Neck cut + short sleeves' },
  { id: 'long-sleeve', label: 'Long Sleeve Hoodie', summary: 'Full sleeves + neck collar' },
  { id: 'v-neck', label: 'V-Neck Tee', summary: 'Angled V cut + short sleeves' },
  { id: 'tank-top', label: 'Sleeveless Tank', summary: 'Scoop neck + bare arms' },
  { id: 'crop-top', label: 'Crop Top', summary: 'Short sleeves + cropped hem' },
  { id: 'open-jacket', label: 'Open Zip Jacket', summary: 'Open front + full sleeves' },
];

export const PANTS_CUT_OPTIONS: Array<{ id: PantsCutPreset; label: string; summary: string }> = [
  { id: 'full-pants', label: 'Full Trousers', summary: 'Waist + full-length legs' },
  { id: 'shorts', label: 'Athletic Shorts', summary: 'Waist + knee-length cut' },
  { id: 'joggers', label: 'Ankle Joggers', summary: 'Waist + tapered ankle cut' },
  { id: 'cargo', label: 'Cargo Utility', summary: 'High waist + full legs' },
];

export function createDefaultClothingState(kind: ClothingKind): ClothingProjectState {
  if (kind === 'shirt') {
    return {
      kind: 'shirt',
      name: 'Cobalt Tech Crew Tee',
      cutPreset: 't-shirt',
      shadingStyle: 'tshirt',
      shadingOpacity: 0.55,
      cuffColor: '#1E293B',
      showCuffs: true,
      collarColor: '#1D4ED8',
      showCollar: true,
      regions: {
        torso: { pattern: 'gradient', primaryColor: '#1E3A8A', secondaryColor: '#0F172A' },
        rightLimb: { pattern: 'solid', primaryColor: '#1E3A8A', secondaryColor: '#172554' },
        leftLimb: { pattern: 'solid', primaryColor: '#1E3A8A', secondaryColor: '#172554' },
      },
      decals: [
        createBaseDrawingLayer(),
        {
          id: 'decal-chest-badge',
          type: 'badge',
          label: 'ZenderByte Logo',
          x: 310,
          y: 98,
          width: 32,
          height: 32,
          color: '#3b82f6',
          secondaryColor: '#141414',
          badgeVariant: 'zenderbyte',
          visible: true,
        },
        {
          id: 'decal-chest-text',
          type: 'text',
          label: 'Front Label',
          x: 245,
          y: 138,
          width: 100,
          height: 28,
          color: '#F8FAFC',
          text: 'ZENDERBYTE',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          fontSize: 18,
          fontWeight: '800',
          italic: true,
          letterSpacing: 0.5,
          strokeColor: '#0F172A',
          strokeWidth: 0,
          rotation: 0,
          opacity: 1,
          align: 'center',
          visible: true,
        },
      ],
      adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
      showTemplateOverlay: true,
      templateOverlayOpacity: 0.32,
    };
  }

  return {
    kind: 'pants',
    name: 'Slate Tactical Cargo',
    cutPreset: 'full-pants',
    shadingStyle: 'denim',
    shadingOpacity: 0.6,
    cuffColor: '#0F172A',
    showCuffs: true,
    collarColor: '#334155',
    showCollar: true,
    regions: {
      torso: { pattern: 'solid', primaryColor: '#1E293B', secondaryColor: '#0F172A' },
      rightLimb: { pattern: 'denim', primaryColor: '#1E293B', secondaryColor: '#334155' },
      leftLimb: { pattern: 'denim', primaryColor: '#1E293B', secondaryColor: '#334155' },
    },
    decals: [
      createBaseDrawingLayer(),
      {
        id: 'decal-cargo-pocket-r',
        type: 'pocket',
        label: 'Right Cargo Pocket',
        x: 162,
        y: 392,
        width: 42,
        height: 44,
        color: '#334155',
        secondaryColor: '#64748B',
        visible: true,
      },
      {
        id: 'decal-cargo-pocket-l',
        type: 'pocket',
        label: 'Left Cargo Pocket',
        x: 385,
        y: 392,
        width: 42,
        height: 44,
        color: '#334155',
        secondaryColor: '#64748B',
        visible: true,
      },
    ],
    adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    showTemplateOverlay: true,
    templateOverlayOpacity: 0.32,
  };
}

export const OUTFIT_PRESETS: Array<{
  id: string;
  label: string;
  kind: ClothingKind;
  build: () => ClothingProjectState;
}> = [
  {
    id: 'cobalt-tee',
    label: 'Cobalt Tech Tee',
    kind: 'shirt',
    build: () => createDefaultClothingState('shirt'),
  },
  {
    id: 'varsity-hoodie',
    label: 'Varsity Hoodie',
    kind: 'shirt',
    build: () => ({
      kind: 'shirt',
      name: 'Crimson Varsity Hoodie',
      cutPreset: 'long-sleeve',
      shadingStyle: 'hoodie',
      shadingOpacity: 0.65,
      cuffColor: '#F8FAFC',
      showCuffs: true,
      collarColor: '#991B1B',
      showCollar: true,
      regions: {
        torso: { pattern: 'solid', primaryColor: '#991B1B', secondaryColor: '#7F1D1D' },
        rightLimb: { pattern: 'solid', primaryColor: '#E2E8F0', secondaryColor: '#CBD5E1' },
        leftLimb: { pattern: 'solid', primaryColor: '#E2E8F0', secondaryColor: '#CBD5E1' },
      },
      decals: [
        createBaseDrawingLayer(),
        {
          id: 'hoodie-strings',
          type: 'drawstrings',
          label: 'Hoodie Strings',
          x: 274,
          y: 78,
          width: 42,
          height: 52,
          color: '#F8FAFC',
          visible: true,
        },
        {
          id: 'hoodie-pocket',
          type: 'pocket',
          label: 'Kangaroo Pocket',
          x: 255,
          y: 150,
          width: 80,
          height: 44,
          color: '#7F1D1D',
          secondaryColor: '#FCA5A5',
          visible: true,
        },
      ],
      showTemplateOverlay: true,
      templateOverlayOpacity: 0.3,
    }),
  },
  {
    id: 'flannel-jacket',
    label: 'Plaid Flannel Open',
    kind: 'shirt',
    build: () => ({
      kind: 'shirt',
      name: 'Emerald Plaid Flannel',
      cutPreset: 'open-jacket',
      shadingStyle: 'tshirt',
      shadingOpacity: 0.5,
      cuffColor: '#064E3B',
      showCuffs: true,
      collarColor: '#065F46',
      showCollar: true,
      regions: {
        torso: { pattern: 'plaid', primaryColor: '#065F46', secondaryColor: '#0F172A' },
        rightLimb: { pattern: 'plaid', primaryColor: '#065F46', secondaryColor: '#0F172A' },
        leftLimb: { pattern: 'plaid', primaryColor: '#065F46', secondaryColor: '#0F172A' },
      },
      decals: [
        createBaseDrawingLayer(),
        {
          id: 'flannel-pocket-l',
          type: 'pocket',
          label: 'Chest Pocket',
          x: 318,
          y: 108,
          width: 28,
          height: 30,
          color: '#047857',
          secondaryColor: '#A7F3D0',
          visible: true,
        },
      ],
      showTemplateOverlay: true,
      templateOverlayOpacity: 0.28,
    }),
  },
  {
    id: 'athletic-tank',
    label: 'Athletic Jersey Tank',
    kind: 'shirt',
    build: () => ({
      kind: 'shirt',
      name: 'Amber Striker Jersey',
      cutPreset: 'tank-top',
      shadingStyle: 'athletic',
      shadingOpacity: 0.55,
      cuffColor: '#F59E0B',
      showCuffs: true,
      collarColor: '#F59E0B',
      showCollar: true,
      regions: {
        torso: { pattern: 'stripes-v', primaryColor: '#1E293B', secondaryColor: '#0F172A' },
        rightLimb: { pattern: 'solid', primaryColor: '#1E293B', secondaryColor: '#0F172A' },
        leftLimb: { pattern: 'solid', primaryColor: '#1E293B', secondaryColor: '#0F172A' },
      },
      decals: [
        createBaseDrawingLayer(),
        {
          id: 'jersey-num',
          type: 'text',
          label: 'Jersey Number',
          x: 255,
          y: 112,
          width: 80,
          height: 44,
          color: '#F59E0B',
          text: '07',
          visible: true,
        },
      ],
      showTemplateOverlay: true,
      templateOverlayOpacity: 0.28,
    }),
  },
  {
    id: 'cargo-pants',
    label: 'Tactical Cargo',
    kind: 'pants',
    build: () => createDefaultClothingState('pants'),
  },
  {
    id: 'denim-shorts',
    label: 'Indigo Shorts',
    kind: 'pants',
    build: () => ({
      kind: 'pants',
      name: 'Indigo Street Shorts',
      cutPreset: 'shorts',
      shadingStyle: 'denim',
      shadingOpacity: 0.65,
      cuffColor: '#1E3A8A',
      showCuffs: true,
      collarColor: '#0F172A',
      showCollar: true,
      regions: {
        torso: { pattern: 'denim', primaryColor: '#1E40AF', secondaryColor: '#1E3A8A' },
        rightLimb: { pattern: 'denim', primaryColor: '#1E40AF', secondaryColor: '#1E3A8A' },
        leftLimb: { pattern: 'denim', primaryColor: '#1E40AF', secondaryColor: '#1E3A8A' },
      },
      decals: [createBaseDrawingLayer()],
      showTemplateOverlay: true,
      templateOverlayOpacity: 0.28,
    }),
  },
];

function fillPatternRect(
  ctx: CanvasRenderingContext2D,
  region: UVRegion,
  style: RegionStyle,
) {
  const { x, y, w, h } = region;
  const { pattern, primaryColor, secondaryColor } = style;

  if (pattern === 'transparent') {
    return;
  }

  ctx.fillStyle = primaryColor;
  ctx.fillRect(x, y, w, h);

  if (pattern === 'gradient') {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, primaryColor);
    grad.addColorStop(1, secondaryColor);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  } else if (pattern === 'stripes-h') {
    ctx.fillStyle = secondaryColor;
    for (let sy = y; sy < y + h; sy += 16) {
      ctx.fillRect(x, sy, w, 7);
    }
  } else if (pattern === 'stripes-v') {
    ctx.fillStyle = secondaryColor;
    for (let sx = x; sx < x + w; sx += 16) {
      ctx.fillRect(sx, y, 7, h);
    }
  } else if (pattern === 'plaid') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.42;
    for (let sy = y; sy < y + h; sy += 18) {
      ctx.fillRect(x, sy, w, 6);
    }
    for (let sx = x; sx < x + w; sx += 18) {
      ctx.fillRect(sx, y, 6, h);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#FFFFFF';
    for (let sy = y + 9; sy < y + h; sy += 18) {
      ctx.fillRect(x, sy, w, 2);
    }
    for (let sx = x + 9; sx < x + w; sx += 18) {
      ctx.fillRect(sx, y, 2, h);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'denim') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.28;
    for (let sy = y; sy < y + h; sy += 4) {
      for (let sx = x + (sy % 8 === 0 ? 0 : 2); sx < x + w; sx += 4) {
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'camo') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 14; i++) {
      const bx = x + ((i * 29) % Math.max(12, w - 16));
      const by = y + ((i * 41) % Math.max(12, h - 14));
      ctx.beginPath();
      ctx.ellipse(bx + 8, by + 6, 12, 7, (i % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'carbon') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.35;
    for (let sy = y; sy < y + h; sy += 6) {
      for (let sx = x; sx < x + w; sx += 6) {
        if ((Math.floor(sx / 6) + Math.floor(sy / 6)) % 2 === 0) {
          ctx.fillRect(sx, sy, 4, 4);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawShadingLayer(
  ctx: CanvasRenderingContext2D,
  region: UVRegion,
  style: ShadingStyle,
  opacity: number,
) {
  if (style === 'none' || opacity <= 0) return;
  const { x, y, w, h, face, group } = region;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Subtle ambient edge shading on every panel
  const edgeGrad = ctx.createLinearGradient(x, y, x + w, y);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0.28)');
  edgeGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(0.82, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(x, y, w, h);

  if (style === 'hoodie' || style === 'tshirt') {
    // Vertical soft fold highlights & shadows on front/back/limbs
    if (face === 'FRONT' || face === 'BACK') {
      const fold = ctx.createLinearGradient(x, y, x, y + h);
      fold.addColorStop(0, 'rgba(255,255,255,0.10)');
      fold.addColorStop(0.55, 'rgba(0,0,0,0)');
      fold.addColorStop(1, 'rgba(0,0,0,0.34)');
      ctx.fillStyle = fold;
      ctx.fillRect(x, y, w, h);

      // Subtle diagonal fabric crease lines
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.22, y + h * 0.64);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.72, x + w * 0.78, y + h * 0.62);
      ctx.stroke();
    }
  }

  if (style === 'denim') {
    // Classic vertical seam stitching + knee fade
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    if (group !== 'torso' && (face === 'FRONT' || face === 'BACK')) {
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
      const knee = ctx.createRadialGradient(x + w / 2, y + h * 0.48, 4, x + w / 2, y + h * 0.48, w * 0.65);
      knee.addColorStop(0, 'rgba(255,255,255,0.16)');
      knee.addColorStop(1, 'rgba(0,0,0,0.15)');
      ctx.fillStyle = knee;
      ctx.fillRect(x, y, w, h);
    }
    ctx.setLineDash([]);
  }

  if (style === 'athletic') {
    if (face === 'LEFT' || face === 'RIGHT') {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + w * 0.4, y, w * 0.2, h);
    }
  }

  ctx.restore();
}

function drawDecal(ctx: CanvasRenderingContext2D, decal: DecalItem, loadedImages: Map<string, HTMLImageElement>) {
  if (!decal.visible) return;
  ctx.save();

  const cx = decal.x + decal.width / 2;
  const cy = decal.y + decal.height / 2;
  if (typeof decal.opacity === 'number') {
    ctx.globalAlpha = Math.max(0.05, Math.min(1, decal.opacity));
  }
  if (decal.rotation && Math.abs(decal.rotation) > 0.1) {
    ctx.translate(cx, cy);
    ctx.rotate((decal.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  if (decal.type === 'text' && decal.text !== undefined) {
    const fontSize = Math.max(7, Math.min(72, Math.round(decal.fontSize ?? decal.height * 0.72)));
    const weight = decal.fontWeight || '700';
    const italic = decal.italic ? 'italic ' : '';
    const family = decal.fontFamily || '"Plus Jakarta Sans", sans-serif';
    ctx.font = `${italic}${weight} ${fontSize}px ${family}`;
    const align = decal.align || 'center';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const anchorX =
      align === 'left'
        ? decal.x + 2
        : align === 'right'
          ? decal.x + decal.width - 2
          : cx;
    const textValue = decal.text || 'TEXT';
    const spacing = decal.letterSpacing ?? 0;

    // Apply letterSpacing if supported natively on CanvasRenderingContext2D
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
    }

    if (decal.strokeWidth && decal.strokeWidth > 0) {
      ctx.strokeStyle = decal.strokeColor || '#0F172A';
      ctx.lineWidth = decal.strokeWidth * 2;
      ctx.lineJoin = 'round';
      ctx.strokeText(textValue, anchorX, cy, decal.width);
    }

    ctx.fillStyle = decal.color;
    ctx.fillText(textValue, anchorX, cy, decal.width);
  } else if (decal.type === 'badge') {
    const isZenderByte = decal.badgeVariant === 'zenderbyte' || decal.id === 'decal-chest-badge';
    if (isZenderByte) {
      const s = Math.min(decal.width, decal.height);
      const scale = s / 64;
      const ox = cx - s / 2;
      const oy = cy - s / 2;
      const rx = ox + 2 * scale;
      const ry = oy + 2 * scale;
      const rw = 60 * scale;
      const rh = 60 * scale;
      const rad = Math.min(rw / 2, 18 * scale);

      const bgColor =
        decal.secondaryColor && decal.secondaryColor !== '#EFF6FF'
          ? decal.secondaryColor
          : '#141414';
      const ringColor =
        decal.color && !(decal.id === 'decal-chest-badge' && !decal.badgeVariant && decal.color === '#60A5FA')
          ? decal.color
          : '#3b82f6';

      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + rw - rad, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      ctx.lineTo(rx + rw, ry + rh - rad);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      ctx.lineTo(rx + rad, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();

      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.strokeStyle = '#38383a';
      ctx.lineWidth = Math.max(1.25, 2.2 * scale);
      ctx.stroke();

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = Math.max(2, 4.4 * scale);
      ctx.beginPath();
      ctx.arc(ox + 32 * scale, oy + 32 * scale, 20 * scale, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const r = Math.min(decal.width, decal.height) / 2;
      ctx.fillStyle = decal.color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = decal.secondaryColor || '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (decal.type === 'pocket') {
    ctx.fillStyle = decal.color;
    ctx.fillRect(decal.x, decal.y, decal.width, decal.height);
    ctx.strokeStyle = decal.secondaryColor || 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(decal.x + 2, decal.y + 2, decal.width - 4, decal.height - 4);
    ctx.setLineDash([]);
  } else if (decal.type === 'drawstrings') {
    ctx.strokeStyle = decal.color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(decal.x + decal.width * 0.3, decal.y);
    ctx.lineTo(decal.x + decal.width * 0.3, decal.y + decal.height * 0.88);
    ctx.moveTo(decal.x + decal.width * 0.7, decal.y);
    ctx.lineTo(decal.x + decal.width * 0.7, decal.y + decal.height * 0.78);
    ctx.stroke();
  } else if (decal.type === 'zipper') {
    ctx.fillStyle = decal.color;
    ctx.fillRect(decal.x + decal.width / 2 - 2, decal.y, 4, decal.height);
    ctx.fillStyle = decal.secondaryColor || '#CBD5E1';
    for (let zy = decal.y + 4; zy < decal.y + decal.height - 4; zy += 6) {
      ctx.fillRect(decal.x + decal.width / 2 - 3, zy, 6, 2);
    }
  } else if (decal.type === 'stripe') {
    ctx.fillStyle = decal.color;
    ctx.fillRect(decal.x, decal.y, decal.width, decal.height);
  } else if (decal.type === 'image' && decal.imageDataUrl) {
    const img = loadedImages.get(decal.imageDataUrl);
    if (img && img.complete) {
      ctx.drawImage(img, decal.x, decal.y, decal.width, decal.height);
    }
  }
  ctx.restore();
}

/**
 * Applies exact transparent cutouts ("the right cuts in the image itself")
 * so neck holes, short sleeves, tank armholes, crop hems, and shorts expose
 * the Roblox avatar's skin cleanly.
 */
function applyCutPresetAlphaMasks(ctx: CanvasRenderingContext2D, state: ClothingProjectState) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';

  if (state.kind === 'shirt') {
    const cut = state.cutPreset as ShirtCutPreset;

    // 1. Neck hole cut on Torso Front & Top
    if (cut === 't-shirt' || cut === 'long-sleeve' || cut === 'crop-top') {
      // Rounded crew-neck cutout on Torso Front (231..359, y=74..202)
      ctx.beginPath();
      ctx.ellipse(295, 74, 24, 16, 0, 0, Math.PI);
      ctx.fill();
      // Neck opening on Torso UP (231..359, y=8..72)
      ctx.beginPath();
      ctx.ellipse(295, 72, 24, 14, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (cut === 'v-neck') {
      ctx.beginPath();
      ctx.moveTo(268, 74);
      ctx.lineTo(295, 108);
      ctx.lineTo(322, 74);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(295, 72, 27, 14, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (cut === 'tank-top') {
      // Deep scoop neck + inner shoulder cuts
      ctx.beginPath();
      ctx.ellipse(295, 74, 30, 26, 0, 0, Math.PI);
      ctx.fill();
      // Back scoop
      ctx.beginPath();
      ctx.ellipse(491, 74, 28, 18, 0, 0, Math.PI);
      ctx.fill();
      // Armhole cutouts on Torso sides & Upper front/back corners
      ctx.fillRect(165, 74, 64, 48); // Right side upper
      ctx.fillRect(361, 74, 64, 48); // Left side upper
      // Entire sleeves transparent (bare arms!)
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'rightLimb' || r.group === 'leftLimb') {
          ctx.fillRect(r.x, r.y, r.w, r.h);
        }
      }
    } else if (cut === 'open-jacket') {
      // Open front vertical strip showing skin/undershirt gap
      ctx.fillRect(284, 74, 22, 128);
      ctx.beginPath();
      ctx.ellipse(295, 72, 22, 12, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }

    // 2. Short-sleeve arm cutoffs (leaves upper 56px sleeve + top cap, cuts lower 72px + bottom cap)
    if (cut === 't-shirt' || cut === 'v-neck' || cut === 'crop-top') {
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'rightLimb' || r.group === 'leftLimb') {
          if (r.face === 'DOWN') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
          } else if (r.face !== 'UP') {
            ctx.fillRect(r.x, r.y + 56, r.w, r.h - 56);
          }
        }
      }
    }

    // 3. Cropped bottom hem cutoffs
    if (cut === 'crop-top') {
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'torso') {
          if (r.face === 'DOWN') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
          } else if (r.face !== 'UP') {
            ctx.fillRect(r.x, r.y + 92, r.w, r.h - 92);
          }
        }
      }
    }
  } else {
    // Pants cutouts
    const cut = state.cutPreset as PantsCutPreset;
    if (cut === 'shorts') {
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'rightLimb' || r.group === 'leftLimb') {
          if (r.face === 'DOWN') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
          } else if (r.face !== 'UP') {
            ctx.fillRect(r.x, r.y + 52, r.w, r.h - 52);
          }
        }
      }
    } else if (cut === 'joggers') {
      // Ankle skin exposure at very bottom 16px
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'rightLimb' || r.group === 'leftLimb') {
          if (r.face === 'DOWN') {
            ctx.fillRect(r.x, r.y, r.w, r.h);
          } else if (r.face !== 'UP') {
            ctx.fillRect(r.x, r.y + 110, r.w, r.h - 110);
          }
        }
      }
    }
  }

  ctx.restore();
}

function drawTrimAccents(ctx: CanvasRenderingContext2D, state: ClothingProjectState) {
  const hasPhotoLayer =
    Boolean(state.photoProjection) ||
    state.decals.some((d) => d.type === 'ai-garment' && d.visible && Boolean(d.photoProjection));
  const torsoHasBase = state.regions.torso.pattern !== 'transparent' || hasPhotoLayer;
  const rightHasBase = state.regions.rightLimb.pattern !== 'transparent' || hasPhotoLayer;
  const leftHasBase = state.regions.leftLimb.pattern !== 'transparent' || hasPhotoLayer;

  // Draw collar rim or cuff trims before alpha mask cuts them cleanly
  if (state.showCollar && state.kind === 'shirt' && torsoHasBase) {
    ctx.save();
    ctx.strokeStyle = state.collarColor;
    ctx.lineWidth = 6;
    if (state.cutPreset === 'v-neck') {
      ctx.beginPath();
      ctx.moveTo(266, 74);
      ctx.lineTo(295, 111);
      ctx.lineTo(324, 74);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(295, 74, 27, 19, 0, 0, Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (state.showCuffs) {
    ctx.save();
    ctx.fillStyle = state.cuffColor;
    const isShortSleeve =
      state.kind === 'shirt' &&
      (state.cutPreset === 't-shirt' || state.cutPreset === 'v-neck' || state.cutPreset === 'crop-top');
    const isShorts = state.kind === 'pants' && state.cutPreset === 'shorts';
    const isJoggers = state.kind === 'pants' && state.cutPreset === 'joggers';

    for (const r of ROBLOX_UV_REGIONS) {
      if ((r.group === 'rightLimb' || r.group === 'leftLimb') && r.face !== 'UP' && r.face !== 'DOWN') {
        const limbHasBase = r.group === 'rightLimb' ? rightHasBase : leftHasBase;
        if (!limbHasBase) continue;
        if (isShortSleeve) {
          ctx.fillRect(r.x, r.y + 49, r.w, 7);
        } else if (isShorts) {
          ctx.fillRect(r.x, r.y + 45, r.w, 7);
        } else if (isJoggers) {
          ctx.fillRect(r.x, r.y + 100, r.w, 10);
        } else if (state.cutPreset !== 'tank-top') {
          ctx.fillRect(r.x, r.y + r.h - 10, r.w, 10);
        }
      }
    }

    // Waistband / bottom hem on torso
    if (torsoHasBase) {
      if (state.kind === 'pants') {
        ctx.fillStyle = state.collarColor;
        for (const r of ROBLOX_UV_REGIONS) {
          if (r.group === 'torso' && r.face !== 'UP' && r.face !== 'DOWN') {
            ctx.fillRect(r.x, r.y + 72, r.w, 14);
          }
        }
      } else if (state.cutPreset === 'long-sleeve') {
        ctx.fillStyle = state.cuffColor;
        for (const r of ROBLOX_UV_REGIONS) {
          if (r.group === 'torso' && r.face !== 'UP' && r.face !== 'DOWN') {
            ctx.fillRect(r.x, r.y + r.h - 10, r.w, 10);
          }
        }
      }
    }

    ctx.restore();
  }
}

const processedPhotoCache = new Map<string, HTMLCanvasElement>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [255, 255, 255];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function getProcessedPhotoCanvas(
  sourceImg: HTMLImageElement,
  projection: AIPhotoProjection,
): HTMLCanvasElement {
  if (!projection.removeBackground) {
    const raw = document.createElement('canvas');
    raw.width = sourceImg.naturalWidth || sourceImg.width;
    raw.height = sourceImg.naturalHeight || sourceImg.height;
    const rCtx = raw.getContext('2d');
    if (rCtx) rCtx.drawImage(sourceImg, 0, 0);
    return raw;
  }

  const key = `${projection.imageDataUrl.slice(0, 48)}-${projection.imageDataUrl.length}-${projection.backgroundHex}-${projection.backgroundTolerance}`;
  const cached = processedPhotoCache.get(key);
  if (cached) return cached;

  const w = Math.min(1024, sourceImg.naturalWidth || sourceImg.width);
  const h = Math.min(1024, sourceImg.naturalHeight || sourceImg.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(sourceImg, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const [bgR, bgG, bgB] = hexToRgb(projection.backgroundHex);
  const tol = Math.max(8, projection.backgroundTolerance);
  const softFeather = tol * 1.45;

  // Border-seeded 4-way flood fill so interior logos/stripes matching backgroundHex stay intact
  const totalPx = w * h;
  const visited = new Uint8Array(totalPx);
  const bgMask = new Uint8Array(totalPx);
  const queue = new Int32Array(totalPx);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    const off = idx * 4;
    const a = data[off + 3];
    const dr = data[off] - bgR;
    const dg = data[off + 1] - bgG;
    const db = data[off + 2] - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (a < 28 || dist < tol) {
      bgMask[idx] = 1;
      data[off + 3] = 0;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = Math.floor(curr / w);
    tryPush(cx + 1, cy);
    tryPush(cx - 1, cy);
    tryPush(cx, cy + 1);
    tryPush(cx, cy - 1);
  }

  // Softly feather 1px silhouette rim adjacent to knocked-out background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bgMask[idx] !== 0) continue;
      if (
        bgMask[idx - 1] === 1 ||
        bgMask[idx + 1] === 1 ||
        bgMask[idx - w] === 1 ||
        bgMask[idx + w] === 1
      ) {
        const off = idx * 4;
        const dr = data[off] - bgR;
        const dg = data[off + 1] - bgG;
        const db = data[off + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < softFeather) {
          const ratio = Math.max(0, Math.min(1, (dist - tol) / Math.max(1, softFeather - tol)));
          data[off + 3] = Math.round(data[off + 3] * ratio);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  if (processedPhotoCache.size > 8) {
    const firstKey = processedPhotoCache.keys().next().value;
    if (firstKey) processedPhotoCache.delete(firstKey);
  }
  processedPhotoCache.set(key, canvas);
  return canvas;
}

function drawCroppedBoxIntoUV(
  ctx: CanvasRenderingContext2D,
  photoCanvas: HTMLCanvasElement,
  region: UVRegion,
  crop: NormalizedCropBox,
  scaleAdjust = 1,
  offsetX = 0,
  offsetY = 0,
  opacity = 1,
) {
  const pw = photoCanvas.width;
  const ph = photoCanvas.height;
  if (pw === 0 || ph === 0) return;

  const sx = Math.max(0, Math.min(pw - 2, crop.sx * pw));
  const sy = Math.max(0, Math.min(ph - 2, crop.sy * ph));
  const sw = Math.max(4, Math.min(pw - sx, crop.sw * pw));
  const sh = Math.max(4, Math.min(ph - sy, crop.sh * ph));

  ctx.save();
  ctx.beginPath();
  ctx.rect(region.x, region.y, region.w, region.h);
  ctx.clip();
  ctx.globalAlpha = opacity;

  // Cover-fit source crop into destination UV rectangle, applying optional straightening rotation & fine-tune offset
  const scale = Math.max(region.w / sw, region.h / sh) * scaleAdjust;
  const drawW = sw * scale;
  const drawH = sh * scale;
  const cx = region.x + region.w / 2 + offsetX;
  const cy = region.y + region.h / 2 + offsetY;
  const rad = (-(crop.rotationDeg || 0) * Math.PI) / 180;

  ctx.translate(cx, cy);
  if (Math.abs(rad) > 0.001) {
    ctx.rotate(rad);
  }
  ctx.drawImage(photoCanvas, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawPhotoProjectionForData(
  ctx: CanvasRenderingContext2D,
  state: ClothingProjectState,
  proj: AIPhotoProjection,
  loadedDecalImages: Map<string, HTMLImageElement>,
) {
  if (proj.opacity <= 0) return;
  const img = loadedDecalImages.get(proj.imageDataUrl);
  if (!img || !img.complete) return;

  const photoCanvas = getProcessedPhotoCanvas(img, proj);

  for (const r of ROBLOX_UV_REGIONS) {
    if (state.kind === 'pants' && r.group === 'torso') {
      if (r.face === 'UP') continue;
      if (r.face !== 'DOWN') {
        const topY = state.cutPreset === 'cargo' ? r.y + 44 : r.y + 72;
        ctx.save();
        ctx.beginPath();
        ctx.rect(r.x, topY, r.w, r.y + r.h - topY);
        ctx.clip();
        const box =
          r.face === 'FRONT'
            ? proj.waistband || proj.torsoFront || proj.fabricSwatch
            : proj.fabricSwatch;
        drawCroppedBoxIntoUV(
          ctx,
          photoCanvas,
          r,
          box,
          proj.scaleAdjust,
          proj.offsetX,
          proj.offsetY,
          proj.opacity,
        );
        ctx.restore();
        continue;
      }
    }

    if (r.group === 'torso') {
      if (r.face === 'FRONT' && proj.torsoFront) {
        drawCroppedBoxIntoUV(
          ctx,
          photoCanvas,
          r,
          proj.torsoFront,
          proj.scaleAdjust,
          proj.offsetX,
          proj.offsetY,
          proj.opacity,
        );
      } else if (r.face === 'BACK' && !proj.torsoBackUseSwatch && proj.torsoBack) {
        drawCroppedBoxIntoUV(
          ctx,
          photoCanvas,
          r,
          proj.torsoBack,
          proj.scaleAdjust,
          proj.offsetX,
          proj.offsetY,
          proj.opacity,
        );
      } else {
        drawCroppedBoxIntoUV(
          ctx,
          photoCanvas,
          r,
          proj.fabricSwatch,
          1.15,
          0,
          0,
          proj.opacity,
        );
      }
    } else if (r.group === 'rightLimb') {
      const useLimb =
        proj.rightLimb && (r.face === 'FRONT' || r.face === 'RIGHT' || r.face === 'BACK' || r.face === 'LEFT');
      drawCroppedBoxIntoUV(
        ctx,
        photoCanvas,
        r,
        useLimb && proj.rightLimb ? proj.rightLimb : proj.fabricSwatch,
        useLimb ? proj.scaleAdjust : 1.15,
        useLimb ? proj.offsetX * 0.5 : 0,
        useLimb ? proj.offsetY : 0,
        proj.opacity,
      );
    } else if (r.group === 'leftLimb') {
      const useLimb =
        proj.leftLimb && (r.face === 'FRONT' || r.face === 'LEFT' || r.face === 'BACK' || r.face === 'RIGHT');
      drawCroppedBoxIntoUV(
        ctx,
        photoCanvas,
        r,
        useLimb && proj.leftLimb ? proj.leftLimb : proj.fabricSwatch,
        useLimb ? proj.scaleAdjust : 1.15,
        useLimb ? proj.offsetX * 0.5 : 0,
        useLimb ? proj.offsetY : 0,
        proj.opacity,
      );
    }
  }
}

let offscreenGradeCanvas: HTMLCanvasElement | null = null;
let offscreenLayerScratchCanvas: HTMLCanvasElement | null = null;

/**
 * Renders the complete pre-layered 585x559 Roblox clothing texture onto a target canvas.
 * Layers are strictly clipped to the exact 18 UV boxes and cut masks.
 */
export function renderPreLayeredClothing(
  targetCanvas: HTMLCanvasElement,
  state: ClothingProjectState,
  paintCanvas: HTMLCanvasElement | null,
  templateImg: HTMLImageElement | null,
  loadedDecalImages: Map<string, HTMLImageElement>,
  includeTemplateOverlay: boolean,
  eraserMaskCanvas: HTMLCanvasElement | null = null,
) {
  targetCanvas.width = TEMPLATE_WIDTH;
  targetCanvas.height = TEMPLATE_HEIGHT;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

  const adj = state.adjustments ?? DEFAULT_IMAGE_ADJUSTMENTS;
  const hasFilter =
    adj.brightness !== 100 ||
    adj.contrast !== 100 ||
    adj.saturation !== 100 ||
    adj.hueRotate !== 0;

  let drawTargetCtx = ctx;
  if (hasFilter) {
    if (!offscreenGradeCanvas) {
      offscreenGradeCanvas = document.createElement('canvas');
      offscreenGradeCanvas.width = TEMPLATE_WIDTH;
      offscreenGradeCanvas.height = TEMPLATE_HEIGHT;
    }
    const gCtx = offscreenGradeCanvas.getContext('2d');
    if (gCtx) {
      gCtx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
      drawTargetCtx = gCtx;
    }
  }

  // Build clip path consisting strictly of all 18 official Roblox UV cut rectangles
  drawTargetCtx.save();
  drawTargetCtx.beginPath();
  for (const r of ROBLOX_UV_REGIONS) {
    drawTargetCtx.rect(r.x, r.y, r.w, r.h);
  }
  drawTargetCtx.clip();

  // Layer 1: Base Fabric per body group
  for (const r of ROBLOX_UV_REGIONS) {
    // Pants only paint waist/lower half of torso by default unless cargo
    if (state.kind === 'pants' && r.group === 'torso') {
      if (r.face === 'UP') continue;
      if (r.face !== 'DOWN') {
        drawTargetCtx.save();
        drawTargetCtx.beginPath();
        const topY = state.cutPreset === 'cargo' ? r.y + 44 : r.y + 72;
        drawTargetCtx.rect(r.x, topY, r.w, r.y + r.h - topY);
        drawTargetCtx.clip();
        fillPatternRect(drawTargetCtx, r, state.regions[r.group]);
        drawTargetCtx.restore();
        continue;
      }
    }
    fillPatternRect(drawTargetCtx, r, state.regions[r.group]);
  }

  // Legacy photoProjection fallback if state wasn't normalized
  if (state.photoProjection) {
    drawPhotoProjectionForData(drawTargetCtx, state, state.photoProjection, loadedDecalImages);
  }

  // Layer 1B: Trim accents (collar, cuffs, waistband)
  drawTrimAccents(drawTargetCtx, state);

  // Layer 2: Procedural Fabric Shading & Seams (source-atop preserves 100% transparency on bare regions)
  drawTargetCtx.save();
  drawTargetCtx.globalCompositeOperation = 'source-atop';
  for (const r of ROBLOX_UV_REGIONS) {
    if (state.kind === 'pants' && r.group === 'torso' && r.face === 'UP') continue;
    drawShadingLayer(drawTargetCtx, r, state.shadingStyle, state.shadingOpacity);
  }
  drawTargetCtx.restore();

  drawTargetCtx.restore();

  // If color grading adjustments are active, composite the graded base onto targetCanvas
  if (hasFilter && offscreenGradeCanvas && drawTargetCtx !== ctx) {
    ctx.save();
    ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%) hue-rotate(${adj.hueRotate}deg)`;
    ctx.drawImage(offscreenGradeCanvas, 0, 0);
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  for (const r of ROBLOX_UV_REGIONS) {
    ctx.rect(r.x, r.y, r.w, r.h);
  }
  ctx.clip();

  // Apply Cut / Smart-Eraser transparency mask to base fabric layer
  if (eraserMaskCanvas) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(eraserMaskCanvas, 0, 0);
    ctx.restore();
  }

  // Layer Stack (Bottom to Top): Base Drawing, Uploaded Garment Photo layers, Decals & Typography
  const orderedLayers = ensureBaseDrawingLayer(state.decals);
  for (const layer of orderedLayers) {
    if (!layer.visible) continue;

    if (layer.type === 'base-paint') {
      if (!paintCanvas) continue;
      ctx.save();
      if (typeof layer.opacity === 'number') {
        ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity));
      }
      ctx.drawImage(paintCanvas, layer.x, layer.y);
      ctx.restore();
    } else if (layer.type === 'ai-garment' && layer.photoProjection) {
      if (!offscreenLayerScratchCanvas) {
        offscreenLayerScratchCanvas = document.createElement('canvas');
        offscreenLayerScratchCanvas.width = TEMPLATE_WIDTH;
        offscreenLayerScratchCanvas.height = TEMPLATE_HEIGHT;
      }
      const lCtx = offscreenLayerScratchCanvas.getContext('2d');
      if (lCtx) {
        lCtx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
        drawPhotoProjectionForData(lCtx, state, layer.photoProjection, loadedDecalImages);
        if (eraserMaskCanvas) {
          lCtx.save();
          lCtx.globalCompositeOperation = 'destination-out';
          lCtx.drawImage(eraserMaskCanvas, 0, 0);
          lCtx.restore();
        }
        ctx.save();
        if (typeof layer.opacity === 'number') {
          ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity));
        }
        if (hasFilter) {
          ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%) hue-rotate(${adj.hueRotate}deg)`;
        }
        ctx.drawImage(offscreenLayerScratchCanvas, layer.x, layer.y);
        ctx.restore();
      }
    } else {
      drawDecal(ctx, layer, loadedDecalImages);
    }
  }

  // Layer 3B: Apply neck, sleeve, crop, and shorts transparent cutouts in the image itself
  applyCutPresetAlphaMasks(ctx, state);

  ctx.restore();

  // Layer 4: Official Extracted Roblox Template Overlay (Editor guide only, never exported)
  if (includeTemplateOverlay && state.showTemplateOverlay && templateImg && templateImg.complete) {
    ctx.save();
    ctx.globalAlpha = state.templateOverlayOpacity;
    ctx.drawImage(templateImg, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    ctx.restore();
  }
}

/**
 * Smart Eraser: samples the color at (startX, startY) on sampleCanvas and erases matching pixels
 * within tolerance either in a local brush circle ('brush' mode) or contiguous flood ('wand' mode),
 * writing transparency to paintCanvas and punching out all underlying fabric/photo layers via maskCanvas.
 */
export function applySmartEraserAt(params: {
  sampleCanvas: HTMLCanvasElement;
  paintCanvas: HTMLCanvasElement;
  maskCanvas: HTMLCanvasElement;
  startX: number;
  startY: number;
  tolerance: number;
  mode: 'brush' | 'wand';
  brushRadius: number;
  targetColor?: [number, number, number];
  paintOffsetX?: number;
  paintOffsetY?: number;
}): [number, number, number] | null {
  const {
    sampleCanvas,
    paintCanvas,
    maskCanvas,
    startX,
    startY,
    tolerance,
    mode,
    brushRadius,
    paintOffsetX = 0,
    paintOffsetY = 0,
  } = params;

  const region = ROBLOX_UV_REGIONS.find(
    (r) => startX >= r.x && startX < r.x + r.w && startY >= r.y && startY < r.y + r.h,
  );
  if (!region) return null;

  const sCtx = sampleCanvas.getContext('2d');
  const pCtx = paintCanvas.getContext('2d');
  const mCtx = maskCanvas.getContext('2d');
  if (!sCtx || !pCtx || !mCtx) return null;

  const sampleData = sCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT).data;
  const seedOff = (startY * TEMPLATE_WIDTH + startX) * 4;
  if (sampleData[seedOff + 3] < 8) return null;

  const refR = params.targetColor ? params.targetColor[0] : sampleData[seedOff];
  const refG = params.targetColor ? params.targetColor[1] : sampleData[seedOff + 1];
  const refB = params.targetColor ? params.targetColor[2] : sampleData[seedOff + 2];

  const pImg = pCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  const mImg = mCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  const pData = pImg.data;
  const mData = mImg.data;

  const clearPaintPixelAt = (x: number, y: number) => {
    const px = Math.round(x - paintOffsetX);
    const py = Math.round(y - paintOffsetY);
    if (px >= 0 && px < TEMPLATE_WIDTH && py >= 0 && py < TEMPLATE_HEIGHT) {
      pData[(py * TEMPLATE_WIDTH + px) * 4 + 3] = 0;
    }
  };

  const matches = (x: number, y: number) => {
    const off = (y * TEMPLATE_WIDTH + x) * 4;
    if (sampleData[off + 3] < 10) return false;
    const dr = sampleData[off] - refR;
    const dg = sampleData[off + 1] - refG;
    const db = sampleData[off + 2] - refB;
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tolerance;
  };

  if (mode === 'brush') {
    const rad = Math.max(2, Math.round(brushRadius));
    const x0 = Math.max(region.x, startX - rad);
    const x1 = Math.min(region.x + region.w - 1, startX + rad);
    const y0 = Math.max(region.y, startY - rad);
    const y1 = Math.min(region.y + region.h - 1, startY + rad);
    const radSq = rad * rad;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - startX;
        const dy = y - startY;
        if (dx * dx + dy * dy > radSq) continue;
        if (matches(x, y)) {
          const off = (y * TEMPLATE_WIDTH + x) * 4;
          clearPaintPixelAt(x, y);
          mData[off] = 0;
          mData[off + 1] = 0;
          mData[off + 2] = 0;
          mData[off + 3] = 255;
        }
      }
    }
  } else {
    // Contiguous Magic Wand flood erase bounded strictly inside the clicked UV region
    const total = TEMPLATE_WIDTH * TEMPLATE_HEIGHT;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(region.w * region.h + 16);
    let head = 0;
    let tail = 0;

    const pushIfMatch = (x: number, y: number) => {
      if (x < region.x || x >= region.x + region.w || y < region.y || y >= region.y + region.h) {
        return;
      }
      const idx = y * TEMPLATE_WIDTH + x;
      if (visited[idx]) return;
      visited[idx] = 1;
      if (matches(x, y)) {
        queue[tail++] = idx;
      }
    };

    pushIfMatch(startX, startY);
    while (head < tail) {
      const curr = queue[head++];
      const cx = curr % TEMPLATE_WIDTH;
      const cy = Math.floor(curr / TEMPLATE_WIDTH);
      const off = curr * 4;
      clearPaintPixelAt(cx, cy);
      mData[off] = 0;
      mData[off + 1] = 0;
      mData[off + 2] = 0;
      mData[off + 3] = 255;

      pushIfMatch(cx + 1, cy);
      pushIfMatch(cx - 1, cy);
      pushIfMatch(cx, cy + 1);
      pushIfMatch(cx, cy - 1);
    }
  }

  pCtx.putImageData(pImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  return [refR, refG, refB];
}

/**
 * Contiguous Paint Bucket Fill bounded cleanly inside the clicked Roblox UV cut region.
 */
export function applyBucketFillAt(params: {
  sampleCanvas: HTMLCanvasElement;
  paintCanvas: HTMLCanvasElement;
  maskCanvas: HTMLCanvasElement;
  startX: number;
  startY: number;
  fillHex: string;
  tolerance: number;
  paintOffsetX?: number;
  paintOffsetY?: number;
}): boolean {
  const {
    sampleCanvas,
    paintCanvas,
    maskCanvas,
    startX,
    startY,
    fillHex,
    tolerance,
    paintOffsetX = 0,
    paintOffsetY = 0,
  } = params;
  const region = ROBLOX_UV_REGIONS.find(
    (r) => startX >= r.x && startX < r.x + r.w && startY >= r.y && startY < r.y + r.h,
  );
  if (!region) return false;

  const sCtx = sampleCanvas.getContext('2d');
  const pCtx = paintCanvas.getContext('2d');
  const mCtx = maskCanvas.getContext('2d');
  if (!sCtx || !pCtx || !mCtx) return false;

  const sampleData = sCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT).data;
  const seedOff = (startY * TEMPLATE_WIDTH + startX) * 4;
  const seedR = sampleData[seedOff];
  const seedG = sampleData[seedOff + 1];
  const seedB = sampleData[seedOff + 2];
  const seedA = sampleData[seedOff + 3];
  const [fillR, fillG, fillB] = hexToRgb(fillHex);

  const pImg = pCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  const mImg = mCtx.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  const pData = pImg.data;
  const mData = mImg.data;

  const visited = new Uint8Array(TEMPLATE_WIDTH * TEMPLATE_HEIGHT);
  const queue = new Int32Array(region.w * region.h + 16);
  let head = 0;
  let tail = 0;

  const matches = (x: number, y: number) => {
    const off = (y * TEMPLATE_WIDTH + x) * 4;
    if (seedA < 15) {
      return sampleData[off + 3] < 25;
    }
    if (sampleData[off + 3] < 15) return false;
    const dr = sampleData[off] - seedR;
    const dg = sampleData[off + 1] - seedG;
    const db = sampleData[off + 2] - seedB;
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tolerance;
  };

  const pushIfMatch = (x: number, y: number) => {
    if (x < region.x || x >= region.x + region.w || y < region.y || y >= region.y + region.h) {
      return;
    }
    const idx = y * TEMPLATE_WIDTH + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (matches(x, y)) queue[tail++] = idx;
  };

  pushIfMatch(startX, startY);
  if (tail === 0) return false;

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % TEMPLATE_WIDTH;
    const cy = Math.floor(curr / TEMPLATE_WIDTH);
    const off = curr * 4;
    const px = Math.round(cx - paintOffsetX);
    const py = Math.round(cy - paintOffsetY);
    if (px >= 0 && px < TEMPLATE_WIDTH && py >= 0 && py < TEMPLATE_HEIGHT) {
      const pOff = (py * TEMPLATE_WIDTH + px) * 4;
      pData[pOff] = fillR;
      pData[pOff + 1] = fillG;
      pData[pOff + 2] = fillB;
      pData[pOff + 3] = 255;
    }
    mData[off + 3] = 0; // Restore opacity under filled area

    pushIfMatch(cx + 1, cy);
    pushIfMatch(cx - 1, cy);
    pushIfMatch(cx, cy + 1);
    pushIfMatch(cx, cy - 1);
  }

  pCtx.putImageData(pImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  return true;
}

export interface AvatarClothingRenderOptions {
  wearShirt?: boolean;
  wearPants?: boolean;
}

export interface AvatarCompositeResult {
  torsoLimbArmCanvas: HTMLCanvasElement;
  legCanvas: HTMLCanvasElement;
  diagnostics: {
    shirtRendered: boolean;
    pantsRendered: boolean;
    shirtHasTorso: boolean;
    pantsHasTorso: boolean;
  };
}

/**
 * Counts opaque pixels inside a body group's UV boxes to detect whether a garment
 * actually has clothing on the torso or limbs instead of blank transparency.
 */
export function hasOpaqueClothingPixels(canvas: HTMLCanvasElement, group: BodyGroupId): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const regions = ROBLOX_UV_REGIONS.filter((r) => r.group === group);
  let opaqueCount = 0;

  for (const r of regions) {
    const data = ctx.getImageData(r.x, r.y, r.w, r.h).data;
    // Sample every 2nd pixel for sub-millisecond performance
    for (let i = 3; i < data.length; i += 8) {
      if (data[i] > 18) {
        opaqueCount += 1;
        if (opaqueCount >= 10) return true;
      }
    }
  }
  return false;
}

/**
 * Draws Roblox-accurate minimal family-friendly modesty trunks at the pelvis/upper thigh crease
 * ONLY when no pants cover the torso/pelvis (never renders automatic trousers/cargo pants).
 */
function drawRobloxModestyTrunksOnTorso(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = '#1E293B';
  for (const r of ROBLOX_UV_REGIONS) {
    if (r.group !== 'torso') continue;
    if (r.face === 'DOWN') {
      ctx.fillRect(r.x, r.y, r.w, r.h);
    } else if (r.face !== 'UP') {
      // Bottom 20px hip band on torso Front/Back/Left/Right
      ctx.fillRect(r.x, r.y + r.h - 20, r.w, 20);
      ctx.fillStyle = '#334155';
      ctx.fillRect(r.x, r.y + r.h - 20, r.w, 3);
      ctx.fillStyle = '#1E293B';
    }
  }
  ctx.restore();
}

function drawRobloxModestyTrunksOnLegs(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = '#1E293B';
  for (const r of ROBLOX_UV_REGIONS) {
    if (r.group !== 'rightLimb' && r.group !== 'leftLimb') continue;
    if (r.face === 'UP') {
      ctx.fillRect(r.x, r.y, r.w, r.h);
    } else if (r.face !== 'DOWN') {
      // Minimal 20px upper-thigh trunks hem, leaving knees/calves/feet bare skin
      ctx.fillRect(r.x, r.y, r.w, 20);
    }
  }
  ctx.restore();
}

/**
 * Composites skin tone + optional pants + optional shirt onto 585x559 textures for 3D avatar rendering.
 * Matches Roblox accuracy: never renders automatic shirts or pants when disabled or when the torso itself
 * has no clothing pixels, using only bare skin + minimal family-friendly modesty trunks on bare lower bodies.
 */
export function buildAvatarCompositeTextures(
  skinHex: string,
  shirtCanvas: HTMLCanvasElement,
  pantsCanvas: HTMLCanvasElement,
  options: AvatarClothingRenderOptions = {},
): AvatarCompositeResult {
  const shirtHasTorso = hasOpaqueClothingPixels(shirtCanvas, 'torso');
  const shirtHasArms =
    hasOpaqueClothingPixels(shirtCanvas, 'rightLimb') ||
    hasOpaqueClothingPixels(shirtCanvas, 'leftLimb');
  const pantsHasTorso = hasOpaqueClothingPixels(pantsCanvas, 'torso');
  const pantsHasLegs =
    hasOpaqueClothingPixels(pantsCanvas, 'rightLimb') ||
    hasOpaqueClothingPixels(pantsCanvas, 'leftLimb');

  // Smarter Roblox-accurate rules:
  // 1) If shirt is disabled or the torso itself has nothing, do NOT render a shirt onto torso/avatar.
  const shouldRenderShirt = options.wearShirt !== false && shirtHasTorso;
  // 2) If pants are disabled or torso has nothing, do NOT automatically render pants.
  const shouldRenderPants = options.wearPants !== false && pantsHasTorso;

  const armTorso = document.createElement('canvas');
  armTorso.width = TEMPLATE_WIDTH;
  armTorso.height = TEMPLATE_HEIGHT;
  const ctx1 = armTorso.getContext('2d');
  if (ctx1) {
    ctx1.fillStyle = skinHex;
    ctx1.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

    if (shouldRenderPants) {
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'torso') {
          ctx1.drawImage(pantsCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        }
      }
    } else {
      // Keep lower torso family-friendly without forcing full trousers
      drawRobloxModestyTrunksOnTorso(ctx1);
    }

    if (shouldRenderShirt) {
      ctx1.drawImage(shirtCanvas, 0, 0);
    } else if (options.wearShirt !== false && shirtHasArms && !shirtHasTorso) {
      // Torso has no shirt pixels: keep torso bare (no automatic shirt) while preserving explicit arm accessories if any
      for (const r of ROBLOX_UV_REGIONS) {
        if (r.group === 'rightLimb' || r.group === 'leftLimb') {
          ctx1.drawImage(shirtCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        }
      }
    }
  }

  const legs = document.createElement('canvas');
  legs.width = TEMPLATE_WIDTH;
  legs.height = TEMPLATE_HEIGHT;
  const ctx2 = legs.getContext('2d');
  if (ctx2) {
    ctx2.fillStyle = skinHex;
    ctx2.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

    if (shouldRenderPants) {
      ctx2.drawImage(pantsCanvas, 0, 0);
    } else {
      // Keep lower body family-friendly with minimal Roblox modesty trunks; no automatic pants
      drawRobloxModestyTrunksOnLegs(ctx2);
      if (options.wearPants !== false && pantsHasLegs && !pantsHasTorso) {
        // Legs explicitly have socks/footwear without pants torso: draw legs cleanly over bare skin + modesty trunks
        ctx2.drawImage(pantsCanvas, 0, 0);
      }
    }
  }

  return {
    torsoLimbArmCanvas: armTorso,
    legCanvas: legs,
    diagnostics: {
      shirtRendered: shouldRenderShirt,
      pantsRendered: shouldRenderPants,
      shirtHasTorso,
      pantsHasTorso,
    },
  };
}

/**
 * Exports the final 585x559 clothing PNG masked directly with the bundled Roblox template image:
 * punches out the 18 UV slots from the template image so outer framing/labels/guides remain
 * outside the garment cuts while preserving exact interior transparency (neck, sleeves, shorts, crops).
 */
export function buildTemplateMaskedExportCanvas(
  cleanCanvas: HTMLCanvasElement,
  templateImg: HTMLImageElement | null,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = TEMPLATE_WIDTH;
  out.height = TEMPLATE_HEIGHT;
  const ctx = out.getContext('2d');
  if (!ctx) return cleanCanvas;

  if (templateImg && templateImg.complete && templateImg.naturalWidth > 0) {
    // 1. Place the template image as the base layout/mask frame
    ctx.drawImage(templateImg, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    // 2. Cut out the 18 colored UV boxes cleanly so garment cutouts stay transparent for avatar skin
    for (const r of ROBLOX_UV_REGIONS) {
      ctx.clearRect(r.x, r.y, r.w, r.h);
    }
  }

  // 3. Draw the clean clothing artwork strictly inside the 18 UV template windows
  ctx.save();
  ctx.beginPath();
  for (const r of ROBLOX_UV_REGIONS) {
    ctx.rect(r.x, r.y, r.w, r.h);
  }
  ctx.clip();
  ctx.drawImage(cleanCanvas, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  ctx.restore();

  return out;
}

