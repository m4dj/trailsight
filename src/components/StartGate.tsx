import { Camera, Compass, Upload } from "lucide-react";
import panoramaImg from "../assets/images/julian_alps_horizon_1798198396455.jpg";
import { APP_VERSION } from "../version.ts";
import { InstallAppButton } from "./InstallAppButton.tsx";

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
      {/* Measured scrim for crisp WCAG AA contrast */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0e1216]/75 via-[#0e1216]/35 to-[#0e1216]/95" />

      {/* Minimal top bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-safe md:px-10 md:pt-7">
        <span className="font-display text-xl font-semibold tracking-tight text-[#f4f2ed] whitespace-nowrap shrink-0">
          TrailSight{" "}
          <span className="font-sans text-xs font-medium text-[#e5a93c]">
            by m4dj
          </span>
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline font-mono text-xs text-[#f4f2ed]/75 tabular-nums whitespace-nowrap shrink-0">
            AR · GPS · Narava
          </span>
          <InstallAppButton />
        </div>
      </header>

      {/* Main editorial launch block */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-end px-6 pb-10 md:px-10 md:pb-14">
        <div className="max-w-2xl">
          <p className="mb-3 text-sm font-medium text-[#e5a93c]">
            Gorski razglednik in prepoznava narave
          </p>
          <h1 className="font-display text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.06] tracking-tight text-[#f4f2ed] [text-wrap:balance]">
            Usmeri kamero. Spoznaj vrhove in rastline pred seboj.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#f4f2ed]/80 md:text-lg">
            S pomočjo GPS koordinat in kompasa prikaže imena bližnjih gora, koč in razglednih točk v živo. Za cvetlico, drevo ali gobo pa z enim dotikom dobiš ime in opis.
          </p>

          {errorMessage && (
            <div className="mt-5 rounded-xl border border-amber-400/30 bg-[#0e1216]/85 px-4 py-3 text-sm text-amber-200 backdrop-blur-md">
              {errorMessage}
            </div>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={onStartLive}
              disabled={isStarting}
              className="inline-flex min-h-[48px] items-center justify-start sm:justify-center gap-3 rounded-xl bg-[#e5a93c] px-5 py-3 text-sm font-semibold text-[#0e1216] transition-transform duration-150 hover:bg-[#efc062] active:scale-[0.98] disabled:opacity-70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                <Camera className="h-4.5 w-4.5" />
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

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#f4f2ed]/60">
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
