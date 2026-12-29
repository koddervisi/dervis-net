export type BlurPresetId = 'defocus' | 'motion' | 'portrait' | 'text';
export type ExportFormat = 'jpg' | 'png';

export interface DeblurSettings {
  preset: BlurPresetId;
  blurType: 'defocus' | 'motion';
  radius: number; // Gaussian sigma (0.8..3.5) or motion length (3..15)
  angleDeg: number; // 0..180 for motion blur
  iterations: number; // 4..14 Richardson-Lucy passes
  denoise: number; // 0..60 edge-preserving pre-denoise
  clarity: number; // 0..40 micro-contrast detail recovery
  strength: number; // 20..100 blend factor
  format: ExportFormat;
  // Local RTX GPU AI options (used only when Local AI mode is active)
  faceRestore: boolean;
  faceFidelity: number; // 0.5..0.95 (higher = keeps real facial identity strictly)
}

export const PRESET_CONFIGS: Record<BlurPresetId, DeblurSettings> = {
  defocus: {
    preset: 'defocus',
    blurType: 'defocus',
    radius: 1.9,
    angleDeg: 0,
    iterations: 9,
    denoise: 18,
    clarity: 16,
    strength: 90,
    format: 'jpg',
    faceRestore: true,
    faceFidelity: 0.78,
  },
  motion: {
    preset: 'motion',
    blurType: 'motion',
    radius: 7,
    angleDeg: 18,
    iterations: 10,
    denoise: 16,
    clarity: 14,
    strength: 92,
    format: 'jpg',
    faceRestore: true,
    faceFidelity: 0.78,
  },
  portrait: {
    preset: 'portrait',
    blurType: 'defocus',
    radius: 1.5,
    angleDeg: 0,
    iterations: 7,
    denoise: 34,
    clarity: 12,
    strength: 82,
    format: 'jpg',
    faceRestore: true,
    faceFidelity: 0.82,
  },
  text: {
    preset: 'text',
    blurType: 'defocus',
    radius: 1.7,
    angleDeg: 0,
    iterations: 12,
    denoise: 10,
    clarity: 28,
    strength: 96,
    format: 'png',
    faceRestore: false,
    faceFidelity: 0.8,
  },
};

export interface SparseTap {
  dx: number;
  dy: number;
  w: number;
}

const EPS = 1e-4;

export function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

/** Normalized 1D Gaussian PSF for separable defocus convolution. */
export function buildGaussianKernel1D(sigma: number): Float32Array {
  const s = Math.max(0.4, Math.min(4.5, sigma));
  const half = Math.max(1, Math.min(9, Math.ceil(s * 2.5)));
  const size = half * 2 + 1;
  const k = new Float32Array(size);
  let sum = 0;
  const inv2s2 = 1 / (2 * s * s);
  for (let i = -half; i <= half; i++) {
    const val = Math.exp(-(i * i) * inv2s2);
    k[i + half] = val;
    sum += val;
  }
  for (let i = 0; i < size; i++) k[i] /= sum;
  return k;
}

/** Sparse linear motion-blur PSF taps sampled along angleDeg. */
export function buildMotionKernelSparse(lengthPx: number, angleDeg: number): SparseTap[] {
  const len = Math.max(3, Math.min(17, Math.round(lengthPx)));
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const half = (len - 1) / 2;
  const accum = new Map<string, { dx: number; dy: number; w: number }>();

  const samples = len * 4;
  for (let i = 0; i < samples; i++) {
    const t = -half + (i / (samples - 1)) * (len - 1);
    const fx = t * cos;
    const fy = t * sin;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const wx = fx - x0;
    const wy = fy - y0;

    const pts: [number, number, number][] = [
      [x0, y0, (1 - wx) * (1 - wy)],
      [x0 + 1, y0, wx * (1 - wy)],
      [x0, y0 + 1, (1 - wx) * wy],
      [x0 + 1, y0 + 1, wx * wy],
    ];
    for (const [dx, dy, w] of pts) {
      if (w < 1e-4) continue;
      const key = `${dx},${dy}`;
      const prev = accum.get(key);
      if (prev) prev.w += w;
      else accum.set(key, { dx, dy, w });
    }
  }

  let total = 0;
  accum.forEach((v) => {
    total += v.w;
  });

  const taps: SparseTap[] = [];
  accum.forEach((v) => {
    taps.push({ dx: v.dx, dy: v.dy, w: v.w / total });
  });
  return taps;
}

