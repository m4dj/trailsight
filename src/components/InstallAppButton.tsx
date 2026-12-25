import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share, X, PlusSquare, MoreVertical, Copy, Check } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const PWA_SESSION_KEY = "trailsight_launched_as_pwa";

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOwnStandalone, setIsOwnStandalone] = useState(false);
  const [isForeignStandalone, setIsForeignStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const inStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const params = new URLSearchParams(window.location.search);
    const launchedViaOwnManifest = params.get("source") === "pwa";
    if (launchedViaOwnManifest) {
      try {
        sessionStorage.setItem(PWA_SESSION_KEY, "1");
      } catch {
        // Ignore sessionStorage errors
      }
    }

    let inOwnSession = launchedViaOwnManifest;
    try {
      if (sessionStorage.getItem(PWA_SESSION_KEY) === "1") {
        inOwnSession = true;
      }
    } catch {
      // Ignore sessionStorage errors
    }

    // Hide only when launched specifically as the TrailSight standalone app,
    // NOT when opened from another installed app on the same domain (e.g. m4dj.github.io/zbirka/).
    if (inStandalone && inOwnSession) {
      setIsOwnStandalone(true);
    } else if (inStandalone) {
      setIsForeignStandalone(true);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsOwnStandalone(true);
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

  if (isOwnStandalone) {
    return null;
  }

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsOwnStandalone(true);
        setDeferredPrompt(null);
      }
      return;
    }
    setCopied(false);
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API blocked inside webview
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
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

      {showGuide &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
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

            {isForeignStandalone ? (
              <div className="mt-4 space-y-3 text-sm text-[#dce1e6]">
                <p className="leading-relaxed">
                  Aplikacijo si odprl znotraj druge aplikacije (npr. <strong>Zbirke</strong>), zato brskalnik tukaj ne ponudi samostojne namestitve.
                </p>
                <p className="leading-relaxed text-xs text-[#a8b2bd]">
                  Kopiraj povezavo spodaj, jo prilepi neposredno v <strong>Chrome</strong> ali <strong>Safari</strong> ter tam tapni ikono za namestitev.
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#f4f2ed]/15 bg-[#0e1216] px-4 text-xs font-semibold text-[#f4f2ed] transition-colors hover:border-[#e5a93c]/60 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-[#4aa376]" />
                      <span>Povezava kopirana</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#e5a93c]" />
                      <span>Kopiraj povezavo za brskalnik</span>
                    </>
                  )}
                </button>
              </div>
            ) : isIOS ? (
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
          </div>,
          document.body
        )}
    </>
  );
}
