import assert from 'node:assert/strict';
import {
  applySyntheticBlurRgba,
  buildOutputFilename,
  computeGainPercent,
  computeSharpnessScore,
  deblurRgba,
  PRESET_CONFIGS,
} from './deblurEngine.ts';

function makeSharpPattern(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const checker = ((x >> 3) + (y >> 3)) % 2 === 0;
      const ring = Math.hypot(x - width / 2, y - height / 2);
      const isRing = Math.abs(ring - 18) < 2.5 || Math.abs(ring - 32) < 2.0;
      const r = isRing ? 245 : checker ? 210 : 38;
      const g = isRing ? 190 : checker ? 205 : 44;
      const b = isRing ? 80 : checker ? 195 : 58;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return data;
}

function mseLuma(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let acc = 0;
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const la = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
    const lb = 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2];
    const d = la - lb;
    acc += d * d;
  }
  return acc / n;
}

// 1. Defocus deconvolution strictly recovers sharpness and reduces MSE against ground truth.
{
  const w = 96;
  const h = 96;
  const groundTruth = makeSharpPattern(w, h);
  const blurry = applySyntheticBlurRgba(groundTruth, w, h, 'defocus', 2.0);
  const recovered = deblurRgba(blurry, w, h, {
    ...PRESET_CONFIGS.defocus,
    radius: 2.0,
    denoise: 0,
    iterations: 10,
    strength: 100,
  });

  const sharpGt = computeSharpnessScore(groundTruth, w, h);
  const sharpBlur = computeSharpnessScore(blurry, w, h);
  const sharpRec = computeSharpnessScore(recovered, w, h);
  const mseBlur = mseLuma(groundTruth, blurry);
  const mseRec = mseLuma(groundTruth, recovered);

  assert.ok(sharpBlur < sharpGt * 0.55, `Expected blur to cut sharpness (${sharpBlur} vs ${sharpGt})`);
  assert.ok(sharpRec > sharpBlur * 1.45, `Expected RL defocus to boost sharpness (${sharpRec} vs ${sharpBlur})`);
  assert.ok(mseRec < mseBlur, `Expected RL defocus MSE (${mseRec.toFixed(1)}) < blurry MSE (${mseBlur.toFixed(1)})`);
  assert.ok(computeGainPercent(sharpBlur, sharpRec) >= 45);
}

// 2. Directional motion deconvolution recovers sharpness and reduces MSE against ground truth.
{
  const w = 96;
  const h = 96;
  const groundTruth = makeSharpPattern(w, h);
  const shaken = applySyntheticBlurRgba(groundTruth, w, h, 'motion', 7, 25);
  const recovered = deblurRgba(shaken, w, h, {
    ...PRESET_CONFIGS.motion,
    radius: 7,
    angleDeg: 25,
    denoise: 0,
    iterations: 10,
    strength: 100,
  });

  const sharpBlur = computeSharpnessScore(shaken, w, h);
  const sharpRec = computeSharpnessScore(recovered, w, h);
  const mseBlur = mseLuma(groundTruth, shaken);
  const mseRec = mseLuma(groundTruth, recovered);

  assert.ok(sharpRec > sharpBlur * 1.35, `Expected RL motion to boost sharpness (${sharpRec} vs ${sharpBlur})`);
  assert.ok(mseRec < mseBlur, `Expected RL motion MSE (${mseRec.toFixed(1)}) < shaken MSE (${mseBlur.toFixed(1)})`);
}

// 3. Preserves alpha channel and handles tiny frames safely without NaN.
{
  const tiny = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < tiny.length; i += 4) {
    tiny[i] = 120;
    tiny[i + 1] = 140;
    tiny[i + 2] = 160;
    tiny[i + 3] = 200;
  }
  const out = deblurRgba(tiny, 4, 4, PRESET_CONFIGS.portrait);
  assert.equal(out.length, tiny.length);
  for (let i = 0; i < out.length; i += 4) {
    assert.equal(out[i + 3], 200);
    assert.ok(!Number.isNaN(out[i]));
  }
}

// 4. Filename sanitization works on Turkish characters and extensions.
{
  assert.equal(buildOutputFilename('Düğün_Gelin Damat (01).JPG', 'jpg'), 'dervis-net-D-n_Gelin-Damat-01.jpg');
  assert.equal(buildOutputFilename('plaka_06.webp', 'png'), 'dervis-net-plaka_06.png');
}

console.log('deblurEngine.test.ts: ALL 4 TESTS PASSED');
