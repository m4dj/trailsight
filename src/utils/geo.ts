import type { EnrichedPeak, GeoCoords, RawPeak } from "../types.ts";

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function angularDiffDeg(targetDeg: number, headingDeg: number): number {
  const diff = normalizeDeg(targetDeg - headingDeg);
  return diff > 180 ? diff - 360 : diff;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function bearingDegrees(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const y = Math.sin((lng2 - lng1) * DEG_TO_RAD) * Math.cos(lat2 * DEG_TO_RAD);
  const x =
    Math.cos(lat1 * DEG_TO_RAD) * Math.sin(lat2 * DEG_TO_RAD) -
    Math.sin(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.cos((lng2 - lng1) * DEG_TO_RAD);
  return normalizeDeg(Math.atan2(y, x) * RAD_TO_DEG);
}

/**
 * Rough vertical elevation angle in degrees with Earth curvature refraction correction.
 */
export function elevationAngleDeg(
  observerEleM: number | null,
  targetEleM: number | null,
  distanceKm: number
): number {
  if (targetEleM === null || distanceKm < 0.05) return 0;
  const baseEle = observerEleM ?? 500;
  const distM = distanceKm * 1000;
  // Standard terrestrial refraction factor k ≈ 0.13
  const curvatureDropM = (distM * distM * (1 - 0.13)) / (2 * EARTH_RADIUS_KM * 1000);
  const deltaH = targetEleM - baseEle - curvatureDropM;
  return Math.atan2(deltaH, distM) * RAD_TO_DEG;
}

const SL_CARDINALS = ["S", "SV", "V", "JV", "J", "JZ", "Z", "SZ"] as const;

export function cardinalDirectionSl(deg: number): string {
  const idx = Math.round(normalizeDeg(deg) / 45) % 8;
  return SL_CARDINALS[idx];
}

export function formatDistanceKm(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1).replace(".", ",")} km`;
}

export function formatCoords(lat: number, lng: number): string {
  const latDir = lat >= 0 ? "S" : "J";
  const lngDir = lng >= 0 ? "V" : "Z";
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function enrichPeaks(
  peaks: RawPeak[],
  coords: GeoCoords,
  headingDeg: number
): EnrichedPeak[] {
  return peaks
    .map((peak) => {
      const distanceKm = haversineDistanceKm(coords.lat, coords.lng, peak.lat, peak.lng);
      const bearingDeg = bearingDegrees(coords.lat, coords.lng, peak.lat, peak.lng);
      const relativeAngleDeg = angularDiffDeg(bearingDeg, headingDeg);
      const elevAngle = elevationAngleDeg(coords.altitude, peak.ele, distanceKm);
      return {
        ...peak,
        distanceKm,
        bearingDeg,
        relativeAngleDeg,
        cardinal: cardinalDirectionSl(bearingDeg),
        elevationAngleDeg: elevAngle,
      };
    })
    .filter((p) => p.distanceKm >= 0.08);
}

/**
 * Smooth shortest-angle low-pass filter for compass stability.
 */
export function smoothHeading(current: number, target: number, alpha = 0.22): number {
  const delta = angularDiffDeg(target, current);
  return normalizeDeg(current + delta * alpha);
}
