import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react';
import type { Dict } from '../i18n';
import { computeGainPercent } from '../utils/deblurEngine';

interface CompareStageProps {
  t: Dict;
  filename: string;
  width: number;
  height: number;
  originalCanvas: HTMLCanvasElement;
  restoredCanvas: HTMLCanvasElement;
  beforeSharpness: number;
  afterSharpness: number;
  splitPct: number;
  onSplitChange: (pct: number) => void;
}

export function CompareStage({
  t,
  filename,
  width,
  height,
  originalCanvas,
  restoredCanvas,
  beforeSharpness,
  afterSharpness,
  splitPct,
  onSplitChange,
}: CompareStageProps) {
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const c = beforeCanvasRef.current;
    if (!c) return;
    c.width = originalCanvas.width;
    c.height = originalCanvas.height;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(originalCanvas, 0, 0);
  }, [originalCanvas]);

  useEffect(() => {
    const c = afterCanvasRef.current;
    if (!c) return;
    c.width = restoredCanvas.width;
    c.height = restoredCanvas.height;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(restoredCanvas, 0, 0);
  }, [restoredCanvas]);

  const updateFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    onSplitChange(Math.max(2, Math.min(98, Math.round(raw))));
  };

  const gainPct = computeGainPercent(beforeSharpness, afterSharpness);

  return (
    <section className="flex min-w-0 flex-col gap-2">
      {/* Compact photo metadata + real sharpness readout strip */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#232936] bg-[#12161E] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-xs font-semibold text-[#F3F5F8]">{filename}</span>
          <span className="shrink-0 rounded-md border border-[#232936] bg-[#161B25] px-1.5 py-0.5 font-mono text-[10px] text-[#9AA4B2]">
            {width}×{height}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            data-testid="sharpness-badge"
            className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300"
          >
            {t.sharpnessGain}: {gainPct >= 0 ? `+${gainPct}%` : `${gainPct}%`}
          </span>
          <button
            type="button"
            data-testid="btn-zoom"
            onClick={() => setZoomed((z) => !z)}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
              zoomed
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-[#283040] bg-[#161B25] text-[#9AA4B2] hover:text-[#F3F5F8]'
            }`}
          >
            {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
            <span>{zoomed ? t.zoomOff : t.zoomOn}</span>
          </button>
        </div>
      </div>

      {/* Interactive Before / After Split Curtain */}
      <div className="relative flex h-[452px] items-center justify-center overflow-hidden rounded-xl border border-[#232936] bg-[#12161E] p-2.5">
        <div
          ref={stageRef}
          data-testid="compare-stage"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            updateFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            if (dragging) {
              e.currentTarget.releasePointerCapture(e.pointerId);
              setDragging(false);
            }
          }}
          onPointerCancel={() => setDragging(false)}
          style={{ aspectRatio: `${width} / ${height}` }}
          className="relative max-h-full max-w-full cursor-ew-resize select-none overflow-hidden rounded-lg border border-[#323B4D] bg-black shadow-2xl"
        >
          {/* Restored (After) layer */}
          <canvas
            ref={afterCanvasRef}
            data-testid="canvas-after"
            className={`block h-full w-full object-contain transition-transform duration-200 ${
              zoomed ? 'scale-[2]' : 'scale-100'
            }`}
          />

          {/* Original Blurry (Before) clipped layer */}
          <canvas
            ref={beforeCanvasRef}
            data-testid="canvas-before"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            className={`pointer-events-none absolute inset-0 block h-full w-full object-contain transition-transform duration-200 ${
              zoomed ? 'scale-[2]' : 'scale-100'
            }`}
          />

          {/* Corner Before / After labels with live Laplacian scores */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-rose-500/40 bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-rose-300 backdrop-blur-sm">
            {t.beforeTag} · {beforeSharpness.toFixed(1)}
          </div>
          <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-emerald-400/50 bg-emerald-500/25 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-emerald-200 backdrop-blur-sm">
            {t.afterTag} · {afterSharpness.toFixed(1)}
          </div>

          {/* Vertical Split Curtain Line + Handle */}
          <div
            style={{ left: `${splitPct}%` }}
            className="pointer-events-none absolute inset-y-0 -translate-x-1/2"
          >
            <div className="h-full w-[2px] bg-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.9)]" />
            <div
              role="slider"
              tabIndex={0}
              aria-label={t.dragHint}
              aria-valuemin={2}
              aria-valuemax={98}
              aria-valuenow={splitPct}
              data-testid="split-handle"
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') onSplitChange(Math.max(2, splitPct - 5));
                if (e.key === 'ArrowRight') onSplitChange(Math.min(98, splitPct + 5));
              }}
              className="pointer-events-auto absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-emerald-300 bg-[#0B0D11]/95 text-emerald-300 shadow-[0_4px_18px_rgba(0,0,0,0.75)] transition-transform hover:scale-105"
            >
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/70 px-2.5 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur-sm">
            ← {t.dragHint} →
          </div>
        </div>
      </div>
    </section>
  );
}
