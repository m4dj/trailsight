export type PeakKind = "peak" | "saddle" | "viewpoint" | "hut";

export interface RawPeak {
  id: string;
  name: string;
  lat: number;
  lng: number;
  ele: number | null;
  kind: PeakKind;
  wikipedia?: string;
}

export interface EnrichedPeak extends RawPeak {
  distanceKm: number;
  bearingDeg: number;
  relativeAngleDeg: number; // -180..180 relative to current heading
  cardinal: string;
  elevationAngleDeg: number;
}

export interface GeoCoords {
  lat: number;
  lng: number;
  altitude: number | null;
  accuracy: number | null;
}

export type AppMode = "peaks" | "nature";
export type ActiveView = "ar" | "list" | "log";
export type SafetyLevel = "safe" | "protected" | "caution" | "toxic" | "neutral";

export interface IdentificationResult {
  isNatureSubject: boolean;
  commonName: string;
  scientificName: string;
  category: string;
  confidence: "Visoka" | "Srednja" | "Nizka";
  description: string;
  habitat: string;
  safetyNote: string;
  safetyLevel: SafetyLevel;
  characteristics: string[];
  interestingFact: string;
}

export interface SavedDiscovery {
  id: string;
  type: "nature" | "peak";
  timestamp: number;
  title: string;
  subtitle: string;
  imageDataUrl?: string;
  location?: { lat: number; lng: number };
  natureResult?: IdentificationResult;
  peakInfo?: {
    ele: number | null;
    distanceKm: number;
    bearingDeg: number;
    kind: PeakKind;
  };
}
