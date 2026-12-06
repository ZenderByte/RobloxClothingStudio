import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  ROBLOX_UV_REGIONS,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  type TrackedRobloxAsset,
} from '../types/roblox';

export type AvatarRigMode = 'R6' | 'R15';
export type AvatarPoseMode = 'idle' | 'walk' | 'tpose' | 'wave';

export interface LiveRenderStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

interface Roblox3DAssetViewportProps {
  mode: 'avatar' | 'asset-inspector';
  torsoArmCanvas?: HTMLCanvasElement | null;
  legCanvas?: HTMLCanvasElement | null;
  textureVersion?: number;
  skinColor?: string;
  onSkinColorChange?: (hex: string) => void;
  selectedAsset?: TrackedRobloxAsset | null;
  onLiveStats?: (stats: LiveRenderStats) => void;
  className?: string;
}

const SKIN_PRESETS = [
  { id: 'warm', label: 'Warm Tan', hex: '#E0AC69' },
  { id: 'ivory', label: 'Ivory', hex: '#F1C27D' },
  { id: 'peach', label: 'Light Peach', hex: '#FFDBAC' },
  { id: 'amber', label: 'Medium Brown', hex: '#C68642' },
  { id: 'espresso', label: 'Deep Brown', hex: '#8D5524' },
  { id: 'classic-yellow', label: 'Classic Noob', hex: '#F5CD30' },
];

/**
 * Remaps BoxGeometry UVs on all 6 faces (+X, -X, +Y, -Y, +Z, -Z)
 * to exact Roblox 585x559 UV cut coordinates.
 */
function applyRobloxBoxUVs(
  geometry: THREE.BoxGeometry,
  faces: {
    px: string; // +X (Avatar Left / Viewer Right)
    nx: string; // -X (Avatar Right / Viewer Left)
    py: string; // +Y (Top)
    ny: string; // -Y (Bottom)
    pz: string; // +Z (Front)
    nz: string; // -Z (Back)
  },
) {
  const uvAttr = geometry.attributes.uv as THREE.BufferAttribute;
  const regionMap = new Map(ROBLOX_UV_REGIONS.map((r) => [r.id, r]));

  const faceOrder = [faces.px, faces.nx, faces.py, faces.ny, faces.pz, faces.nz];

  faceOrder.forEach((regionId, faceIndex) => {
    const r = regionMap.get(regionId);
    if (!r) return;
    // Leave 0.5px inset to prevent bilinear edge bleed from neighboring cuts
    const u0 = (r.x + 0.5) / TEMPLATE_WIDTH;
    const u1 = (r.x + r.w - 0.5) / TEMPLATE_WIDTH;
    const v1 = 1 - (r.y + 0.5) / TEMPLATE_HEIGHT;
    const v0 = 1 - (r.y + r.h - 0.5) / TEMPLATE_HEIGHT;

    const baseVertex = faceIndex * 4;
    // BoxGeometry vertex order per face: TL(0), TR(1), BL(2), BR(3)
    uvAttr.setXY(baseVertex + 0, u0, v1);
    uvAttr.setXY(baseVertex + 1, u1, v1);
    uvAttr.setXY(baseVertex + 2, u0, v0);
    uvAttr.setXY(baseVertex + 3, u1, v0);
  });

  uvAttr.needsUpdate = true;
}

function createRobloxHeadTexture(skinHex: string, anisotropy = 1): THREE.CanvasTexture {
  // Circumference (2 * pi * 0.58 = 3.644) vs height (1.08) has a ~3.374:1 aspect ratio
  const width = 864;
  const height = 256;
  const cx = width / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, width, height);

    // Classic minimal studio eyes centered on front arc (u = 0.5)
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(cx - 36, 104, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 36, 104, 11, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Specular eye highlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 33, 97, 3.5, 0, Math.PI * 2);
    ctx.arc(cx + 39, 97, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Classic balanced Roblox smile
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, 134, 30, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(canvas);
}

