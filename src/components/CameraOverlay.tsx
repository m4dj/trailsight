import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { Mountain, Home, Eye, Crosshair } from "lucide-react";
import type { AppMode, EnrichedPeak, PeakKind } from "../types.ts";
import { angularDiffDeg, cardinalDirectionSl, formatDistanceKm, normalizeDeg } from "../utils/geo.ts";
import panoramaImg from "../assets/images/julian_alps_horizon_1798198396455.jpg";

interface CameraOverlayProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  isPreviewMode: boolean;
  cameraActive: boolean;
  cameraError: string | null;
  mode: AppMode;
  headingDeg: number;
  fovDeg: number;
  visiblePeaks: EnrichedPeak[];
  selectedPeakId: string | null;
  onSelectPeak: (peak: EnrichedPeak) => void;
  onPanHeading: (deltaDeg: number) => void;
  pitchDeg: number;
}

interface PositionedPeak {
  peak: EnrichedPeak;
  xPercent: number;
  row: number;
}

function PeakKindIcon({ kind }: { kind: PeakKind }) {
  if (kind === "hut") return <Home className="h-3 w-3 shrink-0" />;
  if (kind === "viewpoint") return <Eye className="h-3 w-3 shrink-0" />;
  return <Mountain className="h-3 w-3 shrink-0" />;
}

