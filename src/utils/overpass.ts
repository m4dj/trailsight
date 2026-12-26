import type { PeakKind, RawPeak } from "../types.ts";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function parseElevation(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const cleaned = String(raw).replace(",", ".").match(/-?\d+(\.\d+)?/);
  if (!cleaned) return null;
  const val = Math.round(Number(cleaned[0]));
  return Number.isFinite(val) && val > -500 && val < 9000 ? val : null;
}

function classifyKind(tags: Record<string, string | undefined>): PeakKind | null {
  if (tags.natural === "peak" || tags.natural === "volcano") return "peak";
  if (tags.natural === "saddle") return "saddle";
  if (tags.tourism === "alpine_hut" || tags.tourism === "wilderness_hut") return "hut";
  if (tags.tourism === "viewpoint") return "viewpoint";
  return null;
}

/**
 * Direct browser OpenStreetMap Overpass query used as fallback when TrailSight
 * is hosted statically (e.g. GitHub Pages) without the /api/peaks Express proxy.
 */
export async function fetchPeaksDirectFromOverpass(
  lat: number,
  lng: number,
  radiusKm: number
): Promise<RawPeak[]> {
  const radiusMeters = Math.round(Math.max(5, Math.min(60, radiusKm)) * 1000);
  const query = `
[out:json][timeout:12];
(
  node["natural"="peak"]["name"](around:${radiusMeters},${lat},${lng});
  node["natural"="saddle"]["name"](around:${Math.min(radiusMeters, 25000)},${lat},${lng});
  node["tourism"="alpine_hut"]["name"](around:${Math.min(radiusMeters, 25000)},${lat},${lng});
  node["tourism"="viewpoint"]["name"](around:${Math.min(radiusMeters, 20000)},${lat},${lng});
);
out tags body 1200;
`.trim();

  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14000);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        lastError = new Error(`Overpass HTTP ${response.status}`);
        continue;
      }

      const data = (await response.json()) as {
        elements?: Array<{
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          tags?: Record<string, string | undefined>;
        }>;
      };

      const elements = Array.isArray(data.elements) ? data.elements : [];
      const seen = new Set<string>();
      const results: RawPeak[] = [];

      for (const el of elements) {
        const tags = el.tags ?? {};
        const name = (tags["name:sl"] || tags.name || "").trim();
        if (!name || typeof el.lat !== "number" || typeof el.lon !== "number") continue;
        const kind = classifyKind(tags);
        if (!kind) continue;

        const dedupeKey = `${kind}:${name.toLowerCase()}:${el.lat.toFixed(2)}:${el.lon.toFixed(2)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        results.push({
          id: `${el.type}-${el.id}`,
          name,
          lat: el.lat,
          lng: el.lon,
          ele: parseElevation(tags.ele),
          kind,
          wikipedia: tags.wikipedia,
        });
      }

      return results;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError ?? new Error("OpenStreetMap trenutno ne odgovarja.");
}