function buildCompositeAssetMesh(asset: TrackedRobloxAsset): THREE.Group {
  const group = new THREE.Group();
  const primaryMat = new THREE.MeshStandardMaterial({
    color: asset.primaryColor,
    roughness: asset.roughness,
    metalness: asset.metalness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: asset.accentColor,
    roughness: Math.max(0.12, asset.roughness - 0.22),
    metalness: Math.min(0.95, asset.metalness + 0.25),
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.75,
    metalness: 0.15,
  });

  if (asset.geometryArchetype === 'helmet') {
    // 6-part Dominus / Helmet rig
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, 1.5), primaryMat);
    hood.position.y = 1.15;
    hood.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.78, 0.65, 6), primaryMat);
    crown.position.y = 2.15;
    crown.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 0.16), darkTrimMat);
    visor.position.set(0, 1.1, 0.72);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 1.56), accentMat);
    crest.position.set(0, 1.75, 0);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 0.85), accentMat);
    wingL.position.set(0.86, 1.25, -0.1);
    wingL.rotation.z = -0.18;
    const wingR = wingL.clone();
    wingR.position.x = -0.86;
    wingR.rotation.z = 0.18;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.18, 24), darkTrimMat);
    pedestal.position.y = 0.09;
    pedestal.receiveShadow = true;
    group.add(pedestal, hood, crown, visor, crest, wingL, wingR);
  } else if (asset.geometryArchetype === 'backpack') {
    // 7-part Exo-Rig Backpack
    const shell = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.85, 0.75), primaryMat);
    shell.position.y = 1.25;
    shell.castShadow = true;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 16), accentMat);
    core.position.set(0, 1.28, 0.35);
    const thrusterL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.85, 12), darkTrimMat);
    thrusterL.position.set(-0.56, 0.95, 0.32);
    const thrusterR = thrusterL.clone();
    thrusterR.position.x = 0.56;
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.55), accentMat);
    finL.position.set(-0.82, 1.45, 0);
    finL.rotation.z = 0.22;
    const finR = finL.clone();
    finR.position.x = 0.82;
    finR.rotation.z = -0.22;
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, 0.85), darkTrimMat);
    brace.position.y = 1.9;
    group.add(shell, core, thrusterL, thrusterR, finL, finR, brace);
  } else if (asset.geometryArchetype === 'sword') {
    // 6-part Plasma Greatsword standing angled on display base
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.16, 24), darkTrimMat);
    stand.position.y = 0.08;
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, 0.2, 0);
    swordGroup.rotation.z = -0.22;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), accentMat);
    pommel.position.y = 0.2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.75, 12), darkTrimMat);
    grip.position.y = 0.65;
    const crossguard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.26), accentMat);
    crossguard.position.y = 1.05;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 0.08), primaryMat);
    blade.position.y = 2.2;
    blade.castShadow = true;
    const edgeCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.11), accentMat);
    edgeCore.position.y = 2.15;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 4), primaryMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 3.5;
    swordGroup.add(pommel, grip, crossguard, blade, edgeCore, tip);
    group.add(stand, swordGroup);
  } else if (asset.geometryArchetype === 'crate') {
    // 6-part Industrial Cargo Crate
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), primaryMat);
    body.position.y = 0.85;
    body.castShadow = true;
    body.receiveShadow = true;
    const frameH = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 1.82), darkTrimMat);
    frameH.position.y = 1.62;
    const frameB = frameH.clone();
    frameB.position.y = 0.11;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.24, 1.74), accentMat);
    stripe.position.y = 0.85;
    const latchF = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.1), accentMat);
    latchF.position.set(0, 1.25, 0.86);
    const latchB = latchF.clone();
    latchB.position.z = -0.86;
    group.add(body, frameH, frameB, stripe, latchF, latchB);
  } else {
    // Layered Jacket / Cage Display Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.85, 0.85), primaryMat);
    torso.position.y = 1.25;
    torso.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 8, 20), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.2;
    const sleeveL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.65, 0.78), primaryMat);
    sleeveL.position.set(1.22, 1.25, 0);
    sleeveL.rotation.z = -0.1;
    const sleeveR = sleeveL.clone();
    sleeveR.position.x = -1.22;
    sleeveR.rotation.z = 0.1;
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.75, 0.88), accentMat);
    zipper.position.y = 1.24;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.22, 20), darkTrimMat);
    stand.position.y = 0.11;
    group.add(stand, torso, collar, sleeveL, sleeveR, zipper);
  }

  return group;
}

