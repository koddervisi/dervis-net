import { useState } from 'react';
import { Check, CheckCircle2, Copy, Cpu, Loader2, X, AlertCircle } from 'lucide-react';
import type { Dict } from '../i18n';
import {
  checkLocalEngineHealth,
  DEFAULT_LOCAL_ENGINE_URL,
  type LocalEngineStatus,
} from '../utils/localBridge';

interface LocalEngineModalProps {
  t: Dict;
  open: boolean;
  engineUrl: string;
  onChangeUrl: (url: string) => void;
  onConnected: (status: LocalEngineStatus) => void;
  onClose: () => void;
}

const LAUNCH_CMD = `git clone https://github.com/koddervisi/dervis-net.git
cd dervis-net\\local-engine
baslat.bat`;

export function LocalEngineModal({
  t,
  open,
  engineUrl,
  onChangeUrl,
  onConnected,
  onClose,
}: LocalEngineModalProps) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okStatus, setOkStatus] = useState<LocalEngineStatus | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleTest = async () => {
    setChecking(true);
    setError(null);
    setOkStatus(null);
    try {
      const status = await checkLocalEngineHealth(engineUrl || DEFAULT_LOCAL_ENGINE_URL);
      setOkStatus(status);
      onConnected(status);
    } catch {
      setError(t.modalConnectErr);
    } finally {
      setChecking(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(LAUNCH_CMD);
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-[#323B4D] bg-[#12161E] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F3F5F8]">{t.modalTitle}</h2>
              <p className="mt-0.5 text-xs text-[#9AA4B2]">{t.modalSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.modalClose}
            className="rounded-lg p-1 text-[#9AA4B2] hover:bg-[#161B25] hover:text-[#F3F5F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Included Open-Source Models */}
        <div className="mt-4 rounded-xl border border-[#232936] bg-[#0B0D11] p-3">
          <div className="mb-2 font-mono text-[10px] font-bold tracking-wider text-amber-300 uppercase">
            {t.modalModelsTitle}
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[#9AA4B2]">
            <li>
              <span className="text-[#F3F5F8]">Restormer (Defocus)</span> — Odak kaçması / lens flu kurtarma
            </li>
            <li>
              <span className="text-[#F3F5F8]">NAFNet-REDS (Motion)</span> — El titremesi & hareket bulanıklığı
            </li>
            <li>
              <span className="text-[#F3F5F8]">CodeFormer + YuNet</span> — Gelin/damat yüz hatlarını koruyarak netleştirme
            </li>
          </ul>
        </div>

        {/* Launch Command */}
        <div className="mt-3 rounded-xl border border-[#232936] bg-[#0B0D11] p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold tracking-wider text-[#9AA4B2] uppercase">
              {t.modalCmdTitle}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 rounded border border-[#283040] bg-[#161B25] px-2 py-0.5 font-mono text-[10px] text-[#F3F5F8] hover:border-emerald-400/50"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? t.modalCopied : t.modalCopy}</span>
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300">
            {LAUNCH_CMD}
          </pre>
        </div>

        {/* Connection Tester */}
        <div className="mt-3 flex flex-col gap-2">
          <label className="text-xs font-semibold text-[#9AA4B2]">{t.modalUrlLabel}</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={engineUrl}
              onChange={(e) => onChangeUrl(e.target.value)}
              className="flex-1 rounded-lg border border-[#283040] bg-[#0B0D11] px-3 py-2 font-mono text-xs text-[#F3F5F8] focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={checking}
              onClick={handleTest}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#05140E] hover:bg-emerald-400 disabled:opacity-50"
            >
              {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{checking ? t.modalChecking : t.modalConnectBtn}</span>
            </button>
          </div>

          {okStatus && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-2 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {t.modalConnectedOk} ({okStatus.gpuName})
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
