import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Compass,
  Leaf,
  List,
  BookOpen,
  Upload,
  X,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Navigation,
} from "lucide-react";
import { StartGate } from "./components/StartGate.tsx";
import { CameraOverlay } from "./components/CameraOverlay.tsx";
import { IdentifyModal } from "./components/IdentifyModal.tsx";
import { PeaksPanel } from "./components/PeaksPanel.tsx";
import { FieldLogPanel } from "./components/FieldLogPanel.tsx";
import { ShimmerBrand } from "./components/ShimmerBrand.tsx";
import { PREVIEW_FALLBACK_PEAKS, PREVIEW_ORIGIN } from "./data/previewPeaks.ts";
import type {
  AppMode,
  EnrichedPeak,
  GeoCoords,
  IdentificationResult,
  RawPeak,
  SavedDiscovery,
} from "./types.ts";
import {
  angularDiffDeg,
  cardinalDirectionSl,
  enrichPeaks,
  formatCoords,
  formatDistanceKm,
  normalizeDeg,
} from "./utils/geo.ts";
import { fetchPeaksDirectFromOverpass } from "./utils/overpass.ts";
import { APP_VERSION } from "./version.ts";
import { getApiUrl } from "./config.ts";

const LOG_STORAGE_KEY = "trailsight_field_log_v1";
const COMPASS_OFFSET_KEY = "trailsight_compass_offset_v1";
const LEGACY_LOG_KEY = "razgled_field_log_v1";
const LEGACY_COMPASS_KEY = "razgled_compass_offset_v1";

type SideTab = "peaks" | "log";

interface DeviceOrientationEventWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  requestPermission?: () => Promise<"granted" | "denied">;
}