export function CameraOverlay({
  videoRef,
  isPreviewMode,
  cameraActive,
  cameraError,
  mode,
  headingDeg,
  fovDeg,
  visiblePeaks,
  selectedPeakId,
  onSelectPeak,
  onPanHeading,
  pitchDeg,
}: CameraOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const dragStateRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setContainerSize({ w: el.clientWidth, h: el.clientHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragStateRef.current = { active: true, lastX: e.clientX };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.lastX;
    dragStateRef.current.lastX = e.clientX;
    // Dragging right rotates view left (lower azimuth) like looking around
    const degPerPx = fovDeg / Math.max(window.innerWidth * 0.85, 360);
    onPanHeading(-dx * degPerPx);
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  // Build compass tape ticks around current heading
  const compassTicks = useMemo(() => {
    const halfSpan = Math.ceil(fovDeg / 2) + 8;
    const startDeg = Math.floor((headingDeg - halfSpan) / 5) * 5;
    const endDeg = Math.ceil((headingDeg + halfSpan) / 5) * 5;
    const ticks: Array<{ deg: number; xPercent: number; isMajor: boolean; label: string | null }> = [];

    for (let d = startDeg; d <= endDeg; d += 5) {
      const rel = angularDiffDeg(d, headingDeg);
      const xPercent = 50 + (rel / fovDeg) * 100;
      if (xPercent < -4 || xPercent > 104) continue;
      const norm = normalizeDeg(d);
      const isCardinal = norm % 45 === 0;
      const isMajor = norm % 15 === 0;
      const label = isCardinal
        ? cardinalDirectionSl(norm)
        : norm % 30 === 0
        ? `${norm}°`
        : null;
      ticks.push({ deg: d, xPercent, isMajor, label });
    }
    return ticks;
  }, [headingDeg, fovDeg]);

  const isCompactLandscape =
    containerSize.w > containerSize.h && containerSize.h > 0 && containerSize.h <= 540;

  // Project and stagger peak labels horizontally/vertically to avoid overlaps
  const positionedPeaks = useMemo<PositionedPeak[]>(() => {
    const halfFov = fovDeg / 2;
    const inView = visiblePeaks
      .filter((p) => Math.abs(p.relativeAngleDeg) <= halfFov + 4)
      // Deterministic priority prevents markers from hopping rows while panning
      .sort((a, b) => {
        const scoreA = (a.ele ?? 600) - a.distanceKm * 18 + (a.kind === "peak" ? 200 : 0);
        const scoreB = (b.ele ?? 600) - b.distanceKm * 18 + (b.kind === "peak" ? 200 : 0);
        return scoreB - scoreA;
      })
      .slice(0, isCompactLandscape ? 12 : 14);

    // Greedy row allocation to prevent label collisions
    const maxRows = isCompactLandscape ? 3 : 4;
    const rowOccupied: Array<Array<number>> = Array.from({ length: maxRows }, () => []);
    const placed: PositionedPeak[] = [];
    const minSpacingPercent = isCompactLandscape ? 11.5 : 13.5;

    for (const peak of inView) {
      const xPercent = 50 + (peak.relativeAngleDeg / fovDeg) * 100;
      let chosenRow = 0;
      let found = false;

      for (let r = 0; r < rowOccupied.length; r++) {
        const collision = rowOccupied[r].some((ox) => Math.abs(ox - xPercent) < minSpacingPercent);
        if (!collision) {
          chosenRow = r;
          rowOccupied[r].push(xPercent);
          found = true;
          break;
        }
      }

      if (found || peak.id === selectedPeakId) {
        if (!found) chosenRow = 0;
        placed.push({ peak, xPercent, row: chosenRow });
      }
    }

    return placed;
  }, [visiblePeaks, fovDeg, selectedPeakId, isCompactLandscape]);

  // Panorama horizontal shift synced to heading for Demo Preview (centered at Triglav ~274° WNW)
  const previewBgPositionX = useMemo(() => {
    const relFromTriglav = angularDiffDeg(headingDeg, 274);
    const pct = 50 + relFromTriglav * 0.42;
    return Math.max(4, Math.min(96, pct));
  }, [headingDeg]);

  // Subtle vertical horizon offset from phone pitch
  const horizonTopPercent = useMemo(() => {
    const clampedPitch = Math.max(-22, Math.min(22, pitchDeg));
    return Math.max(38, Math.min(68, 54 + clampedPitch * 0.7));
  }, [pitchDeg]);

  // Guarantee zero black bars on both portrait phones and wide desktops while keeping smooth panning width
  const previewBgSize = useMemo(() => {
    const aspect = 16 / 9;
    const cw = containerSize.w || 390;
    const ch = containerSize.h || 844;
    const bgH = Math.max(ch * 1.02, cw * 1.65 / aspect);
    const bgW = bgH * aspect;
    return `${Math.round(bgW)}px ${Math.round(bgH)}px`;
  }, [containerSize]);

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none bg-[#0e1216] ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{ touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Live rear camera feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          !isPreviewMode && cameraActive ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Preview mode pannable Julian Alps backdrop */}
      {(isPreviewMode || !cameraActive) && (
        <div
          aria-label="Panoramski predogled Julijskih Alp"
          className="absolute inset-0 h-full w-full bg-cover bg-no-repeat transition-[background-position] duration-75"
          style={{
            backgroundImage: `url(${panoramaImg})`,
            backgroundSize: previewBgSize,
            backgroundPosition: `${previewBgPositionX}% 50%`,
          }}
        />
      )}

      {/* Subtle top and bottom scrims so compass & buttons remain daylight-legible */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#0e1216]/85 via-[#0e1216]/35 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0e1216]/85 via-[#0e1216]/30 to-transparent" />

      {/* Camera error banner when live camera fails */}
      {!isPreviewMode && cameraError && (
        <div className="pointer-events-auto absolute left-1/2 top-24 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl border border-amber-400/35 bg-[#0e1216]/90 px-4 py-2.5 text-center text-xs text-amber-200 backdrop-blur-md">
          {cameraError}
        </div>
      )}

      {/* Compass ribbon near top of viewfinder */}
      {mode === "peaks" && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-20 mx-auto max-w-4xl px-4 ${
            isCompactLandscape ? "top-11" : "top-14"
          }`}
        >
          <div className={`relative overflow-hidden ${isCompactLandscape ? "h-7" : "h-9"}`}>
            {/* Center bearing caret */}
            <div className="absolute left-1/2 top-0 z-10 h-3 w-px -translate-x-1/2 bg-[#e5a93c]" />
            {compassTicks.map((t) => (
              <div
                key={t.deg}
                className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${t.xPercent}%` }}
              >
                <div
                  className={
                    t.isMajor
                      ? "h-2.5 w-px bg-[#f4f2ed]/80"
                      : "h-1.5 w-px bg-[#f4f2ed]/35"
                  }
                />
                {t.label && (
                  <span
                    className={`mt-1 font-mono text-[10px] tabular-nums tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                      /^[SVJZ]+$/.test(t.label)
                        ? "font-semibold text-[#e5a93c]"
                        : "text-[#f4f2ed]/80"
                    }`}
                  >
                    {t.label}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subtle horizon line & center crosshair in peaks mode */}
      {mode === "peaks" && (
        <div
          className="pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center transition-[top] duration-150"
          style={{ top: `${horizonTopPercent}%` }}
        >
          <div className="h-px w-full bg-[#f4f2ed]/15" />
          <div className="absolute flex items-center justify-center">
            <div className="h-5 w-px bg-[#e5a93c]/70" />
            <div className="absolute h-px w-5 bg-[#e5a93c]/70" />
          </div>
        </div>
      )}

      {/* AR Peak markers with vertical leader stems (zero-pill editorial style) */}
      {mode === "peaks" && (
        <div className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
          {positionedPeaks.map(({ peak, xPercent, row }) => {
            const isSelected = peak.id === selectedPeakId;
            const stemBottomPercent = 100 - horizonTopPercent + 1.5;
            const labelOffsetPx = isCompactLandscape ? 24 + row * 38 : 46 + row * 48;

            return (
              <div
                key={peak.id}
                className="absolute will-change-[left]"
                style={{
                  left: `${xPercent}%`,
                  bottom: `${stemBottomPercent}%`,
                  transform: "translateX(-50%)",
                }}
              >
                {/* Vertical leader line */}
                <div
                  className="mx-auto w-px"
                  style={{
                    height: `${labelOffsetPx}px`,
                    background: isSelected
                      ? "linear-gradient(to bottom, #e5a93c, rgba(229,169,60,0.35))"
                      : "linear-gradient(to bottom, rgba(244,242,237,0.85), rgba(244,242,237,0.2))",
                  }}
                />
                {/* Horizon anchor dot */}
                <div
                  className={`mx-auto -mt-1 h-2 w-2 rounded-full border border-[#0e1216] ${
                    isSelected ? "bg-[#e5a93c]" : "bg-[#f4f2ed]"
                  }`}
                />

                {/* Clickable label perched above the stem */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPeak(peak);
                  }}
                  style={{ bottom: `${labelOffsetPx + 4}px` }}
                  className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 flex flex-col items-center text-center whitespace-nowrap cursor-pointer transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#e5a93c] rounded-md px-2 py-1 ${
                    isSelected
                      ? "bg-[#0e1216]/88 ring-1 ring-[#e5a93c]/70 backdrop-blur-md"
                      : "bg-[#0e1216]/55 hover:bg-[#0e1216]/82 backdrop-blur-[3px]"
                  }`}
                >
                  <span
                    className={`flex items-center gap-1 text-xs font-semibold leading-tight tracking-tight ${
                      isSelected ? "text-[#e5a93c]" : "text-[#f4f2ed]"
                    }`}
                  >
                    <PeakKindIcon kind={peak.kind} />
                    <span>{peak.name}</span>
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] leading-tight text-[#f4f2ed]/80 tabular-nums">
                    {peak.ele !== null ? `${peak.ele} m` : "—"}
                    {" · "}
                    {formatDistanceKm(peak.distanceKm)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Nature / Plant identification reticle */}
      {mode === "nature" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6">
          <div className="relative flex h-60 w-60 items-center justify-center sm:h-72 sm:w-72">
            {/* Clean corner brackets */}
            <div className="absolute left-0 top-0 h-8 w-8 border-l-2 border-t-2 border-[#e5a93c]/90 rounded-tl-lg" />
            <div className="absolute right-0 top-0 h-8 w-8 border-r-2 border-t-2 border-[#e5a93c]/90 rounded-tr-lg" />
            <div className="absolute bottom-0 left-0 h-8 w-8 border-b-2 border-l-2 border-[#e5a93c]/90 rounded-bl-lg" />
            <div className="absolute bottom-0 right-0 h-8 w-8 border-b-2 border-r-2 border-[#e5a93c]/90 rounded-br-lg" />
            <Crosshair className="h-6 w-6 text-[#f4f2ed]/50" strokeWidth={1.5} />
          </div>
          <p className="mt-5 rounded-lg bg-[#0e1216]/70 px-3.5 py-1.5 text-center text-xs font-medium text-[#f4f2ed]/90 backdrop-blur-sm">
            Postavi rastlino, cvetlico ali gobo v okvir in pritisni Prepoznaj
          </p>
        </div>
      )}

      {/* Subtle hint for dragging in preview mode */}
      {isPreviewMode && mode === "peaks" && (
        <div
          className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 text-[11px] font-medium text-[#f4f2ed]/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap ${
            isCompactLandscape
              ? "bottom-14"
              : "bottom-[calc(4.7rem+env(safe-area-inset-bottom))]"
          }`}
        >
          Povleci levo ali desno za obračanje razgleda
        </div>
      )}
    </div>
  );
}
