import sharp from 'sharp';

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * Reads the user's photo with sharp, crops to the face/upper subject,
 * resizes to 40x40, separates outer plain background via edge flood-fill,
 * and returns a 40x40 matrix of levels: 0 = empty background, 1..7 = 7 shade levels (1 darkest, 7 brightest).
 */
export async function processPortraitGrid(photoPath, cropConfig = {}) {
  const SIZE = 40;
  const base = sharp(photoPath).rotate();
  const meta = await base.metadata();
  const width = meta.width ?? 400;
  const height = meta.height ?? 400;

  let left = 0;
  let top = 0;
  let cropSize = Math.min(width, height);

  if (typeof cropConfig.size === 'number' && cropConfig.size > 0 && cropConfig.size < 0.99) {
    cropSize = Math.round(Math.min(width, height) * cropConfig.size);
    left = Math.round((cropConfig.x ?? 0) * (width - cropSize));
    top = Math.round((cropConfig.y ?? 0) * (height - cropSize));
  } else if (cropConfig.autoFace !== false) {
    // Downsample to 80x80 to locate foreground bounding box & bias toward the upper face/head
    const probeSize = 80;
    const { data: probe } = await base
      .clone()
      .resize(probeSize, probeSize, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const borderPixels = [];
    for (let y = 0; y < probeSize; y++) {
      for (let x = 0; x < probeSize; x++) {
        if (x < 3 || y < 3 || x >= probeSize - 3 || y >= probeSize - 3) {
          const i = (y * probeSize + x) * 3;
          borderPixels.push([probe[i], probe[i + 1], probe[i + 2]]);
        }
      }
    }
    const bgR = median(borderPixels.map((p) => p[0]));
    const bgG = median(borderPixels.map((p) => p[1]));
    const bgB = median(borderPixels.map((p) => p[2]));

    let minX = probeSize;
    let maxX = 0;
    let minY = probeSize;
    let maxY = 0;
    let fgCount = 0;

    for (let y = 0; y < probeSize; y++) {
      for (let x = 0; x < probeSize; x++) {
        const i = (y * probeSize + x) * 3;
        if (colorDist(probe[i], probe[i + 1], probe[i + 2], bgR, bgG, bgB) > 26) {
          fgCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (fgCount > probeSize * probeSize * 0.05) {
      const fgH = maxY - minY + 1;
      // Focus on the upper ~68% of the foreground (head & upper shoulders) when subject extends to bottom
      const faceHeight = maxY >= probeSize - 4 ? Math.round(fgH * 0.66) : fgH;
      const headEnd = minY + faceHeight;
      let headSumX = 0;
      let headCount = 0;
      for (let y = minY; y <= Math.min(probeSize - 1, headEnd); y++) {
        for (let x = minX; x <= maxX; x++) {
          const i = (y * probeSize + x) * 3;
          if (colorDist(probe[i], probe[i + 1], probe[i + 2], bgR, bgG, bgB) > 26) {
            headSumX += x;
            headCount++;
          }
        }
      }
      const centerXNorm = (headCount > 0 ? headSumX / headCount : (minX + maxX) / 2) / probeSize;
      const topNorm = Math.max(0, (minY - 4) / probeSize);
      const boxNorm = Math.min(1, Math.max(0.54, (faceHeight + 10) / probeSize));

      cropSize = Math.round(Math.min(width, height) * boxNorm);
      left = Math.max(0, Math.min(width - cropSize, Math.round(centerXNorm * width - cropSize / 2)));
      top = Math.max(0, Math.min(height - cropSize, Math.round(topNorm * height)));
    }
  }

  const { data } = await base
    .clone()
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(SIZE, SIZE, { kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample border pixels of the 40x40 cropped image for outer background color
  const border = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) {
        const i = (y * SIZE + x) * 3;
        border.push([data[i], data[i + 1], data[i + 2]]);
      }
    }
  }
  const bgR = median(border.map((p) => p[0]));
  const bgG = median(border.map((p) => p[1]));
  const bgB = median(border.map((p) => p[2]));

  // Flood-fill from edges to mark plain outer background as empty (0)
  const bgMask = new Uint8Array(SIZE * SIZE);
  const queue = [];
  const BG_THRESHOLD = 14;

  const tryPush = (x, y) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const idx = y * SIZE + x;
    if (bgMask[idx]) return;
    const p = idx * 3;
    if (colorDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= BG_THRESHOLD) {
      bgMask[idx] = 1;
      queue.push(idx);
    }
  };

  for (let i = 0; i < SIZE; i++) {
    tryPush(i, 0);
    tryPush(i, SIZE - 1);
    tryPush(0, i);
    tryPush(SIZE - 1, i);
  }

  while (queue.length > 0) {
    const idx = queue.pop();
    const x = idx % SIZE;
    const y = Math.floor(idx / SIZE);
    tryPush(x + 1, y);
    tryPush(x - 1, y);
    tryPush(x, y + 1);
    tryPush(x, y - 1);
  }

  // Compute perceptual luminance for foreground pixels
  const lums = [];
  const pixelLum = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (bgMask[i]) continue;
    const p = i * 3;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    pixelLum[i] = lum;
    lums.push(lum);
  }

  lums.sort((a, b) => a - b);
  const pLow = lums[Math.floor(lums.length * 0.04)] ?? 0;
  const pHigh = lums[Math.floor(lums.length * 0.96)] ?? 255;
  const span = Math.max(12, pHigh - pLow);

  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const idx = y * SIZE + x;
      if (bgMask[idx]) {
        grid[y][x] = 0;
        continue;
      }
      const norm = Math.max(0, Math.min(1, (pixelLum[idx] - pLow) / span));
      // Quantize into 7 shades (1..7, where 1 = darkest detail, 7 = brightest highlight)
      grid[y][x] = Math.min(7, Math.max(1, 1 + Math.floor(norm * 6.999)));
    }
  }

  return grid;
}
