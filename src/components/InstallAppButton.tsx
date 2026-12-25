import { useEffect, useState } from "react";
import { Download, Share, X, PlusSquare, MoreVertical } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Namesti aplikacijo na telefon"
        title="Namesti TrailSight na začetni zaslon"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#f4f2ed]/20 bg-[#0e1216]/55 text-[#f4f2ed]/90 backdrop-blur-md transition-colors hover:border-[#e5a93c]/60 hover:text-[#e5a93c] cursor-pointer"
      >
        <Download className="h-4 w-4" />
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Namestitev aplikacije na telefon"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-sheet-in w-full max-w-sm rounded-t-3xl border border-[#f4f2ed]/15 bg-[#151b21] p-5 pb-safe text-[#f4f2ed] shadow-2xl sm:rounded-2xl sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base font-semibold tracking-tight">
                Namesti TrailSight na telefon
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Zapri"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#a8b2bd] hover:bg-white/10 hover:text-[#f4f2ed] cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-[#dce1e6]">
                <li className="flex items-start gap-3">
                  <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#e5a93c]" />
                  <span>V spodnji vrstici Safarija tapni ikono <strong>Deli</strong>.</span>
                </li>
                <li className="flex items-start gap-3">
                  <PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#e5a93c]" />
                  <span>Izberi <strong>Dodaj na začetni zaslon</strong> in potrdi z <strong>Dodaj</strong>.</span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-[#dce1e6]">
                <li className="flex items-start gap-3">
                  <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-[#e5a93c]" />
                  <span>V zgornjem desnem kotu brskalnika tapni meni <strong>⋮</strong>.</span>
                </li>
                <li className="flex items-start gap-3">
                  <PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#e5a93c]" />
                  <span>Izberi <strong>Dodaj na začetni zaslon</strong> oziroma <strong>Namesti aplikacijo</strong>.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#e5a93c] px-4 text-sm font-semibold text-[#0e1216] transition-colors hover:bg-[#efc062] cursor-pointer"
            >
              Razumem
            </button>
          </div>
        </div>
      )}
    </>
  );
}
