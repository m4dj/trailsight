import { useMemo, useState } from "react";
import { Mountain, Home, Eye, Search, RefreshCw, Compass } from "lucide-react";
import type { EnrichedPeak, PeakKind } from "../types.ts";
import { formatDistanceKm } from "../utils/geo.ts";

interface PeaksPanelProps {
  peaks: EnrichedPeak[];
  selectedPeakId: string | null;
  onSelectPeak: (peak: EnrichedPeak) => void;
  compassOffsetDeg: number;
  onChangeCompassOffset: (deg: number) => void;
  radiusKm: number;
  onChangeRadiusKm: (km: number) => void;
  minEle: number;
  onChangeMinEle: (ele: number) => void;
  isLoadingPeaks: boolean;
  peaksError: string | null;
  onRefreshPeaks: () => void;
  fovDeg: number;
}

const KIND_LABELS: Record<PeakKind, string> = {
  peak: "Vrh",
  saddle: "Sedlo",
  hut: "Planinska koča",
  viewpoint: "Razgled",
};

function KindIcon({ kind }: { kind: PeakKind }) {
  if (kind === "hut") return <Home className="h-4 w-4 text-[#e5a93c]" />;
  if (kind === "viewpoint") return <Eye className="h-4 w-4 text-[#8fb4d9]" />;
  return <Mountain className="h-4 w-4 text-[#f4f2ed]/80" />;
}

export function PeaksPanel({
  peaks,
  selectedPeakId,
  onSelectPeak,
  compassOffsetDeg,
  onChangeCompassOffset,
  radiusKm,
  onChangeRadiusKm,
  minEle,
  onChangeMinEle,
  isLoadingPeaks,
  peaksError,
  onRefreshPeaks,
  fovDeg,
}: PeaksPanelProps) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"view" | "distance" | "ele">("view");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return peaks
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .sort((a, b) => {
        if (sortBy === "view") {
          return Math.abs(a.relativeAngleDeg) - Math.abs(b.relativeAngleDeg);
        }
        if (sortBy === "ele") {
          return (b.ele ?? 0) - (a.ele ?? 0);
        }
        return a.distanceKm - b.distanceKm;
      })
      .slice(0, 80);
  }, [peaks, search, sortBy]);

  return (
    <div className="flex h-full flex-col">
      {/* Calibration & filter controls */}
      <div className="space-y-4 border-b border-[#f4f2ed]/10 p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#d2d9e0]">
              <Compass className="h-3.5 w-3.5 text-[#e5a93c]" />
              <span>Poravnava kompasa</span>
            </span>
            <span className="font-mono tabular-nums text-[#e5a93c]">
              {compassOffsetDeg > 0 ? `+${compassOffsetDeg}°` : `${compassOffsetDeg}°`}
            </span>
          </div>
          <input
            type="range"
            min={-45}
            max={45}
            step={1}
            value={compassOffsetDeg}
            onChange={(e) => onChangeCompassOffset(Number(e.target.value))}
            aria-label="Ročna poravnava kompasa v stopinjah"
            className="alpine-slider w-full"
          />
          {compassOffsetDeg !== 0 && (
            <button
              type="button"
              onClick={() => onChangeCompassOffset(0)}
              className="text-[11px] text-[#a8b2bd] hover:text-[#f4f2ed] underline underline-offset-2 cursor-pointer"
            >
              Ponastavi na 0°
            </button>
          )}
        </div>

        {/* Distance radius */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#a8b2bd]">Radij</span>
          <div className="flex items-center gap-1 rounded-lg bg-[#0e1216] p-0.5">
            {[15, 25, 40, 60].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onChangeRadiusKm(r)}
                className={`min-h-[32px] rounded-md px-2 text-xs font-mono tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                  radiusKm === r
                    ? "bg-[#e5a93c] text-[#0e1216] font-semibold"
                    : "text-[#a8b2bd] hover:text-[#f4f2ed]"
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        </div>

        {/* Min elevation filter */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#a8b2bd]">Min. višina</span>
          <div className="flex items-center gap-1 rounded-lg bg-[#0e1216] p-0.5">
            {[
              { label: "Vsi", val: 0 },
              { label: "1000 m+", val: 1000 },
              { label: "2000 m+", val: 2000 },
            ].map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => onChangeMinEle(item.val)}
                className={`min-h-[32px] rounded-md px-2.5 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                  minEle === item.val
                    ? "bg-[#f4f2ed] text-[#0e1216] font-semibold"
                    : "text-[#a8b2bd] hover:text-[#f4f2ed]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + refresh */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a8b2bd]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Išči vrh ali kočo..."
              className="h-10 w-full rounded-xl border border-[#f4f2ed]/12 bg-[#0e1216] pl-9 pr-3 text-xs text-[#f4f2ed] placeholder:text-[#7c8794] focus:border-[#e5a93c]/70 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onRefreshPeaks}
            disabled={isLoadingPeaks}
            aria-label="Osveži seznam vrhov"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#f4f2ed]/12 bg-[#0e1216] text-[#d2d9e0] transition-colors hover:border-[#e5a93c]/50 hover:text-[#e5a93c] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isLoadingPeaks ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-1 rounded-lg bg-[#0e1216] p-0.5 text-xs">
          {[
            { id: "view", label: "Pred menoj" },
            { id: "distance", label: "Najbližji" },
            { id: "ele", label: "Najvišji" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSortBy(s.id as "view" | "distance" | "ele")}
              className={`min-h-[32px] flex-1 rounded-md px-2 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sortBy === s.id
                  ? "bg-[#1c242c] text-[#f4f2ed]"
                  : "text-[#a8b2bd] hover:text-[#f4f2ed]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Peak rows */}
      <div className="alpine-scroll flex-1 overflow-y-auto divide-y divide-[#f4f2ed]/8">
        {peaksError && (
          <div className="m-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
            {peaksError}
          </div>
        )}

        {isLoadingPeaks && filtered.length === 0 && (
          <div className="p-6 text-center text-xs text-[#a8b2bd]">
            Nalagam vrhove iz OpenStreetMap...
          </div>
        )}

        {!isLoadingPeaks && filtered.length === 0 && (
          <div className="p-6 text-center text-xs text-[#a8b2bd] leading-relaxed">
            Ni najdenih vrhov za izbrane filtre. Poskusi povečati radij ali znižati minimalno višino.
          </div>
        )}

        {filtered.map((peak) => {
          const isSelected = peak.id === selectedPeakId;
          const isInView = Math.abs(peak.relativeAngleDeg) <= fovDeg / 2;

          return (
            <button
              key={peak.id}
              type="button"
              onClick={() => onSelectPeak(peak)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                isSelected ? "bg-[#e5a93c]/14" : "hover:bg-white/5"
              }`}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0e1216] border border-[#f4f2ed]/10">
                <KindIcon kind={peak.kind} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`truncate text-sm font-semibold ${
                      isSelected ? "text-[#e5a93c]" : "text-[#f4f2ed]"
                    }`}
                  >
                    {peak.name}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#f4f2ed]/90 shrink-0">
                    {peak.ele !== null ? `${peak.ele} m` : "—"}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#a8b2bd] font-mono tabular-nums">
                  <span className="font-sans">{KIND_LABELS[peak.kind]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDistanceKm(peak.distanceKm)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {Math.round(peak.bearingDeg)}° {peak.cardinal}
                  </span>
                  {isInView && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans font-medium text-[#e5a93c]">V kadru</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
