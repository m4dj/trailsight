import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface CachedPeaksEntry {
  timestamp: number;
  peaks: PeakItem[];
}

interface PeakItem {
  id: string;
  name: string;
  lat: number;
  lng: number;
  ele: number | null;
  kind: "peak" | "saddle" | "viewpoint" | "hut";
  wikipedia?: string;
}

const peaksCache = new Map<string, CachedPeaksEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000;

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

function classifyKind(tags: Record<string, string | undefined>): PeakItem["kind"] | null {
  if (tags.natural === "peak" || tags.natural === "volcano") return "peak";
  if (tags.natural === "saddle") return "saddle";
  if (tags.tourism === "alpine_hut" || tags.tourism === "wilderness_hut") return "hut";
  if (tags.tourism === "viewpoint") return "viewpoint";
  return null;
}

async function fetchFromOverpass(query: string): Promise<PeakItem[]> {
  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14000);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "TrailSightApp/1.0 by m4dj (OpenStreetMap peak overlay)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        lastError = new Error(`Overpass HTTP ${response.status} (${endpoint})`);
        continue;
      }

      const data = (await response.json()) as {
        elements?: Array<{
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string | undefined>;
        }>;
      };

      const elements = Array.isArray(data.elements) ? data.elements : [];
      const seen = new Set<string>();
      const results: PeakItem[] = [];

      for (const el of elements) {
        const tags = el.tags ?? {};
        const name = (tags["name:sl"] || tags.name || "").trim();
        if (!name) continue;
        const lat = typeof el.lat === "number" ? el.lat : el.center?.lat;
        const lng = typeof el.lon === "number" ? el.lon : el.center?.lon;
        if (typeof lat !== "number" || typeof lng !== "number") continue;

        const kind = classifyKind(tags);
        if (!kind) continue;

        const dedupeKey = `${kind}:${name.toLowerCase()}:${lat.toFixed(2)}:${lng.toFixed(2)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        results.push({
          id: `${el.type}-${el.id}`,
          name,
          lat,
          lng,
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

  throw lastError ?? new Error("Napaka pri pridobivanju vrhov iz OpenStreetMap.");
}

async function createServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "12mb" }));

  // Allow GitHub Pages frontend (m4dj.github.io) to call backend API securely
  const allowedOrigins = new Set<string>([
    "https://m4dj.github.io",
    "http://localhost:3000",
  ]);
  if (process.env.APP_URL) {
    try {
      allowedOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === "string" && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Expose-Headers", "Retry-After");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Simple in-memory rate limit for AI identification (20 requests / 10 min per IP)
  const identifyHits = new Map<string, number[]>();
  const RATE_WINDOW_MS = 10 * 60 * 1000;
  const RATE_MAX_REQUESTS = 20;

  function formatWaitTimeSl(seconds: number): string {
    const safe = Math.max(1, Math.ceil(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    if (mins > 0 && secs > 0) return `${mins} min ${secs} s`;
    if (mins > 0) return `${mins} min`;
    return `${secs} s`;
  }

  function checkIdentifyRateLimit(ip: string): {
    allowed: boolean;
    retryAfterSec: number;
    remaining: number;
  } {
    const now = Date.now();
    const recent = (identifyHits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQUESTS) {
      identifyHits.set(ip, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfterSec, remaining: 0 };
    }
    recent.push(now);
    identifyHits.set(ip, recent);
    if (identifyHits.size > 500) {
      const oldestKey = identifyHits.keys().next().value;
      if (oldestKey) identifyHits.delete(oldestKey);
    }
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, RATE_MAX_REQUESTS - recent.length),
    };
  }

  // GET /api/peaks?lat=46.37&lng=14.10&radiusKm=35
  app.get("/api/peaks", async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawRadius = Number(req.query.radiusKm || 35);
    const radiusKm = Math.max(5, Math.min(60, Number.isFinite(rawRadius) ? rawRadius : 35));

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: "Neveljavne GPS koordinate." });
      return;
    }

    const cacheKey = `${lat.toFixed(2)}:${lng.toFixed(2)}:${Math.round(radiusKm)}`;
    const cached = peaksCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      res.json({ peaks: cached.peaks, source: "overpass-cache" });
      return;
    }

    const radiusMeters = Math.round(radiusKm * 1000);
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

    try {
      const peaks = await fetchFromOverpass(query);
      peaksCache.set(cacheKey, { timestamp: Date.now(), peaks });
      // Trim cache size politely
      if (peaksCache.size > 60) {
        const oldestKey = peaksCache.keys().next().value;
        if (oldestKey) peaksCache.delete(oldestKey);
      }
      res.json({ peaks, source: "overpass" });
    } catch (err) {
      console.error("Overpass fetch failed:", err);
      res.status(502).json({
        error: "OpenStreetMap strežnik vrhov trenutno ne odgovarja. Poskusi znova čez trenutek.",
      });
    }
  });

  // POST /api/identify — AI botanical & nature identification via Gemini Interactions API
  app.post("/api/identify", async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || "unknown";
      const rateLimit = checkIdentifyRateLimit(clientIp);
      if (!rateLimit.allowed) {
        const waitText = formatWaitTimeSl(rateLimit.retryAfterSec);
        res.setHeader("Retry-After", String(rateLimit.retryAfterSec));
        res.status(429).json({
          error: `Dosegel si omejitev ${RATE_MAX_REQUESTS} prepoznav v 10 minutah. Počakaj še ${waitText} in poskusi znova.`,
          retryAfterSec: rateLimit.retryAfterSec,
          limit: RATE_MAX_REQUESTS,
          windowMinutes: 10,
        });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "Strežniški API ključ za Gemini ni nastavljen (Settings > Secrets).",
        });
        return;
      }

      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        lat?: unknown;
        lng?: unknown;
      };

      if (typeof body.imageBase64 !== "string" || body.imageBase64.length < 100) {
        res.status(400).json({ error: "Manjka zajeta fotografija za prepoznavo." });
        return;
      }

      const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp"]);
      const mimeType = typeof body.mimeType === "string" && allowedMimes.has(body.mimeType)
        ? body.mimeType
        : "image/jpeg";

      // Strip data URL prefix if client sent one
      const cleanBase64 = body.imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      if (cleanBase64.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: "Fotografija je prevelika (največ ~7 MB)." });
        return;
      }

      const locationHint =
        typeof body.lat === "number" &&
        typeof body.lng === "number" &&
        Number.isFinite(body.lat) &&
        Number.isFinite(body.lng)
          ? `Približna GPS lokacija uporabnika: ${body.lat.toFixed(3)}, ${body.lng.toFixed(3)}.`
          : "GPS lokacija ni na voljo.";

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        store: false,
        system_instruction: `Si natančen slovenski botanik, gozdar in gorski naravoslovec.
Analiziraj priloženo fotografijo iz narave in identificiraj glavno rastlino, drevo, gobo, cvetlico, žival, lišaj, kamnino ali drug naravni pojav na sliki.
Odgovarjaj izključno v naravni, strokovno točni slovenščini.
Če na sliki ni rastline ali naravnega objekta (ali je slika zelo zamegljena), to jasno napiši in nastavi isNatureSubject na false ter confidence na "Nizka".
Pri gobah in potencialno strupenih rastlinah bodi vedno izrazito previden glede užitnosti — v dvomu vedno opozori, da je treba vrsto preveriti v živo s strokovnjakom.`,
        input: [
          {
            type: "image",
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: "text",
            text: `Identificiraj glavni naravni motiv na tej fotografiji. ${locationHint}`,
          },
        ],
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              isNatureSubject: {
                type: "boolean",
                description: "Ali je na sliki jasno viden naravni motiv (rastlina, drevo, goba, žival, kamnina).",
              },
              commonName: {
                type: "string",
                description: "Slovensko splošno ime vrste ali motiva (npr. Navadna planika, Gorski javor, Gams).",
              },
              scientificName: {
                type: "string",
                description: "Znanstveno latinsko ime vrste, če je prepoznavno, sicer prazen niz.",
              },
              category: {
                type: "string",
                description: "Ena od kategorij: Rastlina, Cvetlica, Drevo / grm, Goba, Žival, Kamnina, Krajina, Drugo.",
              },
              confidence: {
                type: "string",
                enum: ["Visoka", "Srednja", "Nizka"],
                description: "Stopnja zanesljivosti vizualne prepoznave.",
              },
              description: {
                type: "string",
                description: "Jedrnat opis (2 do 3 stavki) v slovenščini.",
              },
              habitat: {
                type: "string",
                description: "Tipično rastišče, nadmorska višina in čas cvetenja oziroma pojavljanja.",
              },
              safetyNote: {
                type: "string",
                description: "Kratek opomnik o užitnosti, strupenosti ali zakonski zaščitenosti vrste.",
              },
              safetyLevel: {
                type: "string",
                enum: ["safe", "protected", "caution", "toxic", "neutral"],
                description: "safe = varno/užitno, protected = zaščiteno, caution = previdnost, toxic = strupeno, neutral = ni relevantno.",
              },
              characteristics: {
                type: "array",
                items: { type: "string" },
                description: "3 do 4 kratke prepoznavne značilnosti, vidne na sliki ali značilne za vrsto.",
              },
              interestingFact: {
                type: "string",
                description: "Ena zanimivost o vrsti v slovenščini.",
              },
            },
            required: [
              "isNatureSubject",
              "commonName",
              "scientificName",
              "category",
              "confidence",
              "description",
              "habitat",
              "safetyNote",
              "safetyLevel",
              "characteristics",
              "interestingFact",
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "Model ni vrnil rezultata prepoznave. Poskusi z ostrejšo sliko." });
        return;
      }

      const result = JSON.parse(rawText);
      res.json({ result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("Identify API error:", message);

      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED") || message.includes("403")) {
        res.status(403).json({
          error: "Preveri Gemini API ključ v nastavitvah (Settings > Secrets).",
        });
        return;
      }
      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error: "Dosežena je omejitev zahtevkov. Počakaj trenutek in poskusi znova.",
        });
        return;
      }

      res.status(500).json({
        error: "Prepoznava slike trenutno ni uspela. Poskusi znova.",
      });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Fallback for client routes in dev if needed
    app.use("*", async (req, res, next) => {
      if (req.originalUrl.startsWith("/api/")) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, "index.html");
        let template = fs.readFileSync(indexPath, "utf-8");
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(template);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TrailSight server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
