import { Leaf, Mountain, Trash2 } from "lucide-react";
import type { SavedDiscovery } from "../types.ts";

interface FieldLogPanelProps {
  entries: SavedDiscovery[];
  onOpenEntry: (entry: SavedDiscovery) => void;
  onDeleteEntry: (id: string) => void;
}

function formatDateSl(ts: number): string {
  return new Intl.DateTimeFormat("sl-SI", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

export function FieldLogPanel({
  entries,
  onOpenEntry,
  onDeleteEntry,
}: FieldLogPanelProps) {
  if (entries.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0e1216] border border-[#f4f2ed]/10 text-[#a8b2bd]">
          <Leaf className="h-5 w-5" />
        </div>
        <h3 className="font-display text-sm font-semibold text-[#f4f2ed]">
          Dnevnik je še prazen
        </h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#a8b2bd]">
          Shrani identificirane rastline ali označene vrhove s terena in vedno bodo pri roki v tej napravi.
        </p>
      </div>
    );
  }

  return (
    <div className="alpine-scroll h-full overflow-y-auto divide-y divide-[#f4f2ed]/8">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/5"
        >
          <button
            type="button"
            onClick={() => onOpenEntry(entry)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
          >
            {entry.imageDataUrl ? (
              <img
                src={entry.imageDataUrl}
                alt={entry.title}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-xl object-cover bg-[#0e1216]"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0e1216] border border-[#f4f2ed]/10 text-[#e5a93c]">
                {entry.type === "peak" ? (
                  <Mountain className="h-5 w-5" />
                ) : (
                  <Leaf className="h-5 w-5 text-[#4aa376]" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-[#f4f2ed]">
                {entry.title}
              </div>
              <div className="truncate text-xs text-[#a8b2bd]">
                {entry.subtitle}
              </div>
              <div className="mt-0.5 text-[11px] text-[#7c8794] font-mono tabular-nums">
                {formatDateSl(entry.timestamp)}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onDeleteEntry(entry.id)}
            aria-label={`Izbriši ${entry.title}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#7c8794] transition-colors hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
