import type { AITailorResponse, ClothingKind, NormalizedCropBox } from '../types/roblox';

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function makeBox(
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  rotationDeg = 0,
): NormalizedCropBox {
  const x = clamp01(sx);
  const y = clamp01(sy);
  return {
    sx: x,
    sy: y,
    sw: Math.max(0.05, Math.min(1 - x, sw)),
    sh: Math.max(0.05, Math.min(1 - y, sh)),
    rotationDeg: Math.max(-45, Math.min(45, Math.round(rotationDeg))),
  };
}

/**
 * 100% Free, Self-Contained Client-Side Computer Vision Garment Tailor.
 * Performs background estimation, border-seeded silhouette segmentation,
 * row-width & leg-split classification (shirt vs pants), sleeve/leg tilt angle
 * estimation, and clean fabric swatch extraction directly in the browser.
 */
export async function analyzeAndTailorGarmentLocally(
  imageDataUrl: string,
  targetMode: 'auto' | ClothingKind,
  userNotes = '',
): Promise<AITailorResponse> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode uploaded image.'));
    el.src = imageDataUrl;
  });

  // Downsample onto fast 192x192 max analysis buffer
  const maxGrid = 192;
  const aspect = (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height);
  const w = aspect >= 1 ? maxGrid : Math.max(32, Math.round(maxGrid * aspect));
  const h = aspect >= 1 ? Math.max(32, Math.round(maxGrid / aspect)) : maxGrid;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for image analysis.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const pxAt = (x: number, y: number): [number, number, number, number] => {
    const i = (y * w + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };

  // 1. Estimate background color from outer border pixels (top/bottom/left/right 2px rim)
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  let transparentBorderCount = 0;
  const borderSamples: Array<[number, number, number]> = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 2 || x >= w - 2 || y < 2 || y >= h - 2) {
        const [r, g, b, a] = pxAt(x, y);
        if (a < 30) {
          transparentBorderCount++;
        } else {
          bgR += r;
          bgG += g;
          bgB += b;
          bgCount++;
          borderSamples.push([r, g, b]);
        }
      }
    }
  }

  const hasTransparentBg = transparentBorderCount > (w * 2 + h * 2) * 0.4;
  if (bgCount > 0) {
    bgR /= bgCount;
    bgG /= bgCount;
    bgB /= bgCount;
  } else {
    bgR = 255;
    bgG = 255;
    bgB = 255;
  }

  // Measure border color variance to calibrate background tolerance
  let borderVar = 0;
  for (const [r, g, b] of borderSamples) {
    borderVar += colorDist(r, g, b, bgR, bgG, bgB);
  }
  const avgBorderSpread = borderSamples.length > 0 ? borderVar / borderSamples.length : 12;
  const bgTolerance = Math.max(24, Math.min(62, Math.round(avgBorderSpread * 1.8 + 24)));
  const isUniformBg = hasTransparentBg || avgBorderSpread < 38;

  // 2. Border-seeded flood fill so interior white graphics/stripes on shirts are NOT erased
  const runBorderFloodFill = (tol: number): { mask: Uint8Array; fgCount: number; minX: number; maxX: number; minY: number; maxY: number } => {
    const mask = new Uint8Array(w * h); // 1 = background, 0 = foreground garment
    if (isUniformBg) {
      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const tryPush = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const idx = y * w + x;
        if (visited[idx]) return;
        visited[idx] = 1;
        const [r, g, b, a] = pxAt(x, y);
        const isBgPx =
          a < 32 ||
          (!hasTransparentBg && colorDist(r, g, b, bgR, bgG, bgB) <= tol);
        if (isBgPx) {
          mask[idx] = 1;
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
    }

    let x0 = w;
    let x1 = 0;
    let y0 = h;
    let y1 = 0;
    let count = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (mask[y * w + x] === 0) {
          count++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return { mask, fgCount: count, minX: x0, maxX: x1, minY: y0, maxY: y1 };
  };

  let effectiveBgTol = bgTolerance;
  let segResult = runBorderFloodFill(effectiveBgTol);

  // Retry with tighter tolerance if a light garment on a bright studio background was over-eroded
  if (isUniformBg && !hasTransparentBg && segResult.fgCount < w * h * 0.08) {
    effectiveBgTol = 12;
    segResult = runBorderFloodFill(effectiveBgTol);
  }

  const bgMask = segResult.mask;
  let minX = segResult.minX;
  let maxX = segResult.maxX;
  let minY = segResult.minY;
  let maxY = segResult.maxY;

  // Fallback if segmentation captured almost nothing (full-frame texture or ultra-low contrast)
  if (segResult.fgCount < w * h * 0.04) {
    minX = Math.round(w * 0.08);
    maxX = Math.round(w * 0.92);
    minY = Math.round(h * 0.08);
    maxY = Math.round(h * 0.92);
    bgMask.fill(0);
  }

  const boxW = Math.max(12, maxX - minX + 1);
  const boxH = Math.max(12, maxY - minY + 1);

  // 3. Analyze row-by-row silhouette geometry (segment count, gap between legs, top vs bottom width)
  interface RowProfile {
    y: number;
    left: number;
    right: number;
    span: number;
    fgPixels: number;
    segments: Array<{ start: number; end: number }>;
  }

  const rows: RowProfile[] = [];
  for (let y = minY; y <= maxY; y++) {
    const segments: Array<{ start: number; end: number }> = [];
    let segStart = -1;
    let fgPixels = 0;
    for (let x = minX; x <= maxX; x++) {
      const isFg = bgMask[y * w + x] === 0;
      if (isFg) {
        fgPixels++;
        if (segStart === -1) segStart = x;
      } else if (segStart !== -1) {
        if (x - segStart >= 3) {
          segments.push({ start: segStart, end: x - 1 });
        }
        segStart = -1;
      }
    }
    if (segStart !== -1 && maxX - segStart >= 2) {
      segments.push({ start: segStart, end: maxX });
    }
    const left = segments.length > 0 ? segments[0].start : minX;
    const right = segments.length > 0 ? segments[segments.length - 1].end : maxX;
    rows.push({
      y,
      left,
      right,
      span: right - left + 1,
      fgPixels,
      segments,
    });
  }

  // Check lower 55% for two-leg split (classic pants/shorts signature)
  const lowerStartIdx = Math.floor(rows.length * 0.42);
  let splitRowsCount = 0;
  let firstSplitRowIdx = -1;
  let totalSplitGapCenter = 0;

  for (let i = lowerStartIdx; i < rows.length; i++) {
    const segs = rows[i].segments;
    if (segs.length >= 2) {
      // Check if there's a meaningful center gap between left and right major segments
      const largestGap = segs[segs.length - 1].start - segs[0].end;
      const leftW = segs[0].end - segs[0].start;
      const rightW = segs[segs.length - 1].end - segs[segs.length - 1].start;
      if (largestGap >= 3 && leftW >= 4 && rightW >= 4) {
        splitRowsCount++;
        if (firstSplitRowIdx === -1) firstSplitRowIdx = i;
        totalSplitGapCenter += (segs[0].end + segs[segs.length - 1].start) / 2;
      }
    }
  }

  const lowerRowCount = Math.max(1, rows.length - lowerStartIdx);
  const legSplitRatio = splitRowsCount / lowerRowCount;

  // Check upper vs lower width ratio (T-shape shirt with sleeves vs narrow tank/pants)
  const upperRows = rows.slice(Math.floor(rows.length * 0.14), Math.floor(rows.length * 0.42));
  const lowerTorsoRows = rows.slice(Math.floor(rows.length * 0.56), Math.floor(rows.length * 0.88));
  const median = (arr: number[]) => {
    if (arr.length === 0) return boxW * 0.5;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const upperMedianSpan = median(upperRows.map((r) => r.span));
  const lowerMedianFg = median(lowerTorsoRows.map((r) => r.fgPixels));
  const sleeveFlareRatio = upperMedianSpan / Math.max(8, lowerMedianFg);

  // Determine Shirt vs Pants (respecting explicit user selection or prompt keywords)
  const notesLower = userNotes.toLowerCase();
  let detectedKind: ClothingKind;
  if (targetMode !== 'auto') {
    detectedKind = targetMode;
  } else if (
    notesLower.includes('pant') ||
    notesLower.includes('jean') ||
    notesLower.includes('short') ||
    notesLower.includes('jogger') ||
    notesLower.includes('trouser')
  ) {
    detectedKind = 'pants';
  } else if (
    notesLower.includes('shirt') ||
    notesLower.includes('hoodie') ||
    notesLower.includes('tee') ||
    notesLower.includes('jacket') ||
    notesLower.includes('tank')
  ) {
    detectedKind = 'shirt';
  } else {
    detectedKind = legSplitRatio > 0.35 ? 'pants' : 'shirt';
  }

  // 4. Sample dominant garment palette & locate lowest-variance clean fabric swatch
  const centerSampleX = Math.round(minX + boxW * 0.5);
  const centerSampleY = Math.round(minY + boxH * 0.45);
  const paletteSamples: Array<[number, number, number]> = [];
  for (let y = Math.round(minY + boxH * 0.25); y <= Math.round(minY + boxH * 0.78); y += 3) {
    for (let x = Math.round(minX + boxW * 0.3); x <= Math.round(minX + boxW * 0.7); x += 3) {
      if (bgMask[y * w + x] === 0) {
        const [r, g, b] = pxAt(x, y);
        paletteSamples.push([r, g, b]);
      }
    }
  }

  let avgR = 45;
  let avgG = 65;
  let avgB = 95;
  if (paletteSamples.length > 0) {
    avgR = paletteSamples.reduce((s, p) => s + p[0], 0) / paletteSamples.length;
    avgG = paletteSamples.reduce((s, p) => s + p[1], 0) / paletteSamples.length;
    avgB = paletteSamples.reduce((s, p) => s + p[2], 0) / paletteSamples.length;
  } else {
    const [r, g, b] = pxAt(centerSampleX, centerSampleY);
    avgR = r;
    avgG = g;
    avgB = b;
  }

  const primaryColor = rgbToHex(avgR, avgG, avgB);
  const secondaryColor = rgbToHex(avgR * 0.72, avgG * 0.72, avgB * 0.72);

  // Search for a clean 12%x12% fabric patch inside the garment with minimal color variance
  const patchW = Math.max(6, Math.round(boxW * 0.14));
  const patchH = Math.max(6, Math.round(boxH * 0.14));
  let bestPatchX = Math.round(minX + boxW * 0.38);
  let bestPatchY = Math.round(minY + boxH * 0.62);
  let bestPatchScore = Infinity;

  for (let py = minY + Math.round(boxH * 0.22); py < maxY - patchH - 2; py += 4) {
    for (let px = minX + Math.round(boxW * 0.22); px < maxX - patchW - 2; px += 4) {
      let fgInPatch = 0;
      let meanR = 0;
      let meanG = 0;
      let meanB = 0;
      const samples: Array<[number, number, number]> = [];
      for (let dy = 0; dy < patchH; dy += 2) {
        for (let dx = 0; dx < patchW; dx += 2) {
          const sx = px + dx;
          const sy = py + dy;
          if (bgMask[sy * w + sx] === 0) {
            fgInPatch++;
            const [r, g, b] = pxAt(sx, sy);
            meanR += r;
            meanG += g;
            meanB += b;
            samples.push([r, g, b]);
          }
        }
      }
      const totalChecked = Math.ceil(patchH / 2) * Math.ceil(patchW / 2);
      if (fgInPatch < totalChecked * 0.92 || samples.length === 0) continue;
      meanR /= samples.length;
      meanG /= samples.length;
      meanB /= samples.length;
      let variance = 0;
      for (const [r, g, b] of samples) {
        variance += colorDist(r, g, b, meanR, meanG, meanB);
      }
      const score = variance / samples.length;
      if (score < bestPatchScore) {
        bestPatchScore = score;
        bestPatchX = px;
        bestPatchY = py;
      }
    }
  }

  const fabricSwatch = makeBox(bestPatchX / w, bestPatchY / h, patchW / w, patchH / h);

  // Sample collar/cuff colors
  const collarPx = pxAt(Math.round(minX + boxW * 0.5), Math.min(h - 1, Math.round(minY + boxH * 0.1)));
  const collarColor = rgbToHex(collarPx[0], collarPx[1], collarPx[2]);

  // 5. Compute anatomical UV crop boxes depending on Shirt vs Pants
  if (detectedKind === 'pants') {
    const splitIdx = firstSplitRowIdx !== -1 ? firstSplitRowIdx : Math.floor(rows.length * 0.35);
    const splitY = rows[splitIdx]?.y ?? Math.round(minY + boxH * 0.35);
    const waistH = Math.max(10, splitY - minY);
    const legSplitX =
      splitRowsCount > 0 ? totalSplitGapCenter / splitRowsCount : minX + boxW * 0.5;

    // Right leg (viewer's left side of image) & Left leg (viewer's right side of image)
    const rLegTopRow = rows[splitIdx];
    const rLegBotRow = rows[Math.max(splitIdx, rows.length - Math.max(2, Math.floor(rows.length * 0.08)))];
    const rLegCenterTop = rLegTopRow?.segments[0]
      ? (rLegTopRow.segments[0].start + rLegTopRow.segments[0].end) / 2
      : minX + boxW * 0.25;
    const rLegCenterBot = rLegBotRow?.segments[0]
      ? (rLegBotRow.segments[0].start + rLegBotRow.segments[0].end) / 2
      : rLegCenterTop;
    const rAngle = (Math.atan2(rLegCenterBot - rLegCenterTop, Math.max(10, maxY - splitY)) * 180) / Math.PI;

    const lLegTopSeg = rLegTopRow?.segments[rLegTopRow.segments.length - 1];
    const lLegBotSeg = rLegBotRow?.segments[rLegBotRow.segments.length - 1];
    const lLegCenterTop = lLegTopSeg ? (lLegTopSeg.start + lLegTopSeg.end) / 2 : minX + boxW * 0.75;
    const lLegCenterBot = lLegBotSeg ? (lLegBotSeg.start + lLegBotSeg.end) / 2 : lLegCenterTop;
    const lAngle = (Math.atan2(lLegCenterBot - lLegCenterTop, Math.max(10, maxY - splitY)) * 180) / Math.PI;

    const aspectRatio = boxH / Math.max(1, boxW);
    let cutPreset = 'full-pants';
    if (notesLower.includes('short') || aspectRatio < 1.05) cutPreset = 'shorts';
    else if (notesLower.includes('jogger')) cutPreset = 'joggers';
    else if (notesLower.includes('cargo')) cutPreset = 'cargo';

    const waistband = makeBox(minX / w, minY / h, boxW / w, (waistH * 1.15) / h);
    const rightLimb = makeBox(
      minX / w,
      (minY + waistH * 0.65) / h,
      (legSplitX - minX) / w,
      (maxY - (minY + waistH * 0.65)) / h,
      -rAngle * 0.75,
    );
    const leftLimb = makeBox(
      legSplitX / w,
      (minY + waistH * 0.65) / h,
      (maxX - legSplitX) / w,
      (maxY - (minY + waistH * 0.65)) / h,
      -lAngle * 0.75,
    );

    const shadingStyle =
      avgB >= avgR && avgB >= 70 ? 'denim' : cutPreset === 'shorts' ? 'athletic' : 'denim';

    return {
      detectedKind: 'pants',
      itemName:
        cutPreset === 'shorts'
          ? 'Fitted Shorts'
          : cutPreset === 'cargo'
            ? 'Fitted Cargo Pants'
            : 'Fitted Trousers',
      cutPreset,
      shadingStyle,
      primaryColor,
      secondaryColor,
      sleeveColor: primaryColor,
      collarColor,
      cuffColor: secondaryColor,
      removeBackground: isUniformBg && !hasTransparentBg,
      backgroundHex: rgbToHex(bgR, bgG, bgB),
      backgroundTolerance: effectiveBgTol,
      torsoFront: waistband,
      torsoBackUseSwatch: true,
      waistband,
      rightLimb,
      leftLimb,
      fabricSwatch,
      tailoringNotes: `Local CV AI detected ${cutPreset === 'shorts' ? 'shorts' : 'pants'} silhouette, isolated waistband & both legs, straightened ${Math.round(Math.abs(rAngle))}° stance angle, and mapped clean fabric swatch to seams.`,
    };
  }

  // SHIRT / TOP localization
  // Scan mid/lower torso rows (30%..80%) for 3-segment armpit separation [rightSleeve, torso, leftSleeve]
  const midStartIdx = Math.floor(rows.length * 0.3);
  const midEndIdx = Math.floor(rows.length * 0.82);
  const threeSegTorsoWidths: number[] = [];
  const threeSegTorsoCenters: number[] = [];
  for (let i = midStartIdx; i < midEndIdx; i++) {
    const segs = rows[i].segments;
    if (segs.length >= 3) {
      // Pick the widest middle segment between the leftmost and rightmost sleeve segments
      const midSeg = segs.slice(1, -1).sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
      if (midSeg && midSeg.end - midSeg.start >= 10) {
        threeSegTorsoWidths.push(midSeg.end - midSeg.start + 1);
        threeSegTorsoCenters.push((midSeg.start + midSeg.end) / 2);
      }
    }
  }

  const hasSeparatedSleeves = threeSegTorsoWidths.length >= Math.max(3, Math.floor((midEndIdx - midStartIdx) * 0.12));
  const silhouetteAspectWOverH = boxW / Math.max(1, boxH);
  const hasSleeves =
    hasSeparatedSleeves ||
    sleeveFlareRatio > 1.2 ||
    silhouetteAspectWOverH >= 0.78;

  let torsoWidthPx: number;
  let torsoCenterX = minX + boxW / 2;
  if (hasSeparatedSleeves) {
    torsoWidthPx = Math.max(16, Math.min(boxW * 0.68, median(threeSegTorsoWidths) * 1.04));
    torsoCenterX = median(threeSegTorsoCenters);
  } else if (hasSleeves) {
    // Sleeves are either flared out or resting flush alongside torso: reserve ~54% center for torso, ~23% each side for sleeves
    torsoWidthPx = Math.max(16, Math.min(boxW * 0.62, Math.max(lowerMedianFg * 0.92, boxW * 0.52)));
  } else {
    torsoWidthPx = Math.max(16, Math.min(boxW * 0.92, lowerMedianFg * 1.04));
  }

  const torsoLeftPx = Math.max(minX, Math.round(torsoCenterX - torsoWidthPx / 2));
  const torsoRightPx = Math.min(maxX, Math.round(torsoLeftPx + torsoWidthPx));
  const torsoTopPx = Math.round(minY + boxH * 0.06);
  const torsoHeightPx = Math.max(16, Math.round(boxH * 0.9));

  // Measure sleeve drop length & angle
  const rSleeveWidth = torsoLeftPx - minX;
  const lSleeveWidth = maxX - torsoRightPx;
  let sleeveBottomY = minY + boxH * 0.45;
  let rSleeveTiltDeg = 0;
  let lSleeveTiltDeg = 0;

  if (hasSleeves && (rSleeveWidth > 3 || lSleeveWidth > 3)) {
    let rLowestY = minY;
    let lLowestY = minY;
    const rCenters: Array<{ x: number; y: number }> = [];
    const lCenters: Array<{ x: number; y: number }> = [];

    for (const r of rows) {
      let rSum = 0;
      let rCnt = 0;
      for (let x = minX; x < torsoLeftPx; x++) {
        if (bgMask[r.y * w + x] === 0) {
          rSum += x;
          rCnt++;
        }
      }
      if (rCnt >= 3) {
        if (r.y > rLowestY) rLowestY = r.y;
        rCenters.push({ x: rSum / rCnt, y: r.y });
      }

      let lSum = 0;
      let lCnt = 0;
      for (let x = torsoRightPx + 1; x <= maxX; x++) {
        if (bgMask[r.y * w + x] === 0) {
          lSum += x;
          lCnt++;
        }
      }
      if (lCnt >= 3) {
        if (r.y > lLowestY) lLowestY = r.y;
        lCenters.push({ x: lSum / lCnt, y: r.y });
      }
    }

    sleeveBottomY = Math.max(rLowestY, lLowestY, minY + boxH * 0.36);

    if (rCenters.length >= 4) {
      const top = rCenters[0];
      const bot = rCenters[rCenters.length - 1];
      rSleeveTiltDeg = (Math.atan2(bot.x - top.x, Math.max(6, bot.y - top.y)) * 180) / Math.PI;
    }
    if (lCenters.length >= 4) {
      const top = lCenters[0];
      const bot = lCenters[lCenters.length - 1];
      lSleeveTiltDeg = (Math.atan2(bot.x - top.x, Math.max(6, bot.y - top.y)) * 180) / Math.PI;
    }
  }

  const sleeveDropRatio = (sleeveBottomY - minY) / Math.max(1, boxH);
  const torsoAspect = boxH / Math.max(1, torsoWidthPx);

  let cutPreset = 't-shirt';
  if (notesLower.includes('hoodie') || notesLower.includes('long') || notesLower.includes('sweater')) {
    cutPreset = 'long-sleeve';
  } else if (notesLower.includes('tank')) {
    cutPreset = 'tank-top';
  } else if (notesLower.includes('crop')) {
    cutPreset = 'crop-top';
  } else if (notesLower.includes('v-neck') || notesLower.includes('vneck')) {
    cutPreset = 'v-neck';
  } else if (notesLower.includes('jacket') || notesLower.includes('zip')) {
    cutPreset = 'open-jacket';
  } else if (!hasSleeves) {
    cutPreset = 'tank-top';
  } else if (sleeveDropRatio > 0.62) {
    cutPreset = 'long-sleeve';
  } else if (torsoAspect < 0.92) {
    cutPreset = 'crop-top';
  } else {
    cutPreset = 't-shirt';
  }

  // Sample sleeve color
  let sleeveColor = primaryColor;
  if (hasSleeves && rSleeveWidth > 4) {
    const sx = Math.round(minX + rSleeveWidth * 0.5);
    const sy = Math.round(minY + boxH * 0.25);
    const [sr, sg, sb, sa] = pxAt(sx, sy);
    if (sa > 30 && bgMask[sy * w + sx] === 0) {
      sleeveColor = rgbToHex(sr, sg, sb);
    }
  }

  const torsoFront = makeBox(
    torsoLeftPx / w,
    torsoTopPx / h,
    (torsoRightPx - torsoLeftPx) / w,
    torsoHeightPx / h,
  );

  const rightLimb =
    hasSleeves && rSleeveWidth > 4
      ? makeBox(
          minX / w,
          (minY + boxH * 0.08) / h,
          Math.max(boxW * 0.14, rSleeveWidth) / w,
          Math.max(boxH * 0.25, sleeveBottomY - minY) / h,
          -rSleeveTiltDeg * 0.7,
        )
      : undefined;

  const leftLimb =
    hasSleeves && lSleeveWidth > 4
      ? makeBox(
          Math.min(torsoRightPx / w, (maxX - Math.max(boxW * 0.14, lSleeveWidth)) / w),
          (minY + boxH * 0.08) / h,
          Math.max(boxW * 0.14, lSleeveWidth) / w,
          Math.max(boxH * 0.25, sleeveBottomY - minY) / h,
          -lSleeveTiltDeg * 0.7,
        )
      : undefined;

  return {
    detectedKind: 'shirt',
    itemName:
      cutPreset === 'long-sleeve'
        ? 'Fitted Long-Sleeve Top'
        : cutPreset === 'tank-top'
          ? 'Fitted Tank Top'
          : cutPreset === 'crop-top'
            ? 'Fitted Crop Tee'
            : 'Fitted Classic Tee',
    cutPreset,
    shadingStyle: cutPreset === 'long-sleeve' ? 'hoodie' : 'tshirt',
    primaryColor,
    secondaryColor,
    sleeveColor,
    collarColor,
    cuffColor: secondaryColor,
    removeBackground: isUniformBg && !hasTransparentBg,
    backgroundHex: rgbToHex(bgR, bgG, bgB),
    backgroundTolerance: effectiveBgTol,
    torsoFront,
    torsoBackUseSwatch: true,
    rightLimb,
    leftLimb,
    fabricSwatch,
    tailoringNotes: `Local CV AI segmented torso (${Math.round(torsoFront.sw * 100)}% width)${
      hasSleeves
        ? `, isolated sleeves (${cutPreset === 'long-sleeve' ? 'full-length' : 'short-sleeve cut'})`
        : ', detected sleeveless cut'
    }, and mapped clean fabric swatch to side/back UVs.`,
  };
}