function convolveSeparable(
  src: Float32Array,
  dst: Float32Array,
  tmp: Float32Array,
  width: number,
  height: number,
  kernel: Float32Array,
): void {
  const half = (kernel.length - 1) >> 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        let sx = x + k;
        if (sx < 0) sx = 0;
        else if (sx >= width) sx = width - 1;
        acc += src[row + sx] * kernel[k + half];
      }
      tmp[row + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -half; k <= half; k++) {
        let sy = y + k;
        if (sy < 0) sy = 0;
        else if (sy >= height) sy = height - 1;
        acc += tmp[sy * width + x] * kernel[k + half];
      }
      dst[row + x] = acc;
    }
  }
}

function convolveSparse(
  src: Float32Array,
  dst: Float32Array,
  width: number,
  height: number,
  taps: SparseTap[],
  flip: boolean,
): void {
  const sign = flip ? -1 : 1;
  const nTaps = taps.length;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = 0; i < nTaps; i++) {
        const tap = taps[i];
        let sx = x + sign * tap.dx;
        let sy = y + sign * tap.dy;
        if (sx < 0) sx = 0;
        else if (sx >= width) sx = width - 1;
        if (sy < 0) sy = 0;
        else if (sy >= height) sy = height - 1;
        acc += src[sy * width + sx] * tap.w;
      }
      dst[row + x] = acc;
    }
  }
}

/** Fast 3x3 edge-preserving bilateral luma denoise to suppress ISO noise before RL deconvolution. */
function bilateralDenoiseLuma(
  src: Float32Array,
  width: number,
  height: number,
  amount: number,
): Float32Array {
  if (amount <= 0 || width < 3 || height < 3) return new Float32Array(src);
  const out = new Float32Array(src.length);
  const sigmaRange = 0.02 + (amount / 100) * 0.12;
  const inv2sr2 = 1 / (2 * sigmaRange * sigmaRange);
  const mix = Math.min(0.85, amount / 70);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const center = src[row + x];
      let wSum = 1.0;
      let valSum = center;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy < 0 ? 0 : y + dy >= height ? height - 1 : y + dy;
        const nrow = ny * width;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx < 0 ? 0 : x + dx >= width ? width - 1 : x + dx;
          const sample = src[nrow + nx];
          const diff = sample - center;
          const spatial = dx !== 0 && dy !== 0 ? 0.55 : 0.8;
          const w = spatial * Math.exp(-(diff * diff) * inv2sr2);
          wSum += w;
          valSum += sample * w;
        }
      }

      const smoothed = valSum / wSum;
      out[row + x] = center + (smoothed - center) * mix;
    }
  }
  return out;
}

/**
 * Physical Richardson-Lucy iterative deconvolution on luminance channel (Y),
 * keeping Cb/Cr chrominance clean so edges sharpen without color fringing.
 */
