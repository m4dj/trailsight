import { Camera, Compass, Upload } from "lucide-react";
import panoramaImg from "../assets/images/julian_alps_horizon_1798198396455.jpg";
import { APP_VERSION } from "../version.ts";
import { InstallAppButton } from "./InstallAppButton.tsx";
import { ShimmerBrand } from "./ShimmerBrand.tsx";

interface StartGateProps {
  onStartLive: () => void;
  onStartPreview: () => void;
  onPickPhoto: () => void;
  isStarting: boolean;
  errorMessage: string | null;
}

export function StartGate({
  onStartLive,
  onStartPreview,
  onPickPhoto,
  isStarting,
  errorMessage,
}: StartGateProps) {
  return (
    <div className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#0e1216] text-[#f4f2ed]">
      {/* Full-bleed alpine backdrop */}
      <img
        src={panoramaImg}
        alt="Julijske Alpe v jutranji svetlobi"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center scale-[1.02]"
      />
      {/* Measured scrim: dark top sky + clear sunlit peaks + dark forest bottom */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0e1216]/78 via-[#0e1216]/8 via-48% to-[#0e1216]/92" />

      {/* Minimal top bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-safe md:px-10 md:pt-7">
        <ShimmerBrand className="text-xl" />
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline font-mono text-xs text-[#f4f2ed]/75 tabular-nums whitespace-nowrap shrink-0">
            AR · GPS · Narava
          </span>
          <InstallAppButton />
        </div>
      </header>

      {/* Main editorial launch block: headline in upper sky, open mountain horizon, compact controls below */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-6 pb-8 pt-6 md:px-10 md:pb-12 md:pt-8 landscape:pb-4 landscape:pt-3">
        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-medium text-[#e5a93c] sm:text-sm drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] landscape:mb-1">
            Gorski razglednik in prepoznava narave
          </p>
          <h1 className="font-display text-[clamp(1.85rem,4.4vw,3.35rem)] font-semibold leading-[1.08] tracking-tight text-[#f4f2ed] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] [text-wrap:balance] landscape:text-[clamp(1.45rem,3.6vw,2.6rem)]">
            Usmeri kamero. Spoznaj vrhove in rastline pred seboj.
          </h1>
        </div>

        <div className="max-w-2xl landscape:max-w-4xl">
          <p className="max-w-xl text-[13px] leading-relaxed text-[#f4f2ed]/82 sm:text-sm md:text-[15px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] landscape:max-w-2xl landscape:text-xs landscape:leading-snug">
            S pomočjo GPS koordinat in kompasa prikaže imena bližnjih gora, koč in razglednih točk v živo. Za cvetlico, drevo ali gobo pa z enim dotikom dobiš ime in opis.
          </p>

          {errorMessage && (
            <div className="mt-4 rounded-xl border border-amber-400/30 bg-[#0e1216]/85 px-4 py-3 text-sm text-amber-200 backdrop-blur-md">
              {errorMessage}
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={onStartLive}
              disabled={isStarting}
              className="group animate-cta-pulse inline-flex min-h-[48px] items-center justify-start sm:justify-center gap-3 rounded-xl border border-[#e5a93c]/65 bg-[#7f5a18]/80 backdrop-blur-md pl-2.5 pr-5 py-2 text-sm font-semibold text-[#fdfaf2] transition-all duration-150 hover:bg-[#966a1e]/88 active:scale-[0.98] disabled:opacity-70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="holo-camera-ring shrink-0 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
                <span className="holo-camera-ring-inner h-7 w-7">
                  <Camera className="h-4 w-4" />
                </span>
              </span>
              <span>{isStarting ? "Zaganjam kamero..." : "Zaženi kamero in GPS"}</span>
            </button>

            <button
              type="button"
              onClick={onStartPreview}
              className="inline-flex min-h-[48px] items-center justify-start sm:justify-center gap-3 rounded-xl border border-[#f4f2ed]/25 bg-[#0e1216]/60 px-5 py-3 text-sm font-medium text-[#f4f2ed] backdrop-blur-md transition-colors duration-150 hover:bg-[#0e1216]/80 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                <Compass className="h-4.5 w-4.5 text-[#e5a93c]" />
              </span>
              <span>Predogled (Julijske Alpe)</span>
            </button>

            <button
              type="button"
              onClick={onPickPhoto}
              className="inline-flex min-h-[48px] items-center justify-start sm:justify-center gap-3 rounded-xl px-5 sm:px-4 py-3 text-sm font-medium text-[#f4f2ed]/85 transition-colors duration-150 hover:text-[#f4f2ed] hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                <Upload className="h-4 w-4" />
              </span>
              <span>Prepoznaj iz slike</span>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[#f4f2ed]/60 sm:text-xs">
            <p>
              Brskalnik zahteva enkraten klik za dostop do kamere, lokacije in kompasa (na iOS tudi potrditev senzorjev gibanja).
            </p>
            <span className="font-mono text-[10px] text-[#f4f2ed]/45 tabular-nums whitespace-nowrap shrink-0">
              v{APP_VERSION}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
