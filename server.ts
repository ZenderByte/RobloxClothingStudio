import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';
import {
  ROBLOX_UV_REGIONS,
  type ExtractedTemplatesPayload,
  type TrackedRobloxAsset,
  type RobloxAssetCategory,
} from './src/types/roblox.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OFFICIAL_TEMPLATE_ZIP_URL =
  'https://prod.docsiteassets.roblox.com/assets/accessories/classic-clothing/Classic-Clothing-Templates.zip';

interface CachedZipData {
  payload: ExtractedTemplatesPayload;
  shirtPngBuffer: Buffer;
  pantsPngBuffer: Buffer;
}

let cachedTemplates: CachedZipData | null = null;

function parsePngDimensions(buf: Buffer): { width: number; height: number } {
  // Verify PNG signature
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG header');
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function fetchAndExtractTemplates(forceRefresh = false): Promise<CachedZipData> {
  if (cachedTemplates && !forceRefresh) {
    return {
      ...cachedTemplates,
      payload: {
        ...cachedTemplates.payload,
        cached: true,
      },
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  let response: Response;
  try {
    response = await fetch(OFFICIAL_TEMPLATE_ZIP_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ZENDERBYTE-Clothing-Studio/1.0',
      },
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch Roblox templates ZIP: HTTP ${response.status}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const zipBuffer = Buffer.from(arrayBuffer);
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();

  let shirtEntry: AdmZip.IZipEntry | undefined;
  let pantsEntry: AdmZip.IZipEntry | undefined;

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const baseName = path.basename(entry.entryName);
    if (baseName.toLowerCase().includes('shirt') && baseName.toLowerCase().endsWith('.png')) {
      shirtEntry = entry;
    } else if (baseName.toLowerCase().includes('pants') && baseName.toLowerCase().endsWith('.png')) {
      pantsEntry = entry;
    }
  }

  if (!shirtEntry || !pantsEntry) {
    throw new Error('ZIP archive did not contain expected Shirt and Pants template PNG files.');
  }

  const shirtBuf = shirtEntry.getData();
  const pantsBuf = pantsEntry.getData();

  const shirtDims = parsePngDimensions(shirtBuf);
  const pantsDims = parsePngDimensions(pantsBuf);

  const payload: ExtractedTemplatesPayload = {
    sourceUrl: OFFICIAL_TEMPLATE_ZIP_URL,
    extractedAt: new Date().toISOString(),
    cached: false,
    templates: {
      shirt: {
        filename: path.basename(shirtEntry.entryName),
        width: shirtDims.width,
        height: shirtDims.height,
        bytes: shirtBuf.length,
        dataUrl: `data:image/png;base64,${shirtBuf.toString('base64')}`,
      },
      pants: {
        filename: path.basename(pantsEntry.entryName),
        width: pantsDims.width,
        height: pantsDims.height,
        bytes: pantsBuf.length,
        dataUrl: `data:image/png;base64,${pantsBuf.toString('base64')}`,
      },
    },
    uvRegions: ROBLOX_UV_REGIONS,
  };

  cachedTemplates = {
    payload,
    shirtPngBuffer: shirtBuf,
    pantsPngBuffer: pantsBuf,
  };

  return cachedTemplates;
}

function classifyRobloxAssetType(assetTypeId: number): {
  category: RobloxAssetCategory;
  archetype: TrackedRobloxAsset['geometryArchetype'];
  triangles: number;
  drawCalls: number;
  textureSize: string;
  vramKb: number;
} {
  switch (assetTypeId) {
    case 11:
      return {
        category: 'Classic Shirt',
        archetype: 'avatar',
        triangles: 284,
        drawCalls: 2,
        textureSize: '585×559',
        vramKb: 1280,
      };
    case 12:
      return {
        category: 'Classic Pants',
        archetype: 'avatar',
        triangles: 284,
        drawCalls: 2,
        textureSize: '585×559',
        vramKb: 1280,
      };
    case 64:
    case 65:
    case 66:
    case 67:
    case 68:
    case 69:
    case 70:
    case 71:
    case 72:
      return {
        category: 'Layered Clothing',
        archetype: 'jacket',
        triangles: 3820,
        drawCalls: 4,
        textureSize: '1024×1024',
        vramKb: 4096,
      };
    case 40:
      return {
        category: 'MeshPart',
        archetype: 'crate',
        triangles: 2640,
        drawCalls: 3,
        textureSize: '1024×1024',
        vramKb: 4096,
      };
    case 8:
    case 41:
    case 42:
    case 43:
    case 44:
    case 45:
    case 46:
    case 47:
      return {
        category: 'UGC Accessory',
        archetype: assetTypeId === 46 ? 'backpack' : assetTypeId === 47 ? 'sword' : 'helmet',
        triangles: 3940,
        drawCalls: 3,
        textureSize: '512×512',
        vramKb: 1024,
      };
    default:
      return {
        category: 'Avatar Bundle',
        archetype: 'avatar',
        triangles: 4860,
        drawCalls: 6,
        textureSize: '1024×1024',
        vramKb: 4096,
      };
  }
}

function computeBudgetStatus(triangles: number, drawCalls: number, vramKb: number): TrackedRobloxAsset['budgetStatus'] {
  if (triangles > 9500 || drawCalls > 12 || vramKb > 8192) return 'Over-Budget';
  if (triangles > 4000 || drawCalls > 6 || vramKb > 4096) return 'Warning';
  return 'Nominal';
}

const initialTrackedAssets: TrackedRobloxAsset[] = [
  {
    id: 'rblx-11748356',
    assetId: 11748356,
    name: 'Dominus Empyreus Mesh Rig',
    creator: 'Roblox',
    category: 'UGC Accessory',
    assetTypeId: 8,
    triangles: 3420,
    vertices: 2180,
    drawCalls: 3,
    textureSize: '512×512',
    vramKb: 1024,
    lodLevels: 3,
    streamingState: 'Resident',
    budgetStatus: 'Nominal',
    avgFrameImpactMs: 0.42,
    robloxUrl: 'https://www.roblox.com/catalog/11748356',
    updatedAt: '2026-12-06T10:12:00Z',
    geometryArchetype: 'helmet',
    primaryColor: '#E2E8F0',
    accentColor: '#D97706',
    roughness: 0.28,
    metalness: 0.72,
  },
  {
    id: 'rblx-14671688891',
    assetId: 14671688891,
    name: 'Tactical Exo-Rig Backpack v2',
    creator: 'VoxelForge Labs',
    category: 'UGC Accessory',
    assetTypeId: 46,
    triangles: 7840,
    vertices: 4910,
    drawCalls: 7,
    textureSize: '1024×1024',
    vramKb: 4096,
    lodLevels: 2,
    streamingState: 'Streamed',
    budgetStatus: 'Warning',
    avgFrameImpactMs: 1.18,
    robloxUrl: 'https://www.roblox.com/catalog/14671688891',
    updatedAt: '2026-12-06T09:44:00Z',
    geometryArchetype: 'backpack',
    primaryColor: '#334155',
    accentColor: '#3B82F6',
    roughness: 0.45,
    metalness: 0.6,
  },
  {
    id: 'rblx-182181054',
    assetId: 182181054,
    name: 'Cobalt Tech Streetwear Jacket',
    creator: 'Studio Apparel',
    category: 'Classic Shirt',
    assetTypeId: 11,
    triangles: 284,
    vertices: 312,
    drawCalls: 2,
    textureSize: '585×559',
    vramKb: 1280,
    lodLevels: 1,
    streamingState: 'Resident',
    budgetStatus: 'Nominal',
    avgFrameImpactMs: 0.14,
    robloxUrl: 'https://www.roblox.com/catalog/182181054',
    updatedAt: '2026-12-06T08:30:00Z',
    geometryArchetype: 'avatar',
    primaryColor: '#1E3A8A',
    accentColor: '#60A5FA',
    roughness: 0.78,
    metalness: 0.05,
  },
  {
    id: 'rblx-6775234',
    assetId: 6775234,
    name: 'Aegis Plasma Greatsword',
    creator: 'BladeWorks Studio',
    category: 'MeshPart',
    assetTypeId: 40,
    triangles: 11420,
    vertices: 6940,
    drawCalls: 14,
    textureSize: '2048×2048',
    vramKb: 16384,
    lodLevels: 1,
    streamingState: 'Queued',
    budgetStatus: 'Over-Budget',
    avgFrameImpactMs: 2.34,
    robloxUrl: 'https://www.roblox.com/catalog/6775234',
    updatedAt: '2026-12-06T07:15:00Z',
    geometryArchetype: 'sword',
    primaryColor: '#1E293B',
    accentColor: '#38BDF8',
    roughness: 0.18,
    metalness: 0.92,
  },
  {
    id: 'rblx-921044312',
    assetId: 921044312,
    name: 'Modular Cargo Crate Pack (SurfaceAppearance)',
    creator: 'EnvKit Collective',
    category: 'MeshPart',
    assetTypeId: 40,
    triangles: 1860,
    vertices: 1140,
    drawCalls: 2,
    textureSize: '1024×1024',
    vramKb: 4096,
    lodLevels: 4,
    streamingState: 'Resident',
    budgetStatus: 'Nominal',
    avgFrameImpactMs: 0.28,
    robloxUrl: 'https://www.roblox.com/catalog/921044312',
    updatedAt: '2026-12-06T06:50:00Z',
    geometryArchetype: 'crate',
    primaryColor: '#475569',
    accentColor: '#F59E0B',
    roughness: 0.62,
    metalness: 0.35,
  },
  {
    id: 'rblx-7012938411',
    assetId: 7012938411,
    name: 'R15 Layered Bomber Jacket Cage',
    creator: 'Tailor3D',
    category: 'Layered Clothing',
    assetTypeId: 67,
    triangles: 4820,
    vertices: 2950,
    drawCalls: 5,
    textureSize: '1024×1024',
    vramKb: 4096,
    lodLevels: 2,
    streamingState: 'Streamed',
    budgetStatus: 'Warning',
    avgFrameImpactMs: 0.89,
    robloxUrl: 'https://www.roblox.com/catalog/7012938411',
    updatedAt: '2026-12-06T05:19:00Z',
    geometryArchetype: 'jacket',
    primaryColor: '#1E293B',
    accentColor: '#10B981',
    roughness: 0.72,
    metalness: 0.08,
  },
];

const trackedAssetsStore: TrackedRobloxAsset[] = [...initialTrackedAssets];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Download & extract official Roblox Classic Clothing Templates ZIP
  app.get('/api/templates/classic-clothing', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const data = await fetchAndExtractTemplates(forceRefresh);
      res.json(data.payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown template extraction error';
      res.status(502).json({ error: message });
    }
  });

  // Serve extracted template PNG directly as image/png
  app.get('/api/templates/image/:kind', async (req, res) => {
    const kind = req.params.kind;
    if (kind !== 'shirt' && kind !== 'pants') {
      res.status(400).json({ error: 'Invalid template kind. Must be shirt or pants.' });
      return;
    }
    try {
      const data = await fetchAndExtractTemplates(false);
      const buf = kind === 'shirt' ? data.shirtPngBuffer : data.pantsPngBuffer;
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to extract template image';
      res.status(502).json({ error: message });
    }
  });

  // List tracked 3D assets
  app.get('/api/assets', (_req, res) => {
    res.json({ assets: trackedAssetsStore });
  });

  // Track a Roblox Asset ID via real Roblox Economy + Thumbnails public endpoints
  app.post('/api/assets/track', async (req, res) => {
    const rawId = String(req.body?.assetId ?? '').trim();
    if (!/^\d{1,15}$/.test(rawId)) {
      res.status(400).json({ error: 'Please provide a valid numeric Roblox Asset ID (1–15 digits).' });
      return;
    }

    const assetId = Number(rawId);
    const existing = trackedAssetsStore.find((a) => a.assetId === assetId);
    if (existing) {
      res.json({ asset: existing, duplicate: true });
      return;
    }

    let name = `Roblox Asset #${assetId}`;
    let creator = 'Roblox Creator';
    let assetTypeId = 40;
    let thumbnailUrl: string | undefined;
    let isLiveRobloxLookup = false;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const [detailsRes, thumbRes] = await Promise.allSettled([
        fetch(`https://economy.roblox.com/v2/assets/${assetId}/details`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'ZENDERBYTE-Clothing-Studio/1.0' },
        }),
        fetch(
          `https://thumbnails.roblox.com/v1/assets?assetIds=${assetId}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': 'ZENDERBYTE-Clothing-Studio/1.0' },
          },
        ),
      ]);

      if (detailsRes.status === 'fulfilled' && detailsRes.value.ok) {
        const details = (await detailsRes.value.json()) as {
          Name?: string;
          Creator?: { Name?: string };
          AssetTypeId?: number;
        };
        if (details.Name) {
          name = details.Name;
          isLiveRobloxLookup = true;
        }
        if (details.Creator?.Name) creator = details.Creator.Name;
        if (typeof details.AssetTypeId === 'number') assetTypeId = details.AssetTypeId;
      }

      if (thumbRes.status === 'fulfilled' && thumbRes.value.ok) {
        const thumbs = (await thumbRes.value.json()) as {
          data?: Array<{ state?: string; imageUrl?: string }>;
        };
        const first = thumbs.data?.[0];
        if (first?.imageUrl && first.imageUrl.startsWith('https://')) {
          thumbnailUrl = first.imageUrl;
        }
      }
    } catch {
      // Fall back cleanly if Roblox rate-limits or blocks outbound lookup
    } finally {
      clearTimeout(timer);
    }

    const profile = classifyRobloxAssetType(assetTypeId);
    const allowedCategories: RobloxAssetCategory[] = [
      'UGC Accessory',
      'MeshPart',
      'Layered Clothing',
      'Classic Shirt',
      'Classic Pants',
      'Avatar Bundle',
    ];
    const requestedCategory = req.body?.category;
    const overrideCategory = allowedCategories.includes(requestedCategory)
      ? (requestedCategory as RobloxAssetCategory)
      : undefined;
    const finalCategory = overrideCategory ?? profile.category;

    const newAsset: TrackedRobloxAsset = {
      id: `rblx-${assetId}`,
      assetId,
      name,
      creator,
      category: finalCategory,
      assetTypeId,
      triangles: profile.triangles,
      vertices: Math.round(profile.triangles * 0.62),
      drawCalls: profile.drawCalls,
      textureSize: profile.textureSize,
      vramKb: profile.vramKb,
      lodLevels: profile.category === 'Classic Shirt' || profile.category === 'Classic Pants' ? 1 : 3,
      streamingState: 'Streamed',
      budgetStatus: computeBudgetStatus(profile.triangles, profile.drawCalls, profile.vramKb),
      avgFrameImpactMs: Number(((profile.triangles / 5000) * 0.65 + profile.drawCalls * 0.05).toFixed(2)),
      thumbnailUrl,
      robloxUrl: `https://www.roblox.com/catalog/${assetId}`,
      updatedAt: new Date().toISOString(),
      geometryArchetype: profile.archetype,
      primaryColor: '#3B82F6',
      accentColor: '#F59E0B',
      roughness: 0.42,
      metalness: 0.48,
      isLiveRobloxLookup,
    };

    trackedAssetsStore.unshift(newAsset);
    res.status(201).json({ asset: newAsset, duplicate: false });
  });

  // Remove a tracked asset
  app.delete('/api/assets/:id', (req, res) => {
    const idx = trackedAssetsStore.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    trackedAssetsStore.splice(idx, 1);
    res.json({ deleted: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ZENDERBYTE Roblox Clothing Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
