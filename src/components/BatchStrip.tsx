import { CheckCircle2, ImagePlus, Loader2 } from 'lucide-react';
import type { Dict } from '../i18n';
import { computeGainPercent } from '../utils/deblurEngine';
import type { BatchPhotoItem } from '../utils/demoBatch';

interface BatchStripProps {
  t: Dict;
  items: BatchPhotoItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddMore: () => void;
}

export function BatchStrip({
  t,
  items,
  selectedId,
  onSelect,
  onAddMore,
}: BatchStripProps) {
  const doneCount = items.filter((x) => x.status === 'done').length;

  return (
    <div
      data-testid="batch-strip"
      className="rounded-xl border border-[#232936] bg-[#12161E] px-3 py-2"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#F3F5F8]">{t.batchCount}</span>
          <span
            data-testid="batch-counter"
            className="rounded-md border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300"
          >
            {doneCount} / {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onAddMore}
          className="flex items-center gap-1 rounded-lg border border-[#283040] bg-[#161B25] px-2 py-1 text-[11px] font-semibold text-[#9AA4B2] transition hover:border-emerald-400/50 hover:text-emerald-300"
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>{t.addMore}</span>
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((item, idx) => {
          const isSelected = item.id === selectedId;
          const gain =
            item.status === 'done' && item.afterSharpness != null
              ? computeGainPercent(item.beforeSharpness, item.afterSharpness)
              : null;

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`batch-item-${idx}`}
              onClick={() => onSelect(item.id)}
              className={`group relative flex w-[104px] shrink-0 flex-col overflow-hidden rounded-lg border bg-[#0B0D11] p-1 text-left transition ${
                isSelected
                  ? 'border-emerald-400 ring-1 ring-emerald-400/50'
                  : 'border-[#232936] hover:border-[#323B4D]'
              }`}
            >
              <div className="relative h-14 w-full overflow-hidden rounded bg-black">
                <img
                  src={item.thumbUrl}
                  alt={item.name}
                  className="h-full w-full object-cover"
                />
                {item.status === 'working' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/65">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                  </div>
                )}
                {item.status === 'done' && (
                  <span className="absolute right-1 bottom-1 flex items-center gap-0.5 rounded bg-emerald-500/90 px-1 py-0.5 font-mono text-[9px] font-bold text-[#05140E]">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {gain != null && gain > 0 ? `+${gain}%` : t.statusDone}
                  </span>
                )}
                <span className="absolute top-1 left-1 rounded bg-black/75 px-1 font-mono text-[9px] text-zinc-200">
                  #{idx + 1}
                </span>
              </div>
              <span className="mt-1 truncate font-mono text-[10px] text-[#9AA4B2]">
                {item.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
