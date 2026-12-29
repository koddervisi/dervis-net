import {
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Focus,
  Loader2,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import type { Dict } from '../i18n';
import type { BlurPresetId, DeblurSettings } from '../utils/deblurEngine';
import type { LocalEngineStatus } from '../utils/localBridge';

interface ControlPanelProps {
  t: Dict;
  settings: DeblurSettings;
  engineMode: 'browser' | 'local-ai';
  localStatus: LocalEngineStatus | null;
  onSelectPreset: (preset: BlurPresetId) => void;
  onChange: (next: DeblurSettings) => void;
  onSelectEngineMode: (mode: 'browser' | 'local-ai') => void;
  onOpenLocalModal: () => void;
  onDeblurAll: () => void;
  onDownloadZip: () => void;
  onDownloadCurrent: () => void;
  isProcessing: boolean;
  progressDone: number;
  totalCount: number;
  avgGainPct: number;
}

export function ControlPanel({
  t,
  settings,
  engineMode,
  localStatus,
  onSelectPreset,
  onChange,
  onSelectEngineMode,
  onOpenLocalModal,
  onDeblurAll,
  onDownloadZip,
  onDownloadCurrent,
  isProcessing,
  progressDone,
  totalCount,
  avgGainPct,
}: ControlPanelProps) {
  const presets: {
    id: BlurPresetId;
    label: string;
    sub: string;
    icon: typeof Focus;
  }[] = [
    { id: 'defocus', label: t.presetDefocus, sub: t.presetDefocusSub, icon: Focus },
    { id: 'motion', label: t.presetMotion, sub: t.presetMotionSub, icon: Camera },
    { id: 'portrait', label: t.presetPortrait, sub: t.presetPortraitSub, icon: UserCheck },
    { id: 'text', label: t.presetText, sub: t.presetTextSub, icon: FileText },
  ];

  const allDone = totalCount > 0 && progressDone === totalCount && !isProcessing;

  return (
    <aside className="flex flex-col gap-2.5 rounded-xl border border-[#232936] bg-[#12161E] p-3">
      {/* Processing Engine Toggle (Browser 0-Byte vs Local RTX GPU AI) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-mono text-[10px] font-bold tracking-wider text-[#9AA4B2] uppercase">
            {t.engineLabel}
          </span>
          <button
            type="button"
            data-testid="btn-local-ai-modal"
            onClick={onOpenLocalModal}
            className="font-mono text-[10px] font-semibold text-amber-300 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-200"
          >
            {localStatus?.ok ? `${t.engineLocalConnected}: ${localStatus.gpuName}` : t.engineLocalSetup}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#232936] bg-[#0B0D11] p-1">
          <button
            type="button"
            data-testid="engine-browser"
            onClick={() => onSelectEngineMode('browser')}
            className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition ${
              engineMode === 'browser'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-[#9AA4B2] hover:text-[#F3F5F8]'
            }`}
          >
            {t.engineBrowser}
          </button>
          <button
            type="button"
            data-testid="engine-local-ai"
            onClick={() => {
              if (localStatus?.ok) onSelectEngineMode('local-ai');
              else onOpenLocalModal();
            }}
            className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-bold transition ${
              engineMode === 'local-ai'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-[#9AA4B2] hover:text-[#F3F5F8]'
            }`}
          >
            <Cpu className="h-3 w-3" />
            <span>{t.engineLocalAi}</span>
          </button>
        </div>
      </div>

      {/* Blur Presets */}
      <div>
        <div className="mb-1.5 font-mono text-[10px] font-bold tracking-wider text-[#9AA4B2] uppercase">
          {t.presetTitle}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {presets.map((p) => {
            const Icon = p.icon;
            const active = settings.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`preset-${p.id}`}
                onClick={() => onSelectPreset(p.id)}
                className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-[#F3F5F8]'
                    : 'border-[#232936] bg-[#161B25] text-[#9AA4B2] hover:border-[#323B4D] hover:text-[#F3F5F8]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-emerald-300' : 'text-[#647084]'}`} />
                  <span>{p.label}</span>
                </div>
                <span className="mt-0.5 text-[10px] text-[#647084]">{p.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tuning Sliders */}
      <div className="flex flex-col gap-2 rounded-lg border border-[#232936] bg-[#0B0D11]/80 p-2.5">
        {engineMode === 'browser' ? (
          <>
            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9AA4B2]">
                  {settings.blurType === 'motion' ? t.lengthLabel : t.radiusLabel}
                </span>
                <span className="font-mono font-bold text-emerald-300">
                  {settings.blurType === 'motion'
                    ? `${Math.round(settings.radius)} px`
                    : `${settings.radius.toFixed(1)} px`}
                </span>
              </div>
              <input
                type="range"
                data-testid="slider-radius"
                min={settings.blurType === 'motion' ? 3 : 0.8}
                max={settings.blurType === 'motion' ? 15 : 3.4}
                step={settings.blurType === 'motion' ? 1 : 0.1}
                value={settings.radius}
                onChange={(e) => onChange({ ...settings, radius: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />
            </label>

            {settings.blurType === 'motion' && (
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#9AA4B2]">{t.angleLabel}</span>
                  <span className="font-mono font-bold text-emerald-300">{settings.angleDeg}°</span>
                </div>
                <input
                  type="range"
                  data-testid="slider-angle"
                  min={0}
                  max={180}
                  step={3}
                  value={settings.angleDeg}
                  onChange={(e) => onChange({ ...settings, angleDeg: Number(e.target.value) })}
                  className="h-1.5 w-full cursor-pointer accent-emerald-400"
                />
              </label>
            )}

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9AA4B2]">{t.iterationsLabel}</span>
                <span className="font-mono font-bold text-emerald-300">{settings.iterations}×</span>
              </div>
              <input
                type="range"
                data-testid="slider-iterations"
                min={4}
                max={14}
                step={1}
                value={settings.iterations}
                onChange={(e) => onChange({ ...settings, iterations: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9AA4B2]">{t.denoiseLabel}</span>
                <span className="font-mono font-bold text-emerald-300">{settings.denoise}%</span>
              </div>
              <input
                type="range"
                data-testid="slider-denoise"
                min={0}
                max={55}
                step={2}
                value={settings.denoise}
                onChange={(e) => onChange({ ...settings, denoise: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#9AA4B2]">{t.strengthLabel}</span>
                <span className="font-mono font-bold text-emerald-300">{settings.strength}%</span>
              </div>
              <input
                type="range"
                data-testid="slider-strength"
                min={25}
                max={100}
                step={5}
                value={settings.strength}
                onChange={(e) => onChange({ ...settings, strength: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />
            </label>
          </>
        ) : (
          <>
            <label className="flex items-center justify-between text-xs text-[#F3F5F8]">
              <span>{t.faceRestoreLabel}</span>
              <input
                type="checkbox"
                checked={settings.faceRestore}
                onChange={(e) => onChange({ ...settings, faceRestore: e.target.checked })}
                className="h-4 w-4 accent-amber-400"
              />
            </label>

            {settings.faceRestore && (
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#9AA4B2]">{t.fidelityLabel}</span>
                  <span className="font-mono font-bold text-amber-300">
                    {Math.round(settings.faceFidelity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={0.95}
                  step={0.05}
                  value={settings.faceFidelity}
                  onChange={(e) => onChange({ ...settings, faceFidelity: Number(e.target.value) })}
                  className="h-1.5 w-full cursor-pointer accent-amber-400"
                />
              </label>
            )}
          </>
        )}

        {/* Export format selector */}
        <div className="mt-0.5 flex items-center justify-between border-t border-[#232936] pt-2">
          <span className="text-[11px] text-[#9AA4B2]">{t.formatLabel}</span>
          <div className="flex gap-1 font-mono text-[11px]">
            <button
              type="button"
              data-testid="fmt-jpg"
              onClick={() => onChange({ ...settings, format: 'jpg' })}
              className={`rounded px-2 py-0.5 font-bold ${
                settings.format === 'jpg'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-[#161B25] text-[#9AA4B2]'
              }`}
            >
              JPG
            </button>
            <button
              type="button"
              data-testid="fmt-png"
              onClick={() => onChange({ ...settings, format: 'png' })}
              className={`rounded px-2 py-0.5 font-bold ${
                settings.format === 'png'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-[#161B25] text-[#9AA4B2]'
              }`}
            >
              PNG
            </button>
          </div>
        </div>
      </div>

      {/* Primary Batch Deblur Action */}
      <button
        type="button"
        data-testid="btn-deblur-all"
        disabled={isProcessing || totalCount === 0}
        onClick={onDeblurAll}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-[#05140E] shadow-[0_6px_22px_rgba(16,185,129,0.32)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isProcessing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              {t.deblurWorkingBtn} ({progressDone}/{totalCount})
            </span>
          </>
        ) : (
          <>
            <Wand2 className="h-4 w-4" />
            <span>
              {totalCount} {t.deblurAllBtn}
            </span>
          </>
        )}
      </button>

      {/* Progress Bar during processing */}
      {isProcessing && totalCount > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#232936]">
          <div
            style={{ width: `${Math.round((progressDone / totalCount) * 100)}%` }}
            className="h-full bg-emerald-400 transition-all duration-150"
          />
        </div>
      )}

      {/* Batch Complete Ready Banner + ZIP Download */}
      {allDone && (
        <div
          data-testid="result-ready-banner"
          className="flex flex-col gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.readyBannerTitle}</span>
            </div>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
              +{avgGainPct}%
            </span>
          </div>
          <div className="text-[10px] text-[#9AA4B2]">{t.readyBannerSub}</div>
          <button
            type="button"
            data-testid="btn-download-zip"
            onClick={onDownloadZip}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-extrabold text-[#0B0D11] transition hover:bg-amber-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {t.downloadZip} ({totalCount})
            </span>
          </button>
        </div>
      )}

      {!allDone && (
        <button
          type="button"
          data-testid="btn-download-one"
          onClick={onDownloadCurrent}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#283040] bg-[#161B25] px-3 py-2 text-xs font-semibold text-[#F3F5F8] transition hover:border-emerald-400/50 hover:text-emerald-300"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span>{t.downloadOne}</span>
        </button>
      )}
    </aside>
  );
}
