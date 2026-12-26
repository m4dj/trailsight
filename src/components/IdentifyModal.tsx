import { useEffect, useState } from "react";
import {
  X,
  Bookmark,
  BookmarkCheck,
  ShieldAlert,
  Leaf,
  AlertTriangle,
  CheckCircle2,
  Info,
  RotateCcw,
  Clock,
} from "lucide-react";
import type { IdentificationResult, SafetyLevel } from "../types.ts";

interface IdentifyModalProps {
  imageDataUrl: string | null;
  isLoading: boolean;
  error: string | null;
  retryAfterSec?: number | null;
  result: IdentificationResult | null;
  isSaved: boolean;
  onSave: () => void;
  onRetry: () => void;
  onClose: () => void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getLoadingStageLabel(percent: number): string {
  if (percent < 15) return "Pripravljam fotografijo...";
  if (percent < 40) return "Pošiljam sliko na analizo...";
  if (percent < 75) return "Prepoznavam vrsto in značilnosti...";
  return "Pripravljam opis v slovenščini...";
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
  retryAfterSec = null,
  result,
  isSaved,
  onSave,
  onRetry,
  onClose,
}: IdentifyModalProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [remainingWaitSec, setRemainingWaitSec] = useState(0);

  // Smooth staged progress while AI analysis is running (asymptotic cap at 94%)
  useEffect(() => {
    if (!isLoading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 120);
    return () => window.clearInterval(id);
  }, [isLoading]);

  // Live countdown when IP rate limit (429) provides retryAfterSec
  useEffect(() => {
    if (isLoading || !error || !retryAfterSec || retryAfterSec <= 0) {
      setRemainingWaitSec(0);
      return;
    }
    const unlockAt = Date.now() + retryAfterSec * 1000;
    const update = () => {
      const left = Math.max(0, Math.ceil((unlockAt - Date.now()) / 1000));
      setRemainingWaitSec(left);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [isLoading, error, retryAfterSec]);

  const elapsedSec = elapsedMs / 1000;
  const progressPercent = isLoading
    ? Math.min(94, Math.max(4, Math.round(94 * (1 - Math.exp(-elapsedSec / 3.8)))))
    : 0;
  const stageLabel = getLoadingStageLabel(progressPercent);
  const isRateLimited = Boolean(!isLoading && error && retryAfterSec && retryAfterSec > 0);
  const canRetryAfterLimit = !isRateLimited || remainingWaitSec === 0;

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
            <div className="space-y-4 py-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-[#e5a93c] min-w-0">
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#e5a93c]/30 border-t-[#e5a93c]" />
                    <span className="truncate">{stageLabel}</span>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#f4f2ed] shrink-0">
                    {progressPercent}%
                  </span>
                </div>

                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-white/10"
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Napredek prepoznave slike"
                >
                  <div
                    className="h-full rounded-full bg-[#e5a93c] transition-[width] duration-200 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#8e99a6]">
                  <span>Običajno traja 4–10 sekund</span>
                  <span className="font-mono tabular-nums">{Math.floor(elapsedSec)} s</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="h-5 w-2/3 animate-pulse rounded bg-white/8" />
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-white/6" />
                <div className="h-14 w-full animate-pulse rounded-xl bg-white/6" />
              </div>
            </div>
          )}

          {!isLoading && error && isRateLimited && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-400/12 p-4 text-sm text-amber-100 space-y-3">
              <div className="flex items-start gap-2.5">
                <Clock className="h-5 w-5 shrink-0 text-[#e5a93c] mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-semibold text-[#f6d99a]">
                    Dosežena omejitev prepoznav
                  </h3>
                  <p className="text-xs leading-relaxed text-amber-100/90">
                    {remainingWaitSec > 0
                      ? "Dosegel si omejitev 20 prepoznav v 10 minutah. Prosimo, počakaj do izteka časovnika in poskusi znova."
                      : "Omejitev je potekla. Zdaj lahko znova prepoznaš fotografijo."}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg bg-[#0e1216]/55 px-3.5 py-2.5 border border-amber-400/20">
                <span className="text-xs text-[#d2d9e0]">
                  {remainingWaitSec > 0 ? "Naslednja prepoznava na voljo čez" : "Status"}
                </span>
                <span className="font-mono text-base font-semibold tabular-nums text-[#e5a93c]">
                  {remainingWaitSec > 0 ? formatCountdown(remainingWaitSec) : "Pripravljeno"}
                </span>
              </div>

              <button
                type="button"
                onClick={onRetry}
                disabled={!canRetryAfterLimit}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#e5a93c] px-4 py-2 text-xs font-semibold text-[#0e1216] transition-colors hover:bg-[#efc062] disabled:bg-white/10 disabled:text-[#8e99a6] disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {remainingWaitSec > 0
                    ? `Počakaj ${formatCountdown(remainingWaitSec)}`
                    : "Poskusi znova"}
                </span>
              </button>
            </div>
          )}

          {!isLoading && error && !isRateLimited && (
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
