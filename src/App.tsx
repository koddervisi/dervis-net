import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { ImagePlus, ShieldCheck, Sparkles } from 'lucide-react';
import { BatchStrip } from './components/BatchStrip';
import { CompareStage } from './components/CompareStage';
import { ControlPanel } from './components/ControlPanel';
import { LocalEngineModal } from './components/LocalEngineModal';
import { TopBar } from './components/TopBar';
import { detectInitialLang, I18N, type Lang } from './i18n';
import {
  buildOutputFilename,
  computeGainPercent,
  computeSharpnessScore,
  deblurRgba,
  PRESET_CONFIGS,
  type BlurPresetId,
  type DeblurSettings,
} from './utils/deblurEngine';
import {
  decodeFileToCanvas,
  exportCanvasBlob,
  generateDemoBlurryBatch,
  type BatchPhotoItem,
} from './utils/demoBatch';
import {
  deblurViaLocalEngine,
  DEFAULT_LOCAL_ENGINE_URL,
  type LocalEngineStatus,
} from './utils/localBridge';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function pixelsToCanvas(pixels: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
  }
  return c;
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectInitialLang());
  const [items, setItems] = useState<BatchPhotoItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<DeblurSettings>({ ...PRESET_CONFIGS.defocus });
  const [splitPct, setSplitPct] = useState(48);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Local RTX GPU AI bridge state (never auto-pings on mount)
  const [engineMode, setEngineMode] = useState<'browser' | 'local-ai'>('browser');
  const [localUrl, setLocalUrl] = useState(DEFAULT_LOCAL_ENGINE_URL);
  const [localStatus, setLocalStatus] = useState<LocalEngineStatus | null>(null);
  const [localModalOpen, setLocalModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const t = I18N[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleLangChange = (next: Lang) => {
    setLang(next);
    try {
      localStorage.setItem('dervis-net-lang', next);
    } catch {
      // ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('lang', next);
    window.history.replaceState({}, '', url.toString());
  };

  const handleLoadDemo = () => {
    const batch = generateDemoBlurryBatch(lang, 30);
    setItems(batch);
    setSelectedId(batch[0]?.id ?? null);
    setSettings({ ...PRESET_CONFIGS.defocus });
    setSplitPct(48);
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming: BatchPhotoItem[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      try {
        const { canvas, pixels, thumbUrl } = await decodeFileToCanvas(f);
        incoming.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: f.name,
          width: canvas.width,
          height: canvas.height,
          originalCanvas: canvas,
          originalPixels: pixels,
          beforeSharpness: computeSharpnessScore(pixels, canvas.width, canvas.height),
          thumbUrl,
          status: 'pending',
        });
      } catch {
        // skip unreadable non-image files
      }
    }
    if (incoming.length > 0) {
      setItems((prev) => [...prev, ...incoming]);
      setSelectedId((cur) => cur ?? incoming[0].id);
    }
  };

  const selectedItem = useMemo(() => {
    if (items.length === 0) return null;
    return items.find((x) => x.id === selectedId) ?? items[0];
  }, [items, selectedId]);

  // Live instant preview on the currently inspected photo using real Richardson-Lucy math
  const livePreview = useMemo(() => {
    if (!selectedItem) return null;
    if (selectedItem.status === 'done' && selectedItem.restoredCanvas && selectedItem.afterSharpness != null) {
      return {
        canvas: selectedItem.restoredCanvas,
        afterSharpness: selectedItem.afterSharpness,
      };
    }
    const pixels = deblurRgba(
      selectedItem.originalPixels,
      selectedItem.width,
      selectedItem.height,
      settings,
    );
    return {
      canvas: pixelsToCanvas(pixels, selectedItem.width, selectedItem.height),
      afterSharpness: computeSharpnessScore(pixels, selectedItem.width, selectedItem.height),
    };
  }, [selectedItem, settings]);

  const markQueueStale = () => {
    setItems((prev) =>
      prev.map((x) => ({
        ...x,
        status: 'pending',
        restoredCanvas: undefined,
        afterSharpness: undefined,
        outputBlob: undefined,
        outputName: undefined,
      })),
    );
  };

  const handleSelectPreset = (preset: BlurPresetId) => {
    setSettings((prev) => ({
      ...PRESET_CONFIGS[preset],
      format: prev.format,
    }));
    markQueueStale();
  };

  const handleSettingsChange = (next: DeblurSettings) => {
    setSettings(next);
    markQueueStale();
  };

  const handleDeblurAll = async () => {
    if (items.length === 0 || isProcessing) return;
    setIsProcessing(true);
    const working = [...items];

    for (let i = 0; i < working.length; i++) {
      const cur = working[i];
      working[i] = { ...cur, status: 'working' };
      setItems([...working]);
      // Yield a paint frame so the progress bar and thumbnails stay responsive across 30+ photos.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

      try {
        let outCanvas: HTMLCanvasElement;
        let outBlob: Blob;
        let afterSharpness: number;

        if (engineMode === 'local-ai' && localStatus?.ok) {
          const srcBlob = await exportCanvasBlob(cur.originalCanvas, 'png');
          outBlob = await deblurViaLocalEngine(srcBlob, cur.name, settings, localUrl);
          const decoded = await decodeFileToCanvas(new File([outBlob], cur.name));
          outCanvas = decoded.canvas;
          afterSharpness = computeSharpnessScore(decoded.pixels, decoded.canvas.width, decoded.canvas.height);
        } else {
          const restoredPixels = deblurRgba(cur.originalPixels, cur.width, cur.height, settings);
          outCanvas = pixelsToCanvas(restoredPixels, cur.width, cur.height);
          afterSharpness = computeSharpnessScore(restoredPixels, cur.width, cur.height);
          outBlob = await exportCanvasBlob(outCanvas, settings.format);
        }

        working[i] = {
          ...cur,
          status: 'done',
          restoredCanvas: outCanvas,
          afterSharpness,
          outputBlob: outBlob,
          outputName: buildOutputFilename(cur.name, settings.format),
          usedEngine: engineMode,
        };
      } catch (err) {
        working[i] = { ...cur, status: 'error', errorMsg: String(err) };
      }

      setItems([...working]);
    }

    setIsProcessing(false);
  };

  const handleDownloadCurrent = async () => {
    if (!selectedItem || !livePreview) return;
    const blob =
      selectedItem.outputBlob ?? (await exportCanvasBlob(livePreview.canvas, settings.format));
    const filename =
      selectedItem.outputName ?? buildOutputFilename(selectedItem.name, settings.format);
    triggerDownload(blob, filename);
  };

  const handleDownloadZip = async () => {
    const ready = items.filter((x) => x.status === 'done' && x.outputBlob && x.outputName);
    if (ready.length === 0) return;
    if (ready.length === 1) {
      triggerDownload(ready[0].outputBlob!, ready[0].outputName!);
      return;
    }

    const zip = new JSZip();
    const used = new Set<string>();
    for (const item of ready) {
      let name = item.outputName!;
      let n = 1;
      while (used.has(name)) {
        const dot = item.outputName!.lastIndexOf('.');
        name = `${item.outputName!.slice(0, dot)}-${n}${item.outputName!.slice(dot)}`;
        n++;
      }
      used.add(name);
      zip.file(name, item.outputBlob!);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, t.zipFilename);
  };

  const doneItems = items.filter((x) => x.status === 'done');
  const avgGainPct = useMemo(() => {
    if (doneItems.length === 0) return 0;
    const sum = doneItems.reduce(
      (acc, x) => acc + computeGainPercent(x.beforeSharpness, x.afterSharpness ?? x.beforeSharpness),
      0,
    );
    return Math.round(sum / doneItems.length);
  }, [doneItems]);

  return (
    <div className="studio-grid-bg flex min-h-screen flex-col">
      <TopBar
        lang={lang}
        t={t}
        onLangChange={handleLangChange}
        onLoadDemo={handleLoadDemo}
        onClear={() => {
          setItems([]);
          setSelectedId(null);
        }}
        onDownloadZip={handleDownloadZip}
        hasItems={items.length > 0}
        hasRestored={doneItems.length > 0}
        doneCount={doneItems.length}
        totalCount={items.length}
      />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <main className="mx-auto flex w-full max-w-[990px] flex-1 flex-col px-3 py-2.5">
        {!selectedItem || !livePreview ? (
          <div className="my-auto flex flex-col items-center text-center">
            <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight text-[#F3F5F8] sm:text-4xl">
              {t.heroTitleA}{' '}
              <span className="text-emerald-400">{t.heroTitleAccent}</span>
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm text-[#9AA4B2] sm:text-base">{t.heroSub}</p>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`mt-6 flex w-full max-w-2xl flex-col items-center rounded-2xl border-2 border-dashed p-8 transition ${
                dragActive
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-[#323B4D] bg-[#12161E]/95 hover:border-emerald-500/50'
              }`}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400">
                <ImagePlus className="h-7 w-7" />
              </div>
              <div className="mt-4 text-base font-bold text-[#F3F5F8]">{t.dropTitle}</div>
              <div className="mt-1 font-mono text-xs text-[#9AA4B2]">{t.dropSub}</div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-[#323B4D] bg-[#161B25] px-5 py-2.5 text-sm font-bold text-[#F3F5F8] transition hover:border-emerald-400/50 hover:text-emerald-300"
                >
                  {t.selectPhotos}
                </button>
                <button
                  type="button"
                  data-testid="btn-hero-demo"
                  onClick={handleLoadDemo}
                  className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-[#05140E] shadow-[0_6px_22px_rgba(16,185,129,0.35)] transition hover:bg-emerald-400"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{t.loadDemoHero}</span>
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 font-mono text-xs text-[#9AA4B2]">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>{t.privacyFoot}</span>
            </div>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-[1fr_296px]">
            <div className="flex min-w-0 flex-col gap-2.5">
              <CompareStage
                t={t}
                filename={selectedItem.name}
                width={selectedItem.width}
                height={selectedItem.height}
                originalCanvas={selectedItem.originalCanvas}
                restoredCanvas={livePreview.canvas}
                beforeSharpness={selectedItem.beforeSharpness}
                afterSharpness={livePreview.afterSharpness}
                splitPct={splitPct}
                onSplitChange={setSplitPct}
              />
              <BatchStrip
                t={t}
                items={items}
                selectedId={selectedItem.id}
                onSelect={setSelectedId}
                onAddMore={() => fileInputRef.current?.click()}
              />
            </div>

            <ControlPanel
              t={t}
              settings={settings}
              engineMode={engineMode}
              localStatus={localStatus}
              onSelectPreset={handleSelectPreset}
              onChange={handleSettingsChange}
              onSelectEngineMode={setEngineMode}
              onOpenLocalModal={() => setLocalModalOpen(true)}
              onDeblurAll={handleDeblurAll}
              onDownloadZip={handleDownloadZip}
              onDownloadCurrent={handleDownloadCurrent}
              isProcessing={isProcessing}
              progressDone={doneItems.length}
              totalCount={items.length}
              avgGainPct={avgGainPct}
            />
          </div>
        )}
      </main>

      <LocalEngineModal
        t={t}
        open={localModalOpen}
        engineUrl={localUrl}
        onChangeUrl={setLocalUrl}
        onConnected={(status) => {
          setLocalStatus(status);
          setEngineMode('local-ai');
        }}
        onClose={() => setLocalModalOpen(false)}
      />
    </div>
  );
}