function loadSavedLog(): SavedDiscovery[] {
  try {
    const raw =
      localStorage.getItem(LOG_STORAGE_KEY) ?? localStorage.getItem(LEGACY_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCompassOffset(): number {
  try {
    const raw =
      localStorage.getItem(COMPASS_OFFSET_KEY) ?? localStorage.getItem(LEGACY_COMPASS_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num >= -45 && num <= 45 ? num : 0;
  } catch {
    return 0;
  }
}

async function compressImageFile(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Datoteke ni bilo mogoče prebrati."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Slika ni veljavna."));
      img.onload = () => {
        const maxSide = 800;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Napaka pri pripravi slike."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.78), mimeType: "image/jpeg" });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function captureVideoFrame(video: HTMLVideoElement): { dataUrl: string; mimeType: string } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const maxSide = 800;
  const scale = Math.min(1, maxSide / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL("image/jpeg", 0.78), mimeType: "image/jpeg" };
}

export default function App() {
  const [hasStarted, setHasStarted] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [mode, setMode] = useState<AppMode>("peaks");

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // GPS & Compass state
  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");
  const [rawHeadingDeg, setRawHeadingDeg] = useState<number>(274); // defaults WNW toward Triglav in preview
  const [compassActive, setCompassActive] = useState(false);
  const [compassOffsetDeg, setCompassOffsetDeg] = useState<number>(loadCompassOffset);
  const [pitchDeg, setPitchDeg] = useState<number>(0);

  // Peaks data state
  const [rawPeaks, setRawPeaks] = useState<RawPeak[]>([]);
  const [isLoadingPeaks, setIsLoadingPeaks] = useState(false);
  const [peaksError, setPeaksError] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState(25);
  const [minEle, setMinEle] = useState(0);
  const [selectedPeakId, setSelectedPeakId] = useState<string | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  // Drawer & side panel
  const [sideTab, setSideTab] = useState<SideTab>("peaks");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Saved field log
  const [savedLog, setSavedLog] = useState<SavedDiscovery[]>(loadSavedLog);

  // Plant / Nature identification modal
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [identifyOpen, setIdentifyOpen] = useState(false);
  const [identifyImageUrl, setIdentifyImageUrl] = useState<string | null>(null);
  const [identifyMimeType, setIdentifyMimeType] = useState<string>("image/jpeg");
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [identifyRetryAfterSec, setIdentifyRetryAfterSec] = useState<number | null>(null);
  const [identifyResult, setIdentifyResult] = useState<IdentificationResult | null>(null);
  const [identifySavedId, setIdentifySavedId] = useState<string | null>(null);

  // Effective display heading (with manual calibration offset)
  const effectiveHeading = useMemo(
    () => normalizeDeg(rawHeadingDeg + compassOffsetDeg),
    [rawHeadingDeg, compassOffsetDeg]
  );

  // Track viewport aspect for dynamic camera FOV and compact landscape phone layout
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  const isCompactLandscape = viewport.w > viewport.h && viewport.h <= 540;
  const isNarrowPortrait = viewport.w < viewport.h && viewport.w <= 640;

  // Dynamic horizontal field-of-view matching portrait vs landscape phone optics
  const fovDeg = isCompactLandscape ? 70 : isNarrowPortrait ? 48 : 58;

  // Smoothing targets for silky compass/tilt updates (avoids high-frequency event jitter)
  const targetHeadingRef = useRef<number>(274);
  const smoothedHeadingRef = useRef<number>(274);
  const targetPitchRef = useRef<number>(0);
  const smoothedPitchRef = useRef<number>(0);

  // Persist log & compass offset
  useEffect(() => {
    try {
      localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(savedLog));
    } catch {
      // Ignore quota errors politely
    }
  }, [savedLog]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPASS_OFFSET_KEY, String(compassOffsetDeg));
    } catch {
      // Ignore storage errors
    }
  }, [compassOffsetDeg]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Re-attach live stream once <video> mounts after StartGate
  useEffect(() => {
    if (hasStarted && !isPreviewMode && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [hasStarted, isPreviewMode, cameraActive]);

  // Fetch nearby peaks from backend Overpass proxy
  const fetchPeaks = useCallback(
    async (targetCoords: GeoCoords, radius: number, force = false) => {
      const key = `${targetCoords.lat.toFixed(2)}:${targetCoords.lng.toFixed(2)}:${radius}`;
      if (!force && lastFetchedKeyRef.current === key) return;
      lastFetchedKeyRef.current = key;

      setIsLoadingPeaks(true);
      setPeaksError(null);

      try {
        let loadedPeaks: RawPeak[] | null = null;

        try {
          const res = await fetch(
            `/api/peaks?lat=${encodeURIComponent(targetCoords.lat)}&lng=${encodeURIComponent(
              targetCoords.lng
            )}&radiusKm=${encodeURIComponent(radius)}`
          );
          const contentType = res.headers.get("content-type") || "";
          if (res.ok && contentType.includes("application/json")) {
            const data = await res.json();
            if (Array.isArray(data.peaks)) {
              loadedPeaks = data.peaks;
            }
          }
        } catch {
          // Backend proxy unavailable (e.g. static GitHub Pages) — fall back to direct Overpass
        }

        if (loadedPeaks === null) {
          loadedPeaks = await fetchPeaksDirectFromOverpass(
            targetCoords.lat,
            targetCoords.lng,
            radius
          );
        }

        if (loadedPeaks.length > 0) {
          setRawPeaks(loadedPeaks);
        } else if (isPreviewMode) {
          setRawPeaks(PREVIEW_FALLBACK_PEAKS);
        } else {
          setRawPeaks([]);
          setPeaksError("V izbranem radiju ni vpisanih vrhov.");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Napaka pri povezavi do zemljevida vrhov.";
        if (isPreviewMode) {
          setRawPeaks(PREVIEW_FALLBACK_PEAKS);
          setPeaksError("OpenStreetMap ni dosegljiv — prikazani so osnovni vrhovi Julijskih Alp.");
        } else {
          setPeaksError(msg);
        }
      } finally {
        setIsLoadingPeaks(false);
      }
    },
    [isPreviewMode]
  );

  // Trigger peaks load when coordinates or radius change
  useEffect(() => {
    if (!hasStarted || !coords) return;
    fetchPeaks(coords, radiusKm);
  }, [hasStarted, coords, radiusKm, fetchPeaks]);

  // Watch device orientation (compass & tilt) in live mode using ONE exclusive stream + damped rAF smoothing
  useEffect(() => {
    if (!hasStarted || isPreviewMode) return;

    let usingAbsolute = false;
    let fallbackAttached = false;
    let rafId = 0;

    const getScreenAngle = () => {
      if (typeof window.screen?.orientation?.angle === "number") {
        return window.screen.orientation.angle;
      }
      const legacy = (window as unknown as { orientation?: number }).orientation;
      return typeof legacy === "number" ? legacy : 0;
    };

    const DEG_TO_RAD = Math.PI / 180;
    const RAD_TO_DEG = 180 / Math.PI;

    const getRearCameraPose = (alphaDeg: number, betaDeg: number, gammaDeg: number) => {
      const a = alphaDeg * DEG_TO_RAD;
      const b = betaDeg * DEG_TO_RAD;
      const g = gammaDeg * DEG_TO_RAD;

      const cA = Math.cos(a);
      const sA = Math.sin(a);
      const cB = Math.cos(b);
      const sB = Math.sin(b);
      const cG = Math.cos(g);
      const sG = Math.sin(g);

      // Exact W3C Tait-Bryan Z-X'-Y'' rear camera vector (-Z device axis in ENU world frame).
      // Completely immune to the 180° alpha flip that occurs at gamma = ±90° in landscape mode.
      const camEast = -cA * sG - sA * sB * cG;
      const camNorth = -sA * sG + cA * sB * cG;
      const camUp = -cB * cG;

      const horizontalLen = Math.hypot(camEast, camNorth);
      const heading =
        horizontalLen > 0.15 ? normalizeDeg(Math.atan2(camEast, camNorth) * RAD_TO_DEG) : null;
      const pitch = Math.asin(Math.max(-1, Math.min(1, camUp))) * RAD_TO_DEG;

      return { heading, pitch };
    };

    const processEvent = (e: DeviceOrientationEventWithWebkit, isAbsoluteSource: boolean) => {
      // Never mix relative and absolute streams — that causes markers to jump wildly
      if (usingAbsolute && !isAbsoluteSource) return;

      let heading: number | null = null;
      let rawPitch: number | null = null;
      const screenAngle = getScreenAngle();

      const hasValidEuler =
        typeof e.alpha === "number" &&
        Number.isFinite(e.alpha) &&
        typeof e.beta === "number" &&
        Number.isFinite(e.beta) &&
        typeof e.gamma === "number" &&
        Number.isFinite(e.gamma);

      if (typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading)) {
        // iOS Safari: webkitCompassHeading reports hardware top-edge heading (adjust for landscape rotation)
        if (hasValidEuler) {
          const pose = getRearCameraPose(e.alpha!, e.beta!, e.gamma!);
          rawPitch = pose.pitch;
          // Ignore noisy compass heading when phone is nearly flat face-up/down
          if (Math.abs(rawPitch) < 81) {
            heading = normalizeDeg(e.webkitCompassHeading + screenAngle);
          }
        } else {
          heading = normalizeDeg(e.webkitCompassHeading + screenAngle);
        }
      } else if (hasValidEuler && (isAbsoluteSource || e.absolute === true)) {
        const pose = getRearCameraPose(e.alpha!, e.beta!, e.gamma!);
        heading = pose.heading;
        rawPitch = pose.pitch;
      } else if (hasValidEuler) {
        const pose = getRearCameraPose(e.alpha!, e.beta!, e.gamma!);
        rawPitch = pose.pitch;
      }

      if (heading !== null) {
        setCompassActive((prev) => (prev ? prev : true));
        // Dead-zone on raw target prevents tiny magnetometer noise spikes
        if (Math.abs(angularDiffDeg(heading, targetHeadingRef.current)) > 0.35) {
          targetHeadingRef.current = heading;
        }
      }

      if (rawPitch !== null && Math.abs(rawPitch - targetPitchRef.current) > 0.5) {
        targetPitchRef.current = Math.max(-25, Math.min(25, rawPitch));
      }
    };

    const handleAbsolute = (event: Event) => {
      usingAbsolute = true;
      processEvent(event as DeviceOrientationEventWithWebkit, true);
    };

    const handleFallback = (event: Event) => {
      processEvent(event as DeviceOrientationEventWithWebkit, false);
    };

    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    if ("ondeviceorientationabsolute" in window) {
      window.addEventListener("deviceorientationabsolute", handleAbsolute, true);
      // Only attach standard deviceorientation if absolute events never arrive (e.g. iOS Safari)
      fallbackTimer = setTimeout(() => {
        if (!usingAbsolute) {
          fallbackAttached = true;
          window.addEventListener("deviceorientation", handleFallback, true);
        }
      }, 700);
    } else {
      fallbackAttached = true;
      (window as Window).addEventListener("deviceorientation", handleFallback, true);
    }

    // Smooth, optical-grade low-pass damper running in sync with display refresh
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // Time-based exponential smoothing: calm and rock-steady (≈0.35s settling)
      const headingFactor = 1 - Math.exp(-3.4 * dt);
      const pitchFactor = 1 - Math.exp(-2.8 * dt);

      const hDelta = angularDiffDeg(targetHeadingRef.current, smoothedHeadingRef.current);
      if (Math.abs(hDelta) > 0.15) {
        const nextHeading = normalizeDeg(smoothedHeadingRef.current + hDelta * headingFactor);
        smoothedHeadingRef.current = nextHeading;
        setRawHeadingDeg(nextHeading);
      }

      const pDelta = targetPitchRef.current - smoothedPitchRef.current;
      if (Math.abs(pDelta) > 0.15) {
        const nextPitch = smoothedPitchRef.current + pDelta * pitchFactor;
        smoothedPitchRef.current = nextPitch;
        setPitchDeg(nextPitch);
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener("deviceorientationabsolute", handleAbsolute, true);
      if (fallbackAttached) {
        window.removeEventListener("deviceorientation", handleFallback, true);
      }
    };
  }, [hasStarted, isPreviewMode]);

  // Watch GPS position in live mode
  useEffect(() => {
    if (!hasStarted || isPreviewMode) return;
    if (!("geolocation" in navigator)) {
      setGpsStatus("error");
      return;
    }

    setGpsStatus("locating");
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          altitude: pos.coords.altitude,
          accuracy: pos.coords.accuracy,
        });
        setGpsStatus("ready");
      },
      () => {
        setGpsStatus("error");
        // Keep preview fallback coords only if no GPS has ever arrived
        setCoords((prev) => prev ?? PREVIEW_ORIGIN);
        setPeaksError("GPS lokacija ni dovoljena — uporabljam referenčno točko Bled.");
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 12000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [hasStarted, isPreviewMode]);

  const handleStartLive = async () => {
    setIsStarting(true);
    setStartError(null);
    setCameraError(null);

    try {
      // Request iOS 13+ orientation permission inside direct user gesture
      const DOE = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithWebkit | undefined;
      if (DOE && typeof DOE.requestPermission === "function") {
        try {
          await DOE.requestPermission();
        } catch {
          // User can still pan manually if compass denied
        }
      }

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
          streamRef.current = stream;
          setCameraActive(true);
        } catch {
          setCameraActive(false);
          setCameraError(
            "Dostop do kamere ni dovoljen ali ni na voljo. Lahko obračaš panoramo s prstom ali naložiš sliko rastline."
          );
        }
      } else {
        setCameraActive(false);
        setCameraError("Ta brskalnik ne podpira kamere v živo — prikazan je panoramski način.");
      }

      setIsPreviewMode(false);
      setHasStarted(true);
    } catch {
      setStartError("Zagon senzorjev ni uspel. Poskusi z načinom Predogled.");
    } finally {
      setIsStarting(false);
    }
  };

  const handleStartPreview = () => {
    setIsPreviewMode(true);
    setCameraActive(false);
    setCameraError(null);
    setCoords(PREVIEW_ORIGIN);
    setGpsStatus("ready");
    setRawHeadingDeg(274); // Looking toward Triglav & Julian Alps from Bled
    targetHeadingRef.current = 274;
    smoothedHeadingRef.current = 274;
    setCompassActive(false);
    setRawPeaks(PREVIEW_FALLBACK_PEAKS);
    setHasStarted(true);
  };

  const handlePanHeading = useCallback((deltaDeg: number) => {
    setRawHeadingDeg((prev) => {
      const next = normalizeDeg(prev + deltaDeg);
      targetHeadingRef.current = next;
      smoothedHeadingRef.current = next;
      return next;
    });
  }, []);

  // Compute enriched & filtered peaks
  const enrichedPeaks = useMemo<EnrichedPeak[]>(() => {
    if (!coords) return [];
    return enrichPeaks(rawPeaks, coords, effectiveHeading).filter((p) => {
      if (p.distanceKm > radiusKm) return false;
      if (minEle > 0 && (p.ele === null || p.ele < minEle)) return false;
      return true;
    });
  }, [rawPeaks, coords, effectiveHeading, radiusKm, minEle]);

  const selectedPeak = useMemo(
    () => enrichedPeaks.find((p) => p.id === selectedPeakId) ?? null,
    [enrichedPeaks, selectedPeakId]
  );

  // Send photo to Gemini backend /api/identify
  const runIdentification = useCallback(
    async (dataUrl: string, mimeType: string) => {
      setIdentifyOpen(true);
      setIdentifyImageUrl(dataUrl);
      setIdentifyMimeType(mimeType);
      setIsIdentifying(true);
      setIdentifyError(null);
      setIdentifyRetryAfterSec(null);
      setIdentifyResult(null);
      setIdentifySavedId(null);

      try {
        const res = await fetch(getApiUrl("/api/identify"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            lat: coords?.lat,
            lng: coords?.lng,
          }),
        });
        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error(
            "AI prepoznava še ni povezana z objavljenim strežnikom. Po objavi prek AI Studio Publish prilepi dobljeni naslov v pogovor, da ga vpišem v TrailSight."
          );
        }
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 429) {
            const rawRetry =
              typeof data.retryAfterSec === "number"
                ? data.retryAfterSec
                : Number(res.headers.get("Retry-After"));
            if (Number.isFinite(rawRetry) && rawRetry > 0) {
              setIdentifyRetryAfterSec(Math.ceil(rawRetry));
            }
          }
          throw new Error(data.error || "Prepoznava slike ni uspela.");
        }
        setIdentifyResult(data.result as IdentificationResult);
      } catch (err) {
        setIdentifyError(
          err instanceof Error ? err.message : "Napaka pri povezavi do strežnika za prepoznavo."
        );
      } finally {
        setIsIdentifying(false);
      }
    },
    [coords]
  );

  const handleCaptureAndIdentify = () => {
    if (!isPreviewMode && cameraActive && videoRef.current) {
      const frame = captureVideoFrame(videoRef.current);
      if (frame) {
        runIdentification(frame.dataUrl, frame.mimeType);
        return;
      }
    }
    // Fallback to gallery/native camera file picker
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const { dataUrl, mimeType } = await compressImageFile(file);
      if (!hasStarted) {
        handleStartPreview();
      }
      runIdentification(dataUrl, mimeType);
    } catch (err) {
      setIdentifyOpen(true);
      setIdentifyRetryAfterSec(null);
      setIdentifyError(err instanceof Error ? err.message : "Slike ni bilo mogoče naložiti.");
    }
  };

  const handleSaveIdentification = () => {
    if (!identifyResult || identifySavedId) return;
    const id = `nat-${Date.now()}`;
    const entry: SavedDiscovery = {
      id,
      type: "nature",
      timestamp: Date.now(),
      title: identifyResult.commonName,
      subtitle: identifyResult.scientificName || identifyResult.category,
      imageDataUrl: identifyImageUrl ?? undefined,
      location: coords ? { lat: coords.lat, lng: coords.lng } : undefined,
      natureResult: identifyResult,
    };
    setSavedLog((prev) => [entry, ...prev].slice(0, 40));
    setIdentifySavedId(id);
  };

  const handleSavePeak = (peak: EnrichedPeak) => {
    const already = savedLog.some((e) => e.type === "peak" && e.title === peak.name);
    if (already) return;
    const entry: SavedDiscovery = {
      id: `pk-${peak.id}-${Date.now()}`,
      type: "peak",
      timestamp: Date.now(),
      title: peak.name,
      subtitle: `${peak.ele !== null ? `${peak.ele} m · ` : ""}${formatDistanceKm(peak.distanceKm)}`,
      location: { lat: peak.lat, lng: peak.lng },
      peakInfo: {
        ele: peak.ele,
        distanceKm: peak.distanceKm,
        bearingDeg: peak.bearingDeg,
        kind: peak.kind,
      },
    };
    setSavedLog((prev) => [entry, ...prev].slice(0, 40));
  };

  const handleSelectPeakFromList = (peak: EnrichedPeak) => {
    setSelectedPeakId(peak.id);
    setMode("peaks");
    // In preview/manual mode, smoothly point view toward selected peak
    if (isPreviewMode || !compassActive) {
      const next = normalizeDeg(peak.bearingDeg - compassOffsetDeg);
      targetHeadingRef.current = next;
      smoothedHeadingRef.current = next;
      setRawHeadingDeg(next);
    }
    setMobileDrawerOpen(false);
  };

  const handleOpenLogEntry = (entry: SavedDiscovery) => {
    if (entry.type === "nature" && entry.natureResult) {
      setIdentifyImageUrl(entry.imageDataUrl ?? null);
      setIdentifyResult(entry.natureResult);
      setIdentifyError(null);
      setIdentifyRetryAfterSec(null);
      setIsIdentifying(false);
      setIdentifySavedId(entry.id);
      setIdentifyOpen(true);
    } else if (entry.type === "peak" && entry.location) {
      const match = enrichedPeaks.find((p) => p.name === entry.title);
      if (match) {
        handleSelectPeakFromList(match);
      }
    }
  };

  const isSelectedPeakSaved = selectedPeak
    ? savedLog.some((e) => e.type === "peak" && e.title === selectedPeak.name)
    : false;

  const peaksInViewCount = useMemo(
    () => enrichedPeaks.filter((p) => Math.abs(p.relativeAngleDeg) <= fovDeg / 2).length,
    [enrichedPeaks, fovDeg]
  );

  // Hidden photo input shared across StartGate, live dock, and fallback picker
  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      onChange={handleFileChange}
      className="hidden"
    />
  );

  if (!hasStarted) {
    return (
      <>
        {hiddenFileInput}
        <StartGate
          onStartLive={handleStartLive}
          onStartPreview={handleStartPreview}
          onPickPhoto={() => fileInputRef.current?.click()}
          isStarting={isStarting}
          errorMessage={startError}
        />
      </>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#0e1216] text-[#f4f2ed]">
      {hiddenFileInput}

      {/* Main viewfinder column */}
      <div className="relative flex-1 h-full overflow-hidden">
        <CameraOverlay
          videoRef={videoRef}
          isPreviewMode={isPreviewMode}
          cameraActive={cameraActive}
          cameraError={cameraError}
          mode={mode}
          headingDeg={effectiveHeading}
          fovDeg={fovDeg}
          visiblePeaks={enrichedPeaks}
          selectedPeakId={selectedPeakId}
          onSelectPeak={(peak) => setSelectedPeakId((prev) => (prev === peak.id ? null : peak.id))}
          onPanHeading={handlePanHeading}
          pitchDeg={pitchDeg}
        />

        {/* Compact top overlay header (1 line, clean typographic telemetry, adapts for landscape phones) */}
        <header
          className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-4 pt-safe ${
            isCompactLandscape ? "h-11" : "h-14"
          }`}
        >
          <div className="pointer-events-auto flex items-center gap-3 min-w-0">
            <ShimmerBrand className={isCompactLandscape ? "text-base" : "text-lg"} />
            <span className="hidden sm:inline text-xs text-[#f4f2ed]/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] truncate">
              {isPreviewMode ? "Predogled: Bled" : gpsStatus === "ready" ? "V živo" : "Iščem GPS..."}
            </span>
          </div>

          {/* Center live compass & coordinates readout */}
          <div className="pointer-events-none flex items-center gap-2 font-mono text-xs font-semibold tabular-nums text-[#f4f2ed] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] whitespace-nowrap shrink-0">
            <span>
              <span className="text-[#e5a93c]">{Math.round(effectiveHeading)}°</span>{" "}
              {cardinalDirectionSl(effectiveHeading)}
            </span>
            {coords && isCompactLandscape && (
              <span className="font-normal text-[11px] text-[#f4f2ed]/80 border-l border-[#f4f2ed]/25 pl-2">
                {formatCoords(coords.lat, coords.lng)}
                {coords.altitude ? ` · ${Math.round(coords.altitude)} m` : ""}
              </span>
            )}
            {coords && !isCompactLandscape && (
              <span className="hidden md:inline font-normal text-[#f4f2ed]/70 ml-1">
                {peaksInViewCount} v kadru
              </span>
            )}
          </div>

          {/* Right compact actions */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSideTab("peaks");
                setMobileDrawerOpen(true);
              }}
              aria-label="Seznam vrhov in nastavitve"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0e1216]/65 text-[#f4f2ed] backdrop-blur-md border border-[#f4f2ed]/15 transition-colors hover:bg-[#0e1216]/85 lg:hidden cursor-pointer"
            >
              <List className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSideTab("log");
                setMobileDrawerOpen(true);
              }}
              aria-label="Dnevnik najdb"
              className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#0e1216]/65 text-[#f4f2ed] backdrop-blur-md border border-[#f4f2ed]/15 transition-colors hover:bg-[#0e1216]/85 lg:hidden cursor-pointer"
            >
              <BookOpen className="h-4.5 w-4.5" />
              {savedLog.length > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#e5a93c]" />
              )}
            </button>
            {isPreviewMode && (
              <button
                type="button"
                onClick={handleStartLive}
                className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0e1216]/65 px-3 text-xs font-medium text-[#f4f2ed] border border-[#f4f2ed]/15 backdrop-blur-md transition-colors hover:bg-[#0e1216]/90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-[#e5a93c]" />
                <span>Kamera</span>
              </button>
            )}
          </div>
        </header>

        {/* Selected Peak info card floating above bottom controls */}
        {selectedPeak && mode === "peaks" && (
          <div
            className={`animate-sheet-in absolute z-30 rounded-2xl border border-[#f4f2ed]/15 bg-[#151b21]/92 backdrop-blur-md shadow-2xl ${
              isCompactLandscape
                ? "bottom-16 left-4 w-80 p-3"
                : "bottom-24 left-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 p-4"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#a8b2bd] font-mono tabular-nums">
                  <span className="text-[#e5a93c] font-semibold">
                    {selectedPeak.ele !== null ? `${selectedPeak.ele} m` : "Višina neznana"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDistanceKm(selectedPeak.distanceKm)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {Math.round(selectedPeak.bearingDeg)}° {selectedPeak.cardinal}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-xl font-semibold tracking-tight text-[#f4f2ed] truncate">
                  {selectedPeak.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPeakId(null)}
                aria-label="Zapri podrobnosti vrha"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#a8b2bd] hover:bg-white/10 hover:text-[#f4f2ed] cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSavePeak(selectedPeak)}
                disabled={isSelectedPeakSaved}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#e5a93c] px-4 text-xs font-semibold text-[#0e1216] transition-colors hover:bg-[#efc062] disabled:bg-[#4aa376] disabled:text-[#0e1216] whitespace-nowrap cursor-pointer"
              >
                {isSelectedPeakSaved ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    <span>V dnevniku</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    <span>Shrani vrh</span>
                  </>
                )}
              </button>

              <a
                href={`https://www.openstreetmap.org/?mlat=${selectedPeak.lat}&mlon=${selectedPeak.lng}#map=14/${selectedPeak.lat}/${selectedPeak.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#f4f2ed]/15 bg-[#0e1216]/70 px-3.5 text-xs font-medium text-[#f4f2ed] transition-colors hover:bg-[#0e1216] whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Zemljevid</span>
              </a>
            </div>
          </div>
        )}

        {/* Bottom thumb-zone control dock */}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-center justify-center px-3 pt-1 sm:px-4 ${
            isCompactLandscape ? "pb-2" : "pb-safe"
          }`}
        >
          <div
            className={`pointer-events-auto flex w-full max-w-md items-center gap-1.5 rounded-2xl border border-[#f4f2ed]/15 bg-[#0e1216]/82 backdrop-blur-md shadow-xl overflow-hidden sm:gap-2 ${
              isCompactLandscape ? "p-1" : "p-1.5"
            }`}
          >
            {/* Mode segmented toggle */}
            <div className="flex min-w-0 flex-1 items-center gap-0.5 rounded-xl bg-white/6 p-0.5 sm:gap-1">
              <button
                type="button"
                onClick={() => setMode("peaks")}
                className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isCompactLandscape ? "min-h-[36px]" : "min-h-[42px] sm:min-h-[44px]"
                } ${
                  mode === "peaks"
                    ? "bg-[#f4f2ed] text-[#0e1216]"
                    : "text-[#c8d0d8] hover:text-[#f4f2ed]"
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>Vrhovi</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("nature")}
                className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer sm:gap-1.5 sm:px-3 sm:text-xs ${
                  isCompactLandscape ? "min-h-[36px]" : "min-h-[42px] sm:min-h-[44px]"
                } ${
                  mode === "nature"
                    ? "bg-[#f4f2ed] text-[#0e1216]"
                    : "text-[#c8d0d8] hover:text-[#f4f2ed]"
                }`}
              >
                <Leaf className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>Rastline</span>
              </button>
            </div>

            {/* Primary capture/identify CTA */}
            <button
              type="button"
              onClick={handleCaptureAndIdentify}
              className={`group inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#e5a93c]/50 bg-[#7f5a18]/82 pl-1.5 pr-3 text-[11px] font-semibold text-[#fdfaf2] transition-all duration-150 hover:bg-[#966a1e]/90 active:scale-[0.97] whitespace-nowrap cursor-pointer sm:pr-3.5 sm:text-xs ${
                isCompactLandscape ? "min-h-[36px]" : "min-h-[42px] sm:min-h-[44px]"
              }`}
            >
              <span className="holo-camera-ring shrink-0 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
                <span
                  className={`holo-camera-ring-inner ${
                    isCompactLandscape ? "h-5 w-5" : "h-6 w-6"
                  }`}
                >
                  <Camera className={isCompactLandscape ? "h-3 w-3" : "h-3.5 w-3.5"} />
                </span>
              </span>
              <span>Prepoznaj</span>
            </button>

            {/* Quick gallery upload trigger */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Naloži sliko iz galerije"
              title="Naloži sliko iz galerije"
              className={`flex shrink-0 items-center justify-center rounded-xl border border-[#f4f2ed]/15 bg-white/6 text-[#f4f2ed] transition-colors hover:bg-white/14 cursor-pointer ${
                isCompactLandscape ? "h-[36px] w-[36px]" : "h-[42px] w-[42px] sm:h-[44px] sm:w-[44px]"
              }`}
            >
              <Upload className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop persistent right sidebar */}
      <aside className="hidden lg:flex h-full w-88 xl:w-96 shrink-0 flex-col border-l border-[#f4f2ed]/10 bg-[#151b21]">
        {/* Location summary bar */}
        <div className="border-b border-[#f4f2ed]/10 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#d2d9e0] min-w-0">
              <Navigation className="h-3.5 w-3.5 text-[#e5a93c] shrink-0" />
              <span className="truncate">
                {isPreviewMode ? "Predogled · Bled" : "Trenutna lokacija"}
              </span>
            </div>
            {coords && (
              <span className="font-mono text-[11px] tabular-nums text-[#a8b2bd] shrink-0">
                {coords.altitude ? `${Math.round(coords.altitude)} m` : ""}
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-[#8e99a6]">
            {coords ? formatCoords(coords.lat, coords.lng) : "Čakam na GPS signal..."}
          </p>
        </div>

        {/* Sidebar tabs */}
        <div className="flex items-center gap-1 border-b border-[#f4f2ed]/10 p-2">
          <button
            type="button"
            onClick={() => setSideTab("peaks")}
            className={`min-h-[38px] flex-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              sideTab === "peaks"
                ? "bg-[#1c242c] text-[#f4f2ed]"
                : "text-[#a8b2bd] hover:text-[#f4f2ed]"
            }`}
          >
            Vrhovi ({enrichedPeaks.length})
          </button>
          <button
            type="button"
            onClick={() => setSideTab("log")}
            className={`min-h-[38px] flex-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              sideTab === "log"
                ? "bg-[#1c242c] text-[#f4f2ed]"
                : "text-[#a8b2bd] hover:text-[#f4f2ed]"
            }`}
          >
            Dnevnik ({savedLog.length})
          </button>
        </div>

        <div className="flex-1 overflow-hidden">
          {sideTab === "peaks" ? (
            <PeaksPanel
              peaks={enrichedPeaks}
              selectedPeakId={selectedPeakId}
              onSelectPeak={handleSelectPeakFromList}
              compassOffsetDeg={compassOffsetDeg}
              onChangeCompassOffset={setCompassOffsetDeg}
              radiusKm={radiusKm}
              onChangeRadiusKm={setRadiusKm}
              minEle={minEle}
              onChangeMinEle={setMinEle}
              isLoadingPeaks={isLoadingPeaks}
              peaksError={peaksError}
              onRefreshPeaks={() => coords && fetchPeaks(coords, radiusKm, true)}
              fovDeg={fovDeg}
            />
          ) : (
            <FieldLogPanel
              entries={savedLog}
              onOpenEntry={handleOpenLogEntry}
              onDeleteEntry={(id) => setSavedLog((prev) => prev.filter((e) => e.id !== id))}
            />
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[#f4f2ed]/8 px-4 py-2 text-[10px] text-[#7c8794]">
          <span>TrailSight <span className="text-[#e5a93c]">by m4dj</span></span>
          <span className="font-mono tabular-nums">v{APP_VERSION}</span>
        </div>
      </aside>

      {/* Mobile slide-up drawer for peaks list & field log */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="animate-sheet-in flex h-[80dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[#f4f2ed]/15 bg-[#151b21]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5">
              <div className="h-1.5 w-10 rounded-full bg-[#f4f2ed]/20" />
            </div>

            <div className="flex items-center justify-between border-b border-[#f4f2ed]/10 px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-[#0e1216] p-0.5">
                <button
                  type="button"
                  onClick={() => setSideTab("peaks")}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    sideTab === "peaks" ? "bg-[#1c242c] text-[#f4f2ed]" : "text-[#a8b2bd]"
                  }`}
                >
                  Vrhovi ({enrichedPeaks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab("log")}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    sideTab === "log" ? "bg-[#1c242c] text-[#f4f2ed]" : "text-[#a8b2bd]"
                  }`}
                >
                  Dnevnik ({savedLog.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Zapri"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#a8b2bd] hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-hidden">
              {sideTab === "peaks" ? (
                <PeaksPanel
                  peaks={enrichedPeaks}
                  selectedPeakId={selectedPeakId}
                  onSelectPeak={handleSelectPeakFromList}
                  compassOffsetDeg={compassOffsetDeg}
                  onChangeCompassOffset={setCompassOffsetDeg}
                  radiusKm={radiusKm}
                  onChangeRadiusKm={setRadiusKm}
                  minEle={minEle}
                  onChangeMinEle={setMinEle}
                  isLoadingPeaks={isLoadingPeaks}
                  peaksError={peaksError}
                  onRefreshPeaks={() => coords && fetchPeaks(coords, radiusKm, true)}
                  fovDeg={fovDeg}
                />
              ) : (
                <FieldLogPanel
                  entries={savedLog}
                  onOpenEntry={(entry) => {
                    setMobileDrawerOpen(false);
                    handleOpenLogEntry(entry);
                  }}
                  onDeleteEntry={(id) => setSavedLog((prev) => prev.filter((e) => e.id !== id))}
                />
              )}
            </div>
            <div className="flex items-center justify-between border-t border-[#f4f2ed]/8 px-4 py-2 pb-safe text-[10px] text-[#7c8794]">
              <span>TrailSight <span className="text-[#e5a93c]">by m4dj</span></span>
              <span className="font-mono tabular-nums">v{APP_VERSION}</span>
            </div>
          </div>
        </div>
      )}

      {/* AI Plant & Nature identification modal */}
      {identifyOpen && (
        <IdentifyModal
          imageDataUrl={identifyImageUrl}
          isLoading={isIdentifying}
          error={identifyError}
          retryAfterSec={identifyRetryAfterSec}
          result={identifyResult}
          isSaved={identifySavedId !== null}
          onSave={handleSaveIdentification}
          onRetry={() => {
            if (identifyImageUrl) {
              runIdentification(identifyImageUrl, identifyMimeType);
            }
          }}
          onClose={() => setIdentifyOpen(false)}
        />
      )}
    </div>
  );
}
