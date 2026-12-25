import { X, Bookmark, BookmarkCheck, ShieldAlert, Leaf, AlertTriangle, CheckCircle2, Info, RotateCcw } from "lucide-react";
import type { IdentificationResult, SafetyLevel } from "../types.ts";

interface IdentifyModalProps {
  imageDataUrl: string | null;
  isLoading: boolean;
  error: string | null;
  result: IdentificationResult | null;
  isSaved: boolean;
  onSave: () => void;
  onRetry: () => void;
  onClose: () => void;
}

function SafetyIndicator({ level, note }: { level: SafetyLevel; note: string }) {
  if (!note) return null;

  const styles: Record<SafetyLevel, { cls: string; label: string; Icon: typeof Leaf }> = {
    safe: {
      cls: "border-[#4aa376]/30 bg-[#4aa376]/12 text-[#b8e5cc]",
      label: "Varno / užitno",
      Icon: CheckCircle2,
    },
    protected: {
      cls: "border-[#e5a93c]/35 bg-[#e5a93c]/12 text-[#f6d99a]",
      label: "Zaščitena vrsta",
      Icon: ShieldAlert,
    },
    caution: {
      cls: "border-amber-400/35 bg-amber-400/12 text-amber-200",
      label: "Previdno",
      Icon: AlertTriangle,
    },
    toxic: {
      cls: "border-rose-400/40 bg-rose-500/15 text-rose-200",
      label: "Strupeno / nevarno",
      Icon: AlertTriangle,
    },
    neutral: {
      cls: "border-[#f4f2ed]/15 bg-[#f4f2ed]/6 text-[#d2d9e0]",
      label: "Opomba",
      Icon: Info,
    },
  };

  const { cls, label, Icon } = styles[level] ?? styles.neutral;

  return (
    <div className={`rounded-xl border px-3.5 py-2.5 text-sm ${cls}`}>
      <div className="flex items-center gap-2 font-semibold text-xs mb-1">
        <Icon className="h-4 w-4 shrink-0" />
        <span>{label}</span>
      </div>
      <p className="leading-relaxed text-xs opacity-95">{note}</p>
    </div>
  );
}

export function IdentifyModal({
  imageDataUrl,
  isLoading,
  error,
  result,
  isSaved,
  onSave,
  onRetry,
  onClose,
}: IdentifyModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Rezultat prepoznave narave"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#f4f2ed]/12 bg-[#151b21] text-[#f4f2ed] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1.5 w-10 rounded-full bg-[#f4f2ed]/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f4f2ed]/10 px-5 py-3.5">
          <h2 className="font-display text-base font-semibold tracking-tight">
            Prepoznava narave
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zapri"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#a8b2bd] transition-colors hover:bg-white/10 hover:text-[#f4f2ed] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="alpine-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {imageDataUrl && (
            <div className="relative overflow-hidden rounded-xl bg-[#0e1216] aspect-[4/3]">
              <img
                src={imageDataUrl}
                alt="Zajeta fotografija za prepoznavo"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          {isLoading && (
            <div className="space-y-3 py-4">
              <div className="flex items-center gap-3 text-sm font-medium text-[#e5a93c]">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#e5a93c]/30 border-t-[#e5a93c]" />
                <span>Analiziram fotografijo in iščem vrsto...</span>
              </div>
              <div className="h-6 w-2/3 animate-pulse rounded bg-white/8" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-white/6" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-white/6" />
            </div>
          )}

          {!isLoading && error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 p-4 text-sm text-rose-200 space-y-3">
              <p className="leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#f4f2ed]/12 px-4 py-2 text-xs font-semibold text-[#f4f2ed] transition-colors hover:bg-[#f4f2ed]/20 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Poskusi znova</span>
              </button>
            </div>
          )}

          {!isLoading && result && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#a8b2bd] mb-1">
                  <span>{result.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Zanesljivost: {result.confidence}</span>
                </div>
                <h3 className="font-display text-2xl font-semibold tracking-tight text-[#f4f2ed] leading-tight">
                  {result.commonName}
                </h3>
                {result.scientificName && (
                  <p className="mt-0.5 text-sm italic text-[#a8b2bd]">
                    {result.scientificName}
                  </p>
                )}
              </div>

              <SafetyIndicator level={result.safetyLevel} note={result.safetyNote} />

              <p className="text-sm leading-relaxed text-[#e6e9ec]">
                {result.description}
              </p>

              {result.habitat && (
                <div className="border-t border-[#f4f2ed]/10 pt-3">
                  <h4 className="text-xs font-semibold text-[#a8b2bd] mb-1">
                    Rastišče in pojavljanje
                  </h4>
                  <p className="text-sm leading-relaxed text-[#dce1e6]">
                    {result.habitat}
                  </p>
                </div>
              )}

              {result.characteristics.length > 0 && (
                <div className="border-t border-[#f4f2ed]/10 pt-3">
                  <h4 className="text-xs font-semibold text-[#a8b2bd] mb-2">
                    Značilnosti za prepoznavo
                  </h4>
                  <ul className="space-y-1.5 text-sm text-[#dce1e6]">
                    {result.characteristics.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#e5a93c] shrink-0" />
                        <span className="leading-snug">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.interestingFact && (
                <div className="rounded-xl bg-[#0e1216]/70 px-4 py-3 border border-[#f4f2ed]/8">
                  <h4 className="text-xs font-semibold text-[#e5a93c] mb-1">
                    Zanimivost
                  </h4>
                  <p className="text-xs leading-relaxed text-[#d2d9e0]">
                    {result.interestingFact}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#f4f2ed]/10 bg-[#151b21] px-5 py-3.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium text-[#a8b2bd] transition-colors hover:bg-white/10 hover:text-[#f4f2ed] whitespace-nowrap cursor-pointer"
          >
            Nazaj na kamero
          </button>
          {result && (
            <button
              type="button"
              onClick={onSave}
              disabled={isSaved}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#e5a93c] px-5 py-2 text-sm font-semibold text-[#0e1216] transition-colors hover:bg-[#efc062] disabled:bg-[#4aa376] disabled:text-[#0e1216] whitespace-nowrap cursor-pointer"
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="h-4 w-4" />
                  <span>Shranjeno</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-4 w-4" />
                  <span>Shrani v dnevnik</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