export const Roblox3DAssetViewport: React.FC<Roblox3DAssetViewportProps> = ({
  mode,
  torsoArmCanvas,
  legCanvas,
  textureVersion = 0,
  skinColor: externalSkinColor,
  onSkinColorChange,
  selectedAsset,
  onLiveStats,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [rigMode, setRigMode] = useState<AvatarRigMode>('R15');
  const [poseMode, setPoseMode] = useState<AvatarPoseMode>('idle');
  const [skinHex, setSkinHex] = useState<string>(externalSkinColor || '#E0AC69');
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const rigModeRef = useRef<AvatarRigMode>(rigMode);
  const poseModeRef = useRef<AvatarPoseMode>(poseMode);
  const onLiveStatsRef = useRef(onLiveStats);
  const resetCameraFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    rigModeRef.current = rigMode;
  }, [rigMode]);

  useEffect(() => {
    poseModeRef.current = poseMode;
  }, [poseMode]);

  useEffect(() => {
    onLiveStatsRef.current = onLiveStats;
  }, [onLiveStats]);

  useEffect(() => {
    if (externalSkinColor) setSkinHex(externalSkinColor);
  }, [externalSkinColor]);

  // Refs to live Three.js materials & groups for zero-teardown updates
  const sceneObjectsRef = useRef<{
    torsoArmTex: THREE.CanvasTexture | null;
    legTex: THREE.CanvasTexture | null;
    headMat: THREE.MeshStandardMaterial | null;
    headCapMat: THREE.MeshStandardMaterial | null;
    torsoArmMat: THREE.MeshStandardMaterial | null;
    legMat: THREE.MeshStandardMaterial | null;
    avatarGroup: THREE.Group | null;
    assetGroup: THREE.Group | null;
    scene: THREE.Scene | null;
    maxAnisotropy: number;
  }>({
    torsoArmTex: null,
    legTex: null,
    headMat: null,
    headCapMat: null,
    torsoArmMat: null,
    legMat: null,
    avatarGroup: null,
    assetGroup: null,
    scene: null,
    maxAnisotropy: 1,
  });

  // Update clothing canvas textures dynamically without recreating WebGL context
  useEffect(() => {
    const refs = sceneObjectsRef.current;
    if (torsoArmCanvas && refs.torsoArmMat) {
      if (refs.torsoArmTex) refs.torsoArmTex.dispose();
      const tex = new THREE.CanvasTexture(torsoArmCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.anisotropy = refs.maxAnisotropy;
      tex.needsUpdate = true;
      refs.torsoArmTex = tex;
      refs.torsoArmMat.map = tex;
      refs.torsoArmMat.needsUpdate = true;
    }
    if (legCanvas && refs.legMat) {
      if (refs.legTex) refs.legTex.dispose();
      const tex = new THREE.CanvasTexture(legCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.anisotropy = refs.maxAnisotropy;
      tex.needsUpdate = true;
      refs.legTex = tex;
      refs.legMat.map = tex;
      refs.legMat.needsUpdate = true;
    }
  }, [torsoArmCanvas, legCanvas, textureVersion]);

  // Update head skin texture when skinHex changes
  useEffect(() => {
    const refs = sceneObjectsRef.current;
    if (refs.headMat) {
      const oldMap = refs.headMat.map;
      const newMap = createRobloxHeadTexture(skinHex, refs.maxAnisotropy);
      refs.headMat.map = newMap;
      refs.headMat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
    if (refs.headCapMat) {
      refs.headCapMat.color.set(skinHex);
      refs.headCapMat.needsUpdate = true;
    }
  }, [skinHex]);

  // Swap inspector 3D asset mesh when selectedAsset changes
  useEffect(() => {
    const refs = sceneObjectsRef.current;
    if (!refs.scene || !refs.assetGroup) return;

    // Clear previous asset children
    while (refs.assetGroup.children.length > 0) {
      const child = refs.assetGroup.children[0];
      refs.assetGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }

    const showAvatar =
      mode === 'avatar' ||
      !selectedAsset ||
      selectedAsset.category === 'Classic Shirt' ||
      selectedAsset.category === 'Classic Pants' ||
      selectedAsset.category === 'Avatar Bundle';

    if (refs.avatarGroup) {
      refs.avatarGroup.visible = showAvatar;
    }
    refs.assetGroup.visible = !showAvatar;

    if (!showAvatar && selectedAsset) {
      const meshGroup = buildCompositeAssetMesh(selectedAsset);
      refs.assetGroup.add(meshGroup);
    }
  }, [mode, selectedAsset]);

  // Initialize Three.js WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL context could not be initialized in this browser environment.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context paused. Restoring viewport...');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E1420');
    scene.fog = new THREE.FogExp2('#0E1420', 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(3.2, 3.8, 6.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 2.3, 0);
    controls.minDistance = 2.5;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.52;

    resetCameraFnRef.current = () => {
      camera.position.set(3.2, 3.8, 6.8);
      controls.target.set(0, 2.3, 0);
      controls.update();
    };

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.75);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.78);
    rimLight.position.set(-4, 4, -5);
    scene.add(rimLight);

    // Studio Ground + Grid + Contact Shadow
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0B101A',
      roughness: 0.88,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, 0x334155, 0x1e293b);
    grid.position.y = 0.005;
    scene.add(grid);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    scene.add(contactShadow);

    // Build Roblox Avatar Rig with exact 585x559 UV coordinates
    const avatarGroup = new THREE.Group();

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const torsoArmMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.04,
    });
    const headMat = new THREE.MeshStandardMaterial({
      map: createRobloxHeadTexture(skinHex, maxAnisotropy),
      roughness: 0.55,
      metalness: 0.02,
    });
    const headCapMat = new THREE.MeshStandardMaterial({
      color: skinHex,
      roughness: 0.55,
      metalness: 0.02,
    });

    if (torsoArmCanvas) {
      const tex = new THREE.CanvasTexture(torsoArmCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.anisotropy = maxAnisotropy;
      tex.needsUpdate = true;
      torsoArmMat.map = tex;
      sceneObjectsRef.current.torsoArmTex = tex;
    }
    if (legCanvas) {
      const tex = new THREE.CanvasTexture(legCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.anisotropy = maxAnisotropy;
      tex.needsUpdate = true;
      legMat.map = tex;
      sceneObjectsRef.current.legTex = tex;
    }

    // Torso (2 x 2 x 1)
    const torsoGeo = new THREE.BoxGeometry(2, 2, 1);
    applyRobloxBoxUVs(torsoGeo, {
      px: 'torso-right',
      nx: 'torso-left',
      py: 'torso-up',
      ny: 'torso-down',
      pz: 'torso-front',
      nz: 'torso-back',
    });
    const torsoMesh = new THREE.Mesh(torsoGeo, torsoArmMat);
    torsoMesh.position.set(0, 3.0, 0);
    torsoMesh.castShadow = true;

    // Head: separate side face material & solid skin cap materials so no face renders on top/bottom caps
    const headMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.08, 32),
      [headMat, headCapMat, headCapMat],
    );
    headMesh.rotation.y = Math.PI;
    headMesh.position.set(0, 4.58, 0);
    headMesh.castShadow = true;

    // Right Arm (Viewer's Left, x = -1.52, pivot at shoulder y = 3.95)
    const rArmPivot = new THREE.Group();
    rArmPivot.position.set(-1.54, 3.95, 0);
    const rArmGeo = new THREE.BoxGeometry(1, 2, 1);
    applyRobloxBoxUVs(rArmGeo, {
      px: 'rlimb-left',
      nx: 'rlimb-right',
      py: 'rlimb-up',
      ny: 'rlimb-down',
      pz: 'rlimb-front',
      nz: 'rlimb-back',
    });
    const rArmMesh = new THREE.Mesh(rArmGeo, torsoArmMat);
    rArmMesh.position.set(0, -0.95, 0);
    rArmMesh.castShadow = true;
    rArmPivot.add(rArmMesh);

    // Left Arm (Viewer's Right, x = +1.52, pivot at shoulder y = 3.95)
    const lArmPivot = new THREE.Group();
    lArmPivot.position.set(1.54, 3.95, 0);
    const lArmGeo = new THREE.BoxGeometry(1, 2, 1);
    applyRobloxBoxUVs(lArmGeo, {
      px: 'llimb-left',
      nx: 'llimb-right',
      py: 'llimb-up',
      ny: 'llimb-down',
      pz: 'llimb-front',
      nz: 'llimb-back',
    });
    const lArmMesh = new THREE.Mesh(lArmGeo, torsoArmMat);
    lArmMesh.position.set(0, -0.95, 0);
    lArmMesh.castShadow = true;
    lArmPivot.add(lArmMesh);

    // Right Leg (Viewer's Left, x = -0.52, pivot at hip y = 2.0)
    const rLegPivot = new THREE.Group();
    rLegPivot.position.set(-0.52, 2.0, 0);
    const rLegGeo = new THREE.BoxGeometry(1, 2, 1);
    applyRobloxBoxUVs(rLegGeo, {
      px: 'rlimb-left',
      nx: 'rlimb-right',
      py: 'rlimb-up',
      ny: 'rlimb-down',
      pz: 'rlimb-front',
      nz: 'rlimb-back',
    });
    const rLegMesh = new THREE.Mesh(rLegGeo, legMat);
    rLegMesh.position.set(0, -1.0, 0);
    rLegMesh.castShadow = true;
    rLegPivot.add(rLegMesh);

    // Left Leg (Viewer's Right, x = +0.52, pivot at hip y = 2.0)
    const lLegPivot = new THREE.Group();
    lLegPivot.position.set(0.52, 2.0, 0);
    const lLegGeo = new THREE.BoxGeometry(1, 2, 1);
    applyRobloxBoxUVs(lLegGeo, {
      px: 'llimb-left',
      nx: 'llimb-right',
      py: 'llimb-up',
      ny: 'llimb-down',
      pz: 'llimb-front',
      nz: 'llimb-back',
    });
    const lLegMesh = new THREE.Mesh(lLegGeo, legMat);
    lLegMesh.position.set(0, -1.0, 0);
    lLegMesh.castShadow = true;
    lLegPivot.add(lLegMesh);

    avatarGroup.add(torsoMesh, headMesh, rArmPivot, lArmPivot, rLegPivot, lLegPivot);
    scene.add(avatarGroup);

    const assetGroup = new THREE.Group();
    assetGroup.visible = false;
    scene.add(assetGroup);

    sceneObjectsRef.current = {
      ...sceneObjectsRef.current,
      headMat,
      headCapMat,
      torsoArmMat,
      legMat,
      avatarGroup,
      assetGroup,
      scene,
      maxAnisotropy,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let framesSinceLastReport = 0;
    let accumDelta = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Update Rig Mode proportions (R15 adds subtle articulated spacing & shoulder posture)
      const isR15 = rigModeRef.current === 'R15';
      const targetArmX = isR15 ? 1.56 : 1.51;
      const targetLegX = isR15 ? 0.54 : 0.5;
      lArmPivot.position.x = THREE.MathUtils.damp(lArmPivot.position.x, targetArmX, 8, delta);
      rArmPivot.position.x = THREE.MathUtils.damp(rArmPivot.position.x, -targetArmX, 8, delta);
      lLegPivot.position.x = THREE.MathUtils.damp(lLegPivot.position.x, targetLegX, 8, delta);
      rLegPivot.position.x = THREE.MathUtils.damp(rLegPivot.position.x, -targetLegX, 8, delta);

      // Pose Kinematics
      const pose = poseModeRef.current;
      let targetRArmX = 0;
      let targetRArmZ = 0;
      let targetLArmX = 0;
      let targetLArmZ = 0;
      let targetRLegX = 0;
      let targetLLegX = 0;
      let targetHeadY = 0;

      if (pose === 'idle') {
        targetRArmX = Math.sin(elapsed * 1.6) * 0.04;
        targetLArmX = -Math.sin(elapsed * 1.6) * 0.04;
        targetRArmZ = isR15 ? -0.05 : 0;
        targetLArmZ = isR15 ? 0.05 : 0;
        targetHeadY = Math.sin(elapsed * 0.7) * 0.08;
      } else if (pose === 'walk') {
        const swing = Math.sin(elapsed * 5.2) * 0.55;
        targetRArmX = swing;
        targetLArmX = -swing;
        targetRLegX = -swing * 0.85;
        targetLLegX = swing * 0.85;
      } else if (pose === 'tpose') {
        targetRArmZ = -Math.PI / 2.2;
        targetLArmZ = Math.PI / 2.2;
      } else if (pose === 'wave') {
        targetLArmZ = 2.4 + Math.sin(elapsed * 6) * 0.25;
        targetRArmZ = -0.06;
      }

      rArmPivot.rotation.x = THREE.MathUtils.damp(rArmPivot.rotation.x, targetRArmX, 10, delta);
      rArmPivot.rotation.z = THREE.MathUtils.damp(rArmPivot.rotation.z, targetRArmZ, 10, delta);
      lArmPivot.rotation.x = THREE.MathUtils.damp(lArmPivot.rotation.x, targetLArmX, 10, delta);
      lArmPivot.rotation.z = THREE.MathUtils.damp(lArmPivot.rotation.z, targetLArmZ, 10, delta);
      rLegPivot.rotation.x = THREE.MathUtils.damp(rLegPivot.rotation.x, targetRLegX, 10, delta);
      lLegPivot.rotation.x = THREE.MathUtils.damp(lLegPivot.rotation.x, targetLLegX, 10, delta);
      headMesh.rotation.y = THREE.MathUtils.damp(headMesh.rotation.y, Math.PI + targetHeadY, 6, delta);

      if (assetGroup.visible) {
        assetGroup.rotation.y += delta * 0.45;
      }

      controls.update();
      renderer.render(scene, camera);

      // Report genuine WebGL telemetry every ~500ms
      framesSinceLastReport += 1;
      accumDelta += delta;
      if (accumDelta >= 0.5 && onLiveStatsRef.current) {
        const fps = Math.round(framesSinceLastReport / accumDelta);
        const frameTimeMs = Number(((accumDelta / framesSinceLastReport) * 1000).toFixed(2));
        onLiveStatsRef.current({
          fps,
          frameTimeMs,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
        });
        framesSinceLastReport = 0;
        accumDelta = 0;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    let resizeRafId = 0;
    let lastW = width;
    let lastH = height;

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed || !container) return;
      const entry = entries[0];
      const targetW = Math.max(1, Math.round(entry?.contentRect.width ?? container.clientWidth));
      const targetH = Math.max(1, Math.round(entry?.contentRect.height ?? container.clientHeight));
      if (targetW === lastW && targetH === lastH) return;

      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        if (disposed || !container) return;
        const w = Math.max(1, Math.round(container.clientWidth));
        const h = Math.max(1, Math.round(container.clientHeight));
        if (w === lastW && h === lastH) return;
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const disposeMat = (m: THREE.Material) => {
            if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          };
          if (Array.isArray(obj.material)) obj.material.forEach(disposeMat);
          else disposeMat(obj.material);
        }
      });

      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className={`relative w-full h-full min-w-0 min-h-0 overflow-hidden rounded-xl border border-slate-800 bg-[#0E1420] ${className}`}>
      <div ref={mountRef} className="absolute inset-0 w-full h-full overflow-hidden" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0E1420]/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-medium text-slate-200">{webglError}</p>
            <p className="text-xs text-slate-400">
              Your 2D 585×559 clothing export remains fully functional.
            </p>
          </div>
        </div>
      )}

      {/* Top-Left minimal viewport indicator */}
      <div className="absolute top-3 left-3 pointer-events-none select-none">
        <div className="bg-[#0B0F17]/90 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300 flex items-center gap-2">
          <span className="font-medium text-slate-100">
            {mode === 'avatar' ? `${rigMode} Avatar Preview` : selectedAsset?.name || '3D Asset Viewport'}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-slate-400">Drag to orbit · Scroll to zoom</span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (solid rgba, zero backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setControlsCollapsed((v) => !v)}
          className="mb-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-[#0B0F17]/95 border border-b-0 border-slate-800 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
        >
          {controlsCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          <span>{controlsCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!controlsCollapsed && (
          <div className="bg-[#0B0F17]/95 border border-slate-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-center gap-3 shadow-xl">
            {/* Rig Selector */}
            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              {(['R15', 'R6'] as AvatarRigMode[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRigMode(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rigMode === r
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Pose Selector */}
            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              {(
                [
                  { id: 'idle', label: 'Idle' },
                  { id: 'walk', label: 'Walk' },
                  { id: 'tpose', label: 'T-Pose' },
                  { id: 'wave', label: 'Wave' },
                ] as Array<{ id: AvatarPoseMode; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPoseMode(p.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    poseMode === p.id
                      ? 'bg-slate-700 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Skin Swatches */}
            <div className="flex items-center gap-1.5" role="group" aria-label="Avatar skin tone">
              {SKIN_PRESETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={s.label}
                  onClick={() => {
                    setSkinHex(s.hex);
                    onSkinColorChange?.(s.hex);
                  }}
                  style={{ backgroundColor: s.hex }}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    skinHex === s.hex ? 'border-white scale-110' : 'border-slate-700 hover:scale-105'
                  }`}
                  aria-label={`Skin tone ${s.label}`}
                />
              ))}
            </div>

            {/* Reset Camera */}
            <button
              type="button"
              onClick={() => resetCameraFnRef.current?.()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Reset 3D camera"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
