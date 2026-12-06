import {
  ROBLOX_UV_REGIONS,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  type AIPhotoProjection,
  type BodyGroupId,
  type ClothingKind,
  type NormalizedCropBox,
  type UVRegion,
} from '../types/roblox';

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

export interface DecalItem {
  id: string;
  type: 'text' | 'stripe' | 'pocket' | 'zipper' | 'drawstrings' | 'badge' | 'image';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  secondaryColor?: string;
  text?: string;
  imageDataUrl?: string;
  visible: boolean;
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
        {
          id: 'decal-chest-badge',
          type: 'badge',
          label: 'Studio Emblem',
          x: 312,
          y: 102,
          width: 28,
          height: 28,
          color: '#60A5FA',
          secondaryColor: '#EFF6FF',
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
          visible: true,
        },
      ],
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
      decals: [],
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
  if (decal.type === 'text' && decal.text) {
    ctx.fillStyle = decal.color;
    const fontSize = Math.max(10, Math.min(34, Math.round(decal.height * 0.75)));
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(decal.text, decal.x + decal.width / 2, decal.y + decal.height / 2, decal.width);
  } else if (decal.type === 'badge') {
    const cx = decal.x + decal.width / 2;
    const cy = decal.y + decal.height / 2;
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
  // Draw collar rim or cuff trims before alpha mask cuts them cleanly
  if (state.showCollar && state.kind === 'shirt') {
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

function drawPhotoProjectionLayer(
  ctx: CanvasRenderingContext2D,
  state: ClothingProjectState,
  loadedDecalImages: Map<string, HTMLImageElement>,
) {
  const proj = state.photoProjection;
  if (!proj || proj.opacity <= 0) return;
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
) {
  targetCanvas.width = TEMPLATE_WIDTH;
  targetCanvas.height = TEMPLATE_HEIGHT;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

  // Build clip path consisting strictly of all 18 official Roblox UV cut rectangles
  ctx.save();
  ctx.beginPath();
  for (const r of ROBLOX_UV_REGIONS) {
    ctx.rect(r.x, r.y, r.w, r.h);
  }
  ctx.clip();

  // Layer 1: Base Fabric per body group
  for (const r of ROBLOX_UV_REGIONS) {
    // Pants only paint waist/lower half of torso by default unless cargo
    if (state.kind === 'pants' && r.group === 'torso') {
      if (r.face === 'UP') continue;
      if (r.face !== 'DOWN') {
        ctx.save();
        ctx.beginPath();
        const topY = state.cutPreset === 'cargo' ? r.y + 44 : r.y + 72;
        ctx.rect(r.x, topY, r.w, r.y + r.h - topY);
        ctx.clip();
        fillPatternRect(ctx, r, state.regions[r.group]);
        ctx.restore();
        continue;
      }
    }
    fillPatternRect(ctx, r, state.regions[r.group]);
  }

  // Layer 1A: AI Tailored Real-Life Photo Projection (mapped per body part)
  drawPhotoProjectionLayer(ctx, state, loadedDecalImages);

  // Layer 1B: Trim accents (collar, cuffs, waistband)
  drawTrimAccents(ctx, state);

  // Layer 1C: User's freehand Brush/Paint layer (composited inside UV cuts)
  if (paintCanvas) {
    ctx.drawImage(paintCanvas, 0, 0);
  }

  // Layer 2: Procedural Fabric Shading & Seams
  for (const r of ROBLOX_UV_REGIONS) {
    if (state.kind === 'pants' && r.group === 'torso' && r.face === 'UP') continue;
    drawShadingLayer(ctx, r, state.shadingStyle, state.shadingOpacity);
  }

  // Layer 3: Graphic Decals (Logos, Text, Pockets, Zippers, Strings)
  for (const decal of state.decals) {
    drawDecal(ctx, decal, loadedDecalImages);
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
 * Composites skin tone + pants + shirt onto a 585x559 canvas for accurate 3D avatar rendering.
 */
export function buildAvatarCompositeTextures(
  skinHex: string,
  shirtCanvas: HTMLCanvasElement,
  pantsCanvas: HTMLCanvasElement,
): { torsoLimbArmCanvas: HTMLCanvasElement; legCanvas: HTMLCanvasElement } {
  const armTorso = document.createElement('canvas');
  armTorso.width = TEMPLATE_WIDTH;
  armTorso.height = TEMPLATE_HEIGHT;
  const ctx1 = armTorso.getContext('2d');
  if (ctx1) {
    ctx1.fillStyle = skinHex;
    ctx1.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    // Draw pants onto torso region first, then shirt over torso & arms
    for (const r of ROBLOX_UV_REGIONS) {
      if (r.group === 'torso') {
        ctx1.drawImage(pantsCanvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
      }
    }
    ctx1.drawImage(shirtCanvas, 0, 0);
  }

  const legs = document.createElement('canvas');
  legs.width = TEMPLATE_WIDTH;
  legs.height = TEMPLATE_HEIGHT;
  const ctx2 = legs.getContext('2d');
  if (ctx2) {
    ctx2.fillStyle = skinHex;
    ctx2.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
    ctx2.drawImage(pantsCanvas, 0, 0);
  }

  return { torsoLimbArmCanvas: armTorso, legCanvas: legs };
}