export function deblurRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  settings: DeblurSettings,
): Uint8ClampedArray {
  const count = width * height;
  if (count === 0 || rgba.length < count * 4) return new Uint8ClampedArray(rgba);
  if (width < 3 || height < 3) return new Uint8ClampedArray(rgba);

  const origY = new Float32Array(count);
  const cb = new Float32Array(count);
  const cr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = i << 2;
    const r = rgba[p] / 255;
    const g = rgba[p + 1] / 255;
    const b = rgba[p + 2] / 255;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    origY[i] = y;
    cb[i] = b - y;
    cr[i] = r - y;
  }

  const cleanY = settings.denoise > 0 ? bilateralDenoiseLuma(origY, width, height, settings.denoise) : origY;

  // Offset by +0.02 so dark shadows stay strictly positive during multiplicative RL updates.
  const observed = new Float32Array(count);
  const estimate = new Float32Array(count);
  const blurredEst = new Float32Array(count);
  const ratio = new Float32Array(count);
  const correction = new Float32Array(count);
  const tmp = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const v = cleanY[i] + 0.02;
    observed[i] = v;
    estimate[i] = v;
  }

  const passes = Math.max(1, Math.min(18, Math.round(settings.iterations)));
  const isMotion = settings.blurType === 'motion';
  const gaussK = isMotion ? null : buildGaussianKernel1D(settings.radius);
  const motionTaps = isMotion ? buildMotionKernelSparse(settings.radius, settings.angleDeg) : null;

  for (let iter = 0; iter < passes; iter++) {
    if (gaussK) {
      convolveSeparable(estimate, blurredEst, tmp, width, height, gaussK);
    } else if (motionTaps) {
      convolveSparse(estimate, blurredEst, width, height, motionTaps, false);
    }

    for (let i = 0; i < count; i++) {
      // Damped ratio clamp prevents bright-edge ringing halos.
      const rVal = observed[i] / (blurredEst[i] + EPS);
      ratio[i] = rVal < 0.45 ? 0.45 : rVal > 1.85 ? 1.85 : rVal;
    }

    if (gaussK) {
      convolveSeparable(ratio, correction, tmp, width, height, gaussK);
    } else if (motionTaps) {
      convolveSparse(ratio, correction, width, height, motionTaps, true);
    }

    for (let i = 0; i < count; i++) {
      const next = estimate[i] * correction[i];
      estimate[i] = next < 0.02 ? 0.02 : next > 1.02 ? 1.02 : next;
    }
  }

  // Optional local micro-contrast detail recovery (clarity) on luminance.
  if (settings.clarity > 0) {
    const detailK = buildGaussianKernel1D(1.3);
    convolveSeparable(estimate, blurredEst, tmp, width, height, detailK);
    const boost = (settings.clarity / 100) * 0.65;
    for (let i = 0; i < count; i++) {
      const hi = estimate[i] - blurredEst[i];
      const clampedHi = hi < -0.14 ? -0.14 : hi > 0.14 ? 0.14 : hi;
      estimate[i] = Math.max(0.02, Math.min(1.02, estimate[i] + clampedHi * boost));
    }
  }

  const blend = Math.max(0, Math.min(1, settings.strength / 100));
  const out = new Uint8ClampedArray(rgba.length);

  for (let i = 0; i < count; i++) {
    const p = i << 2;
    const restoredY = Math.max(0, Math.min(1, estimate[i] - 0.02));
    const y = origY[i] + (restoredY - origY[i]) * blend;
    const cbi = cb[i];
    const cri = cr[i];
    const r = y + cri;
    const b = y + cbi;
    const g = (y - 0.299 * r - 0.114 * b) / 0.587;

    out[p] = clampByte(r * 255);
    out[p + 1] = clampByte(g * 255);
    out[p + 2] = clampByte(b * 255);
    out[p + 3] = rgba[p + 3];
  }

  return out;
}

/**
 * Applies physical Gaussian defocus or directional motion blur to an RGBA buffer.
 * Used both in unit tests and to synthesize realistic blurry input frames for demos.
 */
export function applySyntheticBlurRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  blurType: 'defocus' | 'motion',
  radius: number,
  angleDeg = 0,
): Uint8ClampedArray {
  const count = width * height;
  if (count === 0 || width < 3 || height < 3) return new Uint8ClampedArray(rgba);

  const out = new Uint8ClampedArray(rgba.length);
  const srcCh = new Float32Array(count);
  const dstCh = new Float32Array(count);
  const tmp = new Float32Array(count);
  const gaussK = blurType === 'defocus' ? buildGaussianKernel1D(radius) : null;
  const motionTaps = blurType === 'motion' ? buildMotionKernelSparse(radius, angleDeg) : null;

  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < count; i++) srcCh[i] = rgba[(i << 2) + c];
    if (gaussK) {
      convolveSeparable(srcCh, dstCh, tmp, width, height, gaussK);
    } else if (motionTaps) {
      convolveSparse(srcCh, dstCh, width, height, motionTaps, false);
    }
    for (let i = 0; i < count; i++) out[(i << 2) + c] = clampByte(dstCh[i]);
  }
  for (let i = 0; i < count; i++) {
    out[(i << 2) + 3] = rgba[(i << 2) + 3];
  }
  return out;
}

/**
 * Computes real Laplacian variance sharpness metric on image luminance.
 * Higher value strictly indicates crisper edges and recovered fine detail.
 */
export function computeSharpnessScore(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 3 || height < 3) return 0;
  const luma = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i << 2;
    luma[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap =
        luma[idx - 1] + luma[idx + 1] + luma[idx - width] + luma[idx + width] - 4 * luma[idx];
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  const variance = Math.max(0, sumSq / n - mean * mean);
  return Number(Math.sqrt(variance).toFixed(2));
}

export function computeGainPercent(beforeScore: number, afterScore: number): number {
  if (beforeScore <= 0.05) return 0;
  return Math.round(((afterScore - beforeScore) / beforeScore) * 100);
}

export function buildOutputFilename(originalName: string, format: ExportFormat): string {
  const stem = originalName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `dervis-net-${stem || 'foto'}.${format}`;
}
