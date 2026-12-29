import type { Lang } from '../i18n';
import {
  applySyntheticBlurRgba,
  computeSharpnessScore,
  type ExportFormat,
} from './deblurEngine';

export interface BatchPhotoItem {
  id: string;
  name: string;
  width: number;
  height: number;
  originalCanvas: HTMLCanvasElement;
  originalPixels: Uint8ClampedArray;
  beforeSharpness: number;
  thumbUrl: string;
  status: 'pending' | 'working' | 'done' | 'error';
  restoredCanvas?: HTMLCanvasElement;
  afterSharpness?: number;
  outputBlob?: Blob;
  outputName?: string;
  usedEngine?: 'browser' | 'local-ai';
  errorMsg?: string;
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: number,
): void {
  const kind = variant % 5;

  if (kind === 0) {
    // Wedding outdoor portrait scene (warm golden hour arch + crisp facial/dress features)
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1e293b');
    sky.addColorStop(0.45, '#7c3a2d');
    sky.addColorStop(1, '#f59e0b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Architectural stone arch + fine pillars
    ctx.strokeStyle = 'rgba(255,244,214,0.82)';
    ctx.lineWidth = Math.max(2, w * 0.008);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.52, w * 0.34, Math.PI, 0);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const x = w * (0.12 + i * 0.068);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(254,243,199,0.22)' : 'rgba(15,23,42,0.28)';
      ctx.fillRect(x, h * 0.22, w * 0.015, h * 0.78);
    }

    // Groom silhouette & crisp lapel + bow tie
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(w * 0.38, h * 0.84, w * 0.14, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(w * 0.38, h * 0.62);
    ctx.lineTo(w * 0.33, h * 0.82);
    ctx.lineTo(w * 0.43, h * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e5b89b';
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.45, w * 0.072, 0, Math.PI * 2);
    ctx.fill();
    // Hair & crisp eyes/eyebrows
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.42, w * 0.074, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillRect(w * 0.345, h * 0.445, w * 0.018, h * 0.012);
    ctx.fillRect(w * 0.397, h * 0.445, w * 0.018, h * 0.012);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = Math.max(1.5, w * 0.004);
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.475, w * 0.02, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Bride gown with fine lace lines + crown
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(w * 0.61, h * 0.86, w * 0.16, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 8; r++) {
      ctx.beginPath();
      ctx.moveTo(w * (0.52 + r * 0.025), h * 0.66);
      ctx.lineTo(w * (0.48 + r * 0.036), h * 0.98);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2cbb2';
    ctx.beginPath();
    ctx.arc(w * 0.6, h * 0.48, w * 0.068, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#291a12';
    ctx.beginPath();
    ctx.arc(w * 0.6, h * 0.455, w * 0.072, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = '#1e1b18';
    ctx.fillRect(w * 0.568, h * 0.478, w * 0.016, h * 0.011);
    ctx.fillRect(w * 0.616, h * 0.478, w * 0.016, h * 0.011);

    // Floral bouquet fine petals
    const colors = ['#f43f5e', '#fb7185', '#fef08a', '#10b981', '#ffffff'];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rad = w * (0.025 + (i % 3) * 0.022);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(w * 0.5 + Math.cos(a) * rad, h * 0.72 + Math.sin(a) * rad * 0.75, w * 0.014, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp date/studio corner watermark-like board (tests sharp text recovery!)
    ctx.fillStyle = 'rgba(15,23,42,0.78)';
    ctx.fillRect(w * 0.04, h * 0.05, w * 0.34, h * 0.13);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.04, h * 0.05, w * 0.34, h * 0.13);
    ctx.fillStyle = '#fef3c7';
    ctx.font = `700 ${Math.round(h * 0.048)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('ANKARA · 2026', w * 0.065, h * 0.13);
  } else if (kind === 1) {
    // Historic stone building facade (architectural lines, windows, clock dial)
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.5, '#1d4ed8');
    sky.addColorStop(1, '#93c5fd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#d6c7b2';
    ctx.fillRect(w * 0.14, h * 0.18, w * 0.72, h * 0.82);

    // Masonry grid + crisp arched windows
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1.4;
    for (let y = h * 0.22; y < h; y += h * 0.07) {
      ctx.beginPath();
      ctx.moveTo(w * 0.14, y);
      ctx.lineTo(w * 0.86, y);
      ctx.stroke();
    }
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const wx = w * (0.2 + col * 0.13);
        const wy = h * (0.28 + row * 0.22);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx, wy, w * 0.075, h * 0.13);
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, w * 0.075, h * 0.13);
        ctx.beginPath();
        ctx.moveTo(wx + w * 0.0375, wy);
        ctx.lineTo(wx + w * 0.0375, wy + h * 0.13);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w * 0.24, h * 0.14, w * 0.52, h * 0.09);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(h * 0.052)}px "JetBrains Mono", monospace`;
    ctx.fillText('ULUS MEYDANI · 06', w * 0.27, h * 0.205);
  } else if (kind === 2) {
    // Wedding rings & invitation typography macro (fine serif/mono lines)
    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, w, h);

    // Textured paper card
    ctx.fillStyle = '#faf6ef';
    ctx.fillRect(w * 0.12, h * 0.1, w * 0.76, h * 0.8);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.15, h * 0.14, w * 0.7, h * 0.72);

    ctx.fillStyle = '#1c1917';
    ctx.font = `700 ${Math.round(h * 0.085)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('ZEYNEP & KEREM', w * 0.2, h * 0.34);
    ctx.font = `600 ${Math.round(h * 0.048)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#92400e';
    ctx.fillText('18.07.2026 · SAAT 19:30', w * 0.22, h * 0.45);
    ctx.fillStyle = '#44403c';
    ctx.font = `500 ${Math.round(h * 0.038)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('SALON GÜL BAHÇESİ · ÇANKAYA', w * 0.22, h * 0.54);

    // Interlocking gold rings
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = Math.max(5, w * 0.015);
    ctx.beginPath();
    ctx.arc(w * 0.44, h * 0.71, w * 0.085, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(w * 0.56, h * 0.71, w * 0.085, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 3) {
    // Stage concert / folk musician lighting with sharp strings & mic stand
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.3, w * 0.05, w * 0.5, h * 0.5, w * 0.7);
    bg.addColorStop(0, '#38bdf8');
    bg.addColorStop(0.45, '#1e1b4b');
    bg.addColorStop(1, '#09090b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Stage truss grid
    ctx.strokeStyle = 'rgba(226,232,240,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const x = w * (0.08 + i * 0.09);
      ctx.strokeRect(x, h * 0.06, w * 0.08, h * 0.09);
    }

    // Instrument body & fine parallel strings
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.ellipse(w * 0.36, h * 0.68, w * 0.14, h * 0.18, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(w * 0.44, h * 0.42, w * 0.38, h * 0.05);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.4;
    for (let s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.3, h * (0.64 + s * 0.015));
      ctx.lineTo(w * 0.82, h * (0.425 + s * 0.01));
      ctx.stroke();
    }

    // Crisp license / badge number overlay
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.1, h * 0.8, w * 0.42, h * 0.12);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(w * 0.1, h * 0.8, w * 0.06, h * 0.12);
    ctx.fillStyle = '#09090b';
    ctx.font = `700 ${Math.round(h * 0.062)}px "JetBrains Mono", monospace`;
    ctx.fillText('06 DRV 031', w * 0.18, h * 0.885);
  } else {
    // Evening reception table centerpiece + crisp candles & menu text
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#312e81');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sparkling bokeh + sharp glassware edges
    for (let i = 0; i < 16; i++) {
      const x = w * ((i * 37) % 100) / 100;
      const y = h * (0.1 + ((i * 19) % 45) / 100);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251,191,36,0.65)' : 'rgba(56,189,248,0.5)';
      ctx.beginPath();
      ctx.arc(x, y, w * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine table card & menu lines
    ctx.fillStyle = '#111827';
    ctx.fillRect(w * 0.22, h * 0.28, w * 0.56, h * 0.56);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(w * 0.24, h * 0.31, w * 0.52, h * 0.5);
    ctx.fillStyle = '#ecfdf5';
    ctx.font = `700 ${Math.round(h * 0.065)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(`MASA #${String(variant + 1).padStart(2, '0')}`, w * 0.32, h * 0.48);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 ${Math.round(h * 0.042)}px "JetBrains Mono", monospace`;
    ctx.fillText('ISO 3200 · 1/40s · f/1.8', w * 0.27, h * 0.62);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('DERVİŞ NET TEST KARESİ', w * 0.28, h * 0.72);
  }
}

const DEMO_NAMES_TR = [
  'dugun_01_gelin_damat_portre.jpg',
  'dugun_02_ulus_dis_cekim.jpg',
  'dugun_03_yuzuk_davetiye.jpg',
  'dugun_04_sahne_hareketli.jpg',
  'dugun_05_masa_detay.jpg',
];

const DEMO_NAMES_EN = [
  'wedding_01_couple_portrait.jpg',
  'wedding_02_historic_facade.jpg',
  'wedding_03_rings_invitation.jpg',
  'wedding_04_stage_motion.jpg',
  'wedding_05_reception_detail.jpg',
];

/**
 * Synthesizes 30 realistic blurred camera shots using actual physical Gaussian / Motion blur kernels.
 * No fake pre-rendered sharp images are stored: recovery runs the real deconvolution engine.
 */
export function generateDemoBlurryBatch(lang: Lang, count = 30): BatchPhotoItem[] {
  const items: BatchPhotoItem[] = [];
  const names = lang === 'tr' ? DEMO_NAMES_TR : DEMO_NAMES_EN;

  for (let i = 0; i < count; i++) {
    // First 4 hero cards are larger for crisp split-curtain inspection; remaining 26 keep 30-photo batch blazing fast.
    const w = i < 4 ? 640 : 360;
    const h = i < 4 ? 420 : 240;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;

    drawScene(ctx, w, h, i);
    const sharpData = ctx.getImageData(0, 0, w, h);

    // Apply physical blur: alternate between focus miss (defocus) and camera shake (motion)
    const isMotion = i % 5 === 3;
    const blurRadius = isMotion ? (i < 4 ? 7 : 5) : i < 4 ? 2.1 : 1.7;
    const blurredPixels = applySyntheticBlurRgba(
      sharpData.data,
      w,
      h,
      isMotion ? 'motion' : 'defocus',
      blurRadius,
      18,
    );

    ctx.putImageData(new ImageData(new Uint8ClampedArray(blurredPixels), w, h), 0, 0);
    const beforeSharpness = computeSharpnessScore(blurredPixels, w, h);

    // Small thumbnail for strip
    const thumb = document.createElement('canvas');
    thumb.width = 120;
    thumb.height = 80;
    const tctx = thumb.getContext('2d');
    if (tctx) tctx.drawImage(canvas, 0, 0, 120, 80);

    const baseName =
      i < names.length
        ? names[i]
        : lang === 'tr'
          ? `dugun_${String(i + 1).padStart(2, '0')}_bulanik.jpg`
          : `wedding_${String(i + 1).padStart(2, '0')}_blurry.jpg`;

    items.push({
      id: `demo-${i}-${Date.now()}`,
      name: baseName,
      width: w,
      height: h,
      originalCanvas: canvas,
      originalPixels: blurredPixels,
      beforeSharpness,
      thumbUrl: thumb.toDataURL('image/jpeg', 0.72),
      status: 'pending',
    });
  }

  return items;
}

export async function decodeFileToCanvas(file: File): Promise<{
  canvas: HTMLCanvasElement;
  pixels: Uint8ClampedArray;
  thumbUrl: string;
}> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = url;
    });

    // Cap single-photo browser processing dimension at 2048px to avoid main-thread stalls; local RTX engine handles full 45MP RAW/JPG.
    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;

    const thumb = document.createElement('canvas');
    thumb.width = 120;
    thumb.height = 80;
    const tctx = thumb.getContext('2d');
    if (tctx) tctx.drawImage(canvas, 0, 0, 120, 80);

    return {
      canvas,
      pixels: new Uint8ClampedArray(pixels),
      thumbUrl: thumb.toDataURL('image/jpeg', 0.72),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportCanvasBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
): Promise<Blob> {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = format === 'png' ? undefined : 0.93;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas export failed'));
      },
      mime,
      quality,
    );
  });
}
