import type { DeblurSettings } from './deblurEngine';

export interface LocalEngineStatus {
  ok: boolean;
  device: string;
  gpuName: string;
  vramGb: number | null;
  models: string[];
}

export const DEFAULT_LOCAL_ENGINE_URL = 'http://127.0.0.1:8787';

/**
 * Only invoked on explicit user click ("Connect Local RTX AI") — never runs on page load,
 * preserving strict 0-network-request privacy in default browser mode.
 */
export async function checkLocalEngineHealth(
  baseUrl = DEFAULT_LOCAL_ENGINE_URL,
): Promise<LocalEngineStatus> {
  const clean = baseUrl.replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${clean}/health`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      device?: string;
      gpu_name?: string;
      vram_gb?: number | null;
      models?: string[];
    };
    return {
      ok: true,
      device: data.device ?? 'cpu',
      gpuName: data.gpu_name ?? 'CPU',
      vramGb: data.vram_gb ?? null,
      models: data.models ?? [],
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function deblurViaLocalEngine(
  sourceBlob: Blob,
  filename: string,
  settings: DeblurSettings,
  baseUrl = DEFAULT_LOCAL_ENGINE_URL,
): Promise<Blob> {
  const clean = baseUrl.replace(/\/+$/, '');
  const form = new FormData();
  form.append('file', sourceBlob, filename);
  form.append('mode', settings.blurType === 'motion' ? 'motion' : 'defocus');
  form.append('face_restore', settings.faceRestore ? 'true' : 'false');
  form.append('fidelity', String(settings.faceFidelity));
  form.append('format', settings.format);

  const res = await fetch(`${clean}/deblur`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Local AI engine error (${res.status})`);
  }
  return res.blob();
}
