export type ClothingKind = 'shirt' | 'pants';

export type BodyGroupId = 'torso' | 'rightLimb' | 'leftLimb';

export type FaceRole = 'UP' | 'DOWN' | 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT';

export interface UVRegion {
  id: string;
  label: string;
  group: BodyGroupId;
  face: FaceRole;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const TEMPLATE_WIDTH = 585;
export const TEMPLATE_HEIGHT = 559;

/**
 * Exact pixel-verified UV cut coordinates from official Roblox
 * Template-Shirts-R15.png & Template-Pants-R15.png (585x559).
 */
export const ROBLOX_UV_REGIONS: UVRegion[] = [
  // Torso
  { id: 'torso-up', label: 'Torso Top', group: 'torso', face: 'UP', x: 231, y: 8, w: 128, h: 64 },
  { id: 'torso-left', label: 'Torso Right Side', group: 'torso', face: 'LEFT', x: 165, y: 74, w: 64, h: 128 },
  { id: 'torso-front', label: 'Torso Front', group: 'torso', face: 'FRONT', x: 231, y: 74, w: 128, h: 128 },
  { id: 'torso-right', label: 'Torso Left Side', group: 'torso', face: 'RIGHT', x: 361, y: 74, w: 64, h: 128 },
  { id: 'torso-back', label: 'Torso Back', group: 'torso', face: 'BACK', x: 427, y: 74, w: 128, h: 128 },
  { id: 'torso-down', label: 'Torso Bottom', group: 'torso', face: 'DOWN', x: 231, y: 204, w: 128, h: 64 },

  // Right Limb (Viewer's left side of template: Right Arm for Shirts / Right Leg for Pants)
  { id: 'rlimb-up', label: 'Right Limb Top', group: 'rightLimb', face: 'UP', x: 217, y: 289, w: 64, h: 64 },
  { id: 'rlimb-left', label: 'Right Limb Inner', group: 'rightLimb', face: 'LEFT', x: 19, y: 355, w: 64, h: 128 },
  { id: 'rlimb-back', label: 'Right Limb Back', group: 'rightLimb', face: 'BACK', x: 85, y: 355, w: 64, h: 128 },
  { id: 'rlimb-right', label: 'Right Limb Outer', group: 'rightLimb', face: 'RIGHT', x: 151, y: 355, w: 64, h: 128 },
  { id: 'rlimb-front', label: 'Right Limb Front', group: 'rightLimb', face: 'FRONT', x: 217, y: 355, w: 64, h: 128 },
  { id: 'rlimb-down', label: 'Right Limb Bottom', group: 'rightLimb', face: 'DOWN', x: 217, y: 485, w: 64, h: 64 },

  // Left Limb (Viewer's right side of template: Left Arm for Shirts / Left Leg for Pants)
  { id: 'llimb-up', label: 'Left Limb Top', group: 'leftLimb', face: 'UP', x: 308, y: 289, w: 64, h: 64 },
  { id: 'llimb-front', label: 'Left Limb Front', group: 'leftLimb', face: 'FRONT', x: 308, y: 355, w: 64, h: 128 },
  { id: 'llimb-left', label: 'Left Limb Outer', group: 'leftLimb', face: 'LEFT', x: 374, y: 355, w: 64, h: 128 },
  { id: 'llimb-back', label: 'Left Limb Back', group: 'leftLimb', face: 'BACK', x: 440, y: 355, w: 64, h: 128 },
  { id: 'llimb-right', label: 'Left Limb Inner', group: 'leftLimb', face: 'RIGHT', x: 506, y: 355, w: 64, h: 128 },
  { id: 'llimb-down', label: 'Left Limb Bottom', group: 'leftLimb', face: 'DOWN', x: 308, y: 485, w: 64, h: 64 },
];

export interface NormalizedCropBox {
  /** Left edge in normalized [0..1] image coordinates */
  sx: number;
  /** Top edge in normalized [0..1] image coordinates */
  sy: number;
  /** Width in normalized [0..1] image coordinates */
  sw: number;
  /** Height in normalized [0..1] image coordinates */
  sh: number;
  /** Optional rotation in degrees (-45..45) to straighten tilted sleeves/legs */
  rotationDeg?: number;
}

export interface AIPhotoProjection {
  imageDataUrl: string;
  opacity: number;
  scaleAdjust: number;
  offsetX: number;
  offsetY: number;
  removeBackground: boolean;
  backgroundHex: string;
  backgroundTolerance: number;
  torsoFront?: NormalizedCropBox;
  torsoBack?: NormalizedCropBox;
  torsoBackUseSwatch: boolean;
  rightLimb?: NormalizedCropBox;
  leftLimb?: NormalizedCropBox;
  waistband?: NormalizedCropBox;
  fabricSwatch: NormalizedCropBox;
  tailoringNotes: string;
}

export interface AITailorResponse {
  detectedKind: ClothingKind;
  itemName: string;
  cutPreset: string;
  shadingStyle: 'none' | 'hoodie' | 'tshirt' | 'denim' | 'athletic';
  primaryColor: string;
  secondaryColor: string;
  sleeveColor: string;
  collarColor: string;
  cuffColor: string;
  removeBackground: boolean;
  backgroundHex: string;
  backgroundTolerance: number;
  torsoFront: NormalizedCropBox;
  torsoBackUseSwatch: boolean;
  torsoBack?: NormalizedCropBox;
  rightLimb?: NormalizedCropBox;
  leftLimb?: NormalizedCropBox;
  waistband?: NormalizedCropBox;
  fabricSwatch: NormalizedCropBox;
  tailoringNotes: string;
}

export interface ExtractedTemplateFile {
  filename: string;
  width: number;
  height: number;
  bytes: number;
  dataUrl: string;
}

export interface ExtractedTemplatesPayload {
  sourceUrl: string;
  extractedAt: string;
  cached: boolean;
  templates: {
    shirt: ExtractedTemplateFile;
    pants: ExtractedTemplateFile;
  };
  uvRegions: UVRegion[];
}

export type RobloxAssetCategory =
  | 'UGC Accessory'
  | 'MeshPart'
  | 'Layered Clothing'
  | 'Classic Shirt'
  | 'Classic Pants'
  | 'Avatar Bundle';

export type AssetBudgetStatus = 'Nominal' | 'Warning' | 'Over-Budget';

export interface TrackedRobloxAsset {
  id: string;
  assetId: number;
  name: string;
  creator: string;
  category: RobloxAssetCategory;
  assetTypeId: number;
  triangles: number;
  vertices: number;
  drawCalls: number;
  textureSize: string;
  vramKb: number;
  lodLevels: number;
  streamingState: 'Streamed' | 'Resident' | 'Queued';
  budgetStatus: AssetBudgetStatus;
  avgFrameImpactMs: number;
  thumbnailUrl?: string;
  robloxUrl: string;
  updatedAt: string;
  geometryArchetype: 'sword' | 'helmet' | 'backpack' | 'jacket' | 'avatar' | 'crate';
  primaryColor: string;
  accentColor: string;
  roughness: number;
  metalness: number;
  isLiveRobloxLookup?: boolean;
}

export interface TelemetrySample {
  timestamp: number;
  label: string;
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  vramMb: number;
  bandwidthMbps: number;
}

export interface ImageAdjustments {
  brightness: number; // 50..150 (100 = normal)
  contrast: number; // 50..150 (100 = normal)
  saturation: number; // 0..200 (100 = normal)
  hueRotate: number; // -180..180 degrees
}
