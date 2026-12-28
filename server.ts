import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Geographic guard rails for KNUST Obuasi Campus / Obuasi Municipal enclave (Ashanti Region, Ghana)
const OBUASI_BOUNDS = {
  minLat: 5.95,
  maxLat: 6.45,
  minLng: -1.95,
  maxLng: -1.40,
};

// Shared Gemini client (server-side only — never sent to browser)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

interface OsmResponse {
  elements?: OsmElement[];
}

interface GeoJsonFeature {
  type: 'Feature';
  id: string;
  geometry:
    | { type: 'Point'; coordinates: [number, number] }
    | { type: 'LineString'; coordinates: Array<[number, number]> }
    | { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  properties: Record<string, unknown>;
}

interface OsmPayload {
  fetchedAt: string;
  source: string;
  attribution: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
  features: GeoJsonFeature[];
}

interface OsmCacheEntry {
  timestamp: number;
  data: OsmPayload;
}

const osmCache = new Map<string, OsmCacheEntry>();
const osmInFlight = new Map<string, Promise<OsmPayload>>();
const OSM_CACHE_TTL_MS = 15 * 60 * 1000;
const OSM_STALE_MAX_MS = 24 * 60 * 60 * 1000;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const history = (buckets.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    history.push(now);
    buckets.set(ip, history);
    // Periodic opportunistic pruning
    if (buckets.size > 500) {
      for (const [key, times] of buckets.entries()) {
        if (times.every((ts) => now - ts >= windowMs)) buckets.delete(key);
      }
    }
    next();
  };
}

function classifyOsmElement(tags: Record<string, string>): string {
  if (
    tags.amenity === 'university' ||
    tags.amenity === 'college' ||
    tags.landuse === 'education'
  ) {
    return 'campus_boundary';
  }
  if (tags.highway) {
    if (
      tags.highway === 'footway' ||
      tags.highway === 'path' ||
      tags.highway === 'pedestrian' ||
      tags.highway === 'steps' ||
      tags.highway === 'cycleway'
    ) {
      return 'footpath';
    }
    return 'road';
  }
  if (tags.barrier === 'gate' || tags.entrance) {
    return 'entrance';
  }
  if (tags.amenity === 'parking') {
    return 'parking';
  }
  if (
    tags.leisure === 'pitch' ||
    tags.leisure === 'park' ||
    tags.leisure === 'garden' ||
    tags.leisure === 'sports_centre' ||
    tags.leisure === 'playground' ||
    tags.landuse === 'grass' ||
    tags.landuse === 'recreation_ground'
  ) {
    return 'greenspace';
  }
  if (
    tags.tourism === 'hostel' ||
    tags.tourism === 'guest_house' ||
    tags.tourism === 'hotel' ||
    tags.building === 'dormitory'
  ) {
    return 'accommodation';
  }
  if (
    tags.shop === 'supermarket' ||
    tags.shop === 'convenience' ||
    tags.shop === 'stationery' ||
    tags.shop === 'copyshop' ||
    tags.shop === 'books' ||
    tags.shop === 'pharmacy' ||
    tags.amenity === 'bank' ||
    tags.amenity === 'atm' ||
    tags.amenity === 'pharmacy' ||
    tags.amenity === 'clinic' ||
    tags.amenity === 'hospital' ||
    tags.amenity === 'restaurant' ||
    tags.amenity === 'fast_food' ||
    tags.amenity === 'cafe' ||
    tags.amenity === 'internet_cafe' ||
    tags.amenity === 'bus_station' ||
    tags.amenity === 'marketplace' ||
    tags.amenity === 'fuel' ||
    tags.amenity === 'library'
  ) {
    return 'essential';
  }
  if (tags.building) {
    return 'building';
  }
  return 'poi';
}

function osmElementsToGeoJson(elements: OsmElement[]): GeoJsonFeature[] {
  const features: GeoJsonFeature[] = [];
  const seenIds = new Set<string>();

  for (const el of elements) {
    const tags = el.tags ?? {};
    if (Object.keys(tags).length === 0) continue;

    const featureId = `osm/${el.type}/${el.id}`;
    if (seenIds.has(featureId)) continue;

    const featureKind = classifyOsmElement(tags);
    const baseProps: Record<string, unknown> = {
      osmId: featureId,
      featureKind,
      name: tags.name || tags['name:en'] || '',
      tags,
    };

    if (
      el.type === 'node' &&
      typeof el.lat === 'number' &&
      typeof el.lon === 'number' &&
      Number.isFinite(el.lat) &&
      Number.isFinite(el.lon)
    ) {
      seenIds.add(featureId);
      features.push({
        type: 'Feature',
        id: featureId,
        geometry: {
          type: 'Point',
          coordinates: [el.lon, el.lat],
        },
        properties: baseProps,
      });
    } else if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 2) {
      const coords: Array<[number, number]> = el.geometry
        .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lon))
        .map((pt) => [pt.lon, pt.lat]);
      if (coords.length < 2) continue;

      const first = coords[0];
      const last = coords[coords.length - 1];
      const isClosed =
        coords.length >= 4 && first[0] === last[0] && first[1] === last[1];
      const isAreaKind =
        featureKind === 'building' ||
        featureKind === 'campus_boundary' ||
        featureKind === 'parking' ||
        featureKind === 'greenspace';

      seenIds.add(featureId);
      if (isClosed && isAreaKind) {
        features.push({
          type: 'Feature',
          id: featureId,
          geometry: {
            type: 'Polygon',
            coordinates: [coords],
          },
          properties: baseProps,
        });
      } else {
        features.push({
          type: 'Feature',
          id: featureId,
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
          properties: baseProps,
        });
      }
    } else if ((el.type === 'relation' || el.type === 'way') && el.center) {
      if (!Number.isFinite(el.center.lat) || !Number.isFinite(el.center.lon)) continue;
      seenIds.add(featureId);
      features.push({
        type: 'Feature',
        id: featureId,
        geometry: {
          type: 'Point',
          coordinates: [el.center.lon, el.center.lat],
        },
        properties: baseProps,
      });
    }
  }

  return features;
}

async function fetchOverpass(query: string): Promise<OsmResponse> {
  let lastError: Error | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'KNUST-Obuasi-Campus-Explorer/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`Overpass responded with HTTP ${res.status}`);
      }
      return (await res.json()) as OsmResponse;
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error('Unable to reach OpenStreetMap Overpass API.');
}

function isValidGeminiProfile(obj: unknown): obj is {
  summary: string;
  campusSignificance: string;
  associatedFacilities: string[];
  spatialRelationships: string;
  uncertaintyNotes: string[];
} {
  if (!obj || typeof obj !== 'object') return false;
  const p = obj as Record<string, unknown>;
  return (
    typeof p.summary === 'string' &&
    p.summary.trim().length > 0 &&
    typeof p.campusSignificance === 'string' &&
    Array.isArray(p.associatedFacilities) &&
    typeof p.spatialRelationships === 'string' &&
    Array.isArray(p.uncertaintyNotes)
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const osmLimiter = createRateLimiter(15, 60_000);
  const geminiLimiter = createRateLimiter(20, 60_000);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'knust-obuasi-atlas',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Live OpenStreetMap Overpass proxy restricted to the Obuasi / KNUST enclave
  app.get('/api/osm/campus', osmLimiter, async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawScope = String(req.query.scope ?? 'campus').toLowerCase();
    const scope =
      rawScope === 'hostels' || rawScope === 'essentials' ? rawScope : 'campus';
    const defaultRadius = scope === 'campus' ? 850 : 5000;
    const rawRadius = Number(req.query.radius ?? defaultRadius);
    const maxRadius = 5000;
    const radiusMeters = Math.min(
      Math.max(Number.isFinite(rawRadius) ? rawRadius : defaultRadius, 200),
      maxRadius
    );
    const forceRefresh = req.query.refresh === '1';

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < OBUASI_BOUNDS.minLat ||
      lat > OBUASI_BOUNDS.maxLat ||
      lng < OBUASI_BOUNDS.minLng ||
      lng > OBUASI_BOUNDS.maxLng
    ) {
      res.status(400).json({
        error:
          'Coordinates must lie within the KNUST Obuasi Campus / Obuasi Municipal area (lat 5.95..6.45, lng -1.95..-1.40).',
      });
      return;
    }

    const cacheKey = `${scope}:${lat.toFixed(4)},${lng.toFixed(4)},${Math.round(radiusMeters)}`;
    const cached = osmCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < OSM_CACHE_TTL_MS) {
      res.json({ ...cached.data, fromCache: true, staleFallback: false });
      return;
    }

    const existingPromise = osmInFlight.get(cacheKey);
    if (existingPromise) {
      try {
        const data = await existingPromise;
        res.json({ ...data, fromCache: true, staleFallback: false });
        return;
      } catch {
        // Fall through to stale cache handling below
      }
    }

    const latDelta = radiusMeters / 111320;
    const lngDelta = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
    const south = (lat - latDelta).toFixed(6);
    const west = (lng - lngDelta).toFixed(6);
    const north = (lat + latDelta).toFixed(6);
    const east = (lng + lngDelta).toFixed(6);
    const bbox = `${south},${west},${north},${east}`;

    // Keep wide-area queries (up to 5 km) lightweight by avoiding anonymous building polygons
    let query: string;
    if (scope === 'hostels') {
      query = `
        [out:json][timeout:14];
        (
          node["tourism"~"hostel|guest_house|hotel"](${bbox});
          way["tourism"~"hostel|guest_house|hotel"](${bbox});
          node["building"="dormitory"](${bbox});
          way["building"="dormitory"](${bbox});
          node["name"~"hostel|lodge|residence|hall|inn|guesthouse",i](${bbox});
          way["name"~"hostel|lodge|residence|hall|inn|guesthouse",i](${bbox});
          node["place"~"suburb|neighbourhood|quarter|village|town"](${bbox});
        );
        out center;
      `;
    } else if (scope === 'essentials') {
      query = `
        [out:json][timeout:14];
        (
          node["amenity"~"restaurant|fast_food|cafe|bank|atm|pharmacy|clinic|hospital|doctors|bus_station|marketplace|internet_cafe|library|fuel"](${bbox});
          way["amenity"~"restaurant|fast_food|cafe|bank|atm|pharmacy|clinic|hospital|bus_station|marketplace|library|fuel"](${bbox});
          node["shop"~"supermarket|convenience|stationery|copyshop|books|pharmacy|electronics|mobile_phone"](${bbox});
          way["shop"~"supermarket|convenience|stationery|copyshop|books|pharmacy"](${bbox});
        );
        out center;
      `;
    } else if (radiusMeters > 1500) {
      query = `
        [out:json][timeout:14];
        (
          node["amenity"~"university|college|parking|library|cafe|restaurant|fast_food|clinic|hospital|pharmacy|bank|atm|bus_station|marketplace"](${bbox});
          way["amenity"~"university|college|library|hospital|clinic|marketplace"](${bbox});
          way["landuse"="education"](${bbox});
          node["tourism"~"hostel|guest_house|hotel"](${bbox});
          node["place"~"suburb|neighbourhood|quarter"](${bbox});
        );
        out center;
      `;
    } else {
      query = `
        [out:json][timeout:12];
        (
          way["amenity"~"university|college|parking|library|cafe|restaurant|clinic|hospital|pharmacy|bank|atm|place_of_worship"](${bbox});
          node["amenity"~"university|college|parking|library|cafe|restaurant|fast_food|clinic|hospital|pharmacy|bank|atm|toilets|bus_station"](${bbox});
          relation["amenity"~"university|college"](${bbox});
          way["building"](${bbox});
          way["highway"~"primary|secondary|tertiary|unclassified|residential|service|footway|path|pedestrian|steps"](${bbox});
          node["barrier"="gate"](${bbox});
          node["entrance"](${bbox});
          way["leisure"~"pitch|park|garden|sports_centre|playground"](${bbox});
          way["landuse"~"recreation_ground|grass|education"](${bbox});
          node["tourism"](${bbox});
          node["name"](${bbox});
        );
        out body geom;
      `;
    }

    const fetchPromise = (async (): Promise<OsmPayload> => {
      const osmJson = await fetchOverpass(query);
      const elements = Array.isArray(osmJson.elements) ? osmJson.elements : [];
      const features = osmElementsToGeoJson(elements);
      const payload: OsmPayload = {
        fetchedAt: new Date().toISOString(),
        source: 'OpenStreetMap via Overpass API',
        attribution: '© OpenStreetMap contributors',
        center: { lat, lng },
        radiusMeters,
        features,
      };
      osmCache.set(cacheKey, { timestamp: Date.now(), data: payload });
      return payload;
    })();

    osmInFlight.set(cacheKey, fetchPromise);

    try {
      const payload = await fetchPromise;
      res.json({ ...payload, fromCache: false, staleFallback: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OpenStreetMap query failed.';
      // Graceful stale-cache fallback so temporary Overpass outages do not break the atlas
      if (cached && Date.now() - cached.timestamp < OSM_STALE_MAX_MS) {
        res.json({
          ...cached.data,
          fromCache: true,
          staleFallback: true,
          warning: `OpenStreetMap is temporarily unavailable (${message}). Showing previously cached features.`,
        });
        return;
      }
      res.status(502).json({
        error: `Live OpenStreetMap data could not be loaded right now (${message}). You can retry or import a GeoJSON/KML file in Data Studio.`,
      });
    } finally {
      osmInFlight.delete(cacheKey);
    }
  });

  // Server-side Gemini profile generator (grounded strictly in supplied context)
  app.post('/api/gemini/profile', geminiLimiter, async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini profile generation is not configured on the server.',
      });
      return;
    }

    const body = req.body ?? {};
    const mode =
      body.mode === 'followup'
        ? 'followup'
        : body.mode === 'hostel_summary'
        ? 'hostel_summary'
        : 'profile';
    const location = body.location;
    const nearby = Array.isArray(body.nearby) ? body.nearby.slice(0, 12) : [];
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';

    if (!location || typeof location !== 'object' || typeof location.name !== 'string' || !location.name.trim()) {
      res.status(400).json({ error: 'Valid location details are required.' });
      return;
    }

    const systemInstruction = `You are a helpful student campus guide writer for the KNUST Obuasi Student Map (Kwame Nkrumah University of Science and Technology, Obuasi Campus, Ashanti Region, Ghana).

General verified institutional context you may reference ONLY when relevant:
- KNUST Obuasi Campus was established in 2019/2020 through a partnership among KNUST, AngloGold Ashanti Ghana, the Obuasi Municipal Assembly, and traditional leaders.
- It occupies repurposed office and residential infrastructure from the former AngloGold Ashanti Northern Mines site ("Old AGC").
- Public programme clusters include Engineering, Environmental/Applied Sciences, Business Administration, and Allied Health Sciences.

STRICT GROUNDING RULES:
1. NEVER fabricate building names, room numbers, opening hours, hostel prices, room availability, phone numbers, ratings, staff names, exact capacities, or geographic coordinates.
2. Distinguish clearly between: (a) facts explicitly supplied in the record, (b) nearby mapped evidence, (c) general verified campus context above, and (d) unverified or missing information.
3. Never claim a hostel or property is verified unless its verification status is explicitly "verified".
4. Whenever a specific detail is unavailable or unverified, state that clearly rather than guessing.
5. Keep prose warm, plain-English, concise, and directly useful for students (especially freshers).`;

    const contextSummary = JSON.stringify(
      {
        record: {
          name: String(location.name).slice(0, 180),
          category: String(location.categoryLabel ?? location.category ?? '').slice(0, 80),
          provenance: String(location.provenanceLabel ?? location.provenance ?? '').slice(0, 80),
          verificationStatus: String(location.verificationStatus ?? '').slice(0, 60),
          description: String(location.description ?? '').slice(0, 800),
          unitOrDepartment: String(location.unitOrDepartment ?? '').slice(0, 200),
          campusZone: String(location.campusZone ?? location.neighbourhood ?? '').slice(0, 120),
          facilities: Array.isArray(location.facilities)
            ? location.facilities.slice(0, 20).map((f: unknown) => String(f).slice(0, 120))
            : [],
          rentAmount: typeof location.rentAmount === 'number' ? location.rentAmount : null,
          rentPeriod: location.rentPeriod ? String(location.rentPeriod).slice(0, 40) : null,
          availability: location.availability ? String(location.availability).slice(0, 40) : null,
          lastVerifiedAt: location.lastVerifiedAt ? String(location.lastVerifiedAt).slice(0, 40) : null,
          accessNotes: String(location.accessNotes ?? '').slice(0, 400),
          hasVerifiedCoordinates: Boolean(location.coordinates),
        },
        nearbyMappedFeatures: nearby.map((n: Record<string, unknown>) => ({
          name: String(n?.name ?? '').slice(0, 120),
          category: String(n?.category ?? '').slice(0, 60),
          distanceMeters:
            typeof n?.distanceMeters === 'number' && Number.isFinite(n.distanceMeters)
              ? Math.round(n.distanceMeters)
              : null,
        })),
      },
      null,
      2
    );

    const callWithSingleRetry = async <T>(fn: () => Promise<T>): Promise<T> => {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE');
        if (!isTransient) throw err;
        await new Promise((r) => setTimeout(r, 600));
        return fn();
      }
    };

    try {
      if (mode === 'followup' || mode === 'hostel_summary') {
        if (mode === 'followup' && !question) {
          res.status(400).json({ error: 'Please enter a question.' });
          return;
        }
        const prompt =
          mode === 'hostel_summary'
            ? `Summarise this student accommodation record concisely for a fresher in 3–4 short plain-English sentences. Mention clearly what IS recorded vs what is still missing or unconfirmed (price, availability, coordinates, facilities, or verification status). Do not invent anything.\n\nRecord:\n${contextSummary}`
            : `Answer the student's question concisely (2–4 sentences or short bullet points) using ONLY the supplied record, nearby mapped features, and general institutional context. Clearly state what is unverified or missing.\n\nRecord:\n${contextSummary}\n\nQuestion: ${question}`;

        const interaction = await callWithSingleRetry(() =>
          ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: systemInstruction,
            input: prompt,
            store: false,
          })
        );

        const answer = interaction.output_text?.trim() ?? '';
        if (!answer) {
          res.status(502).json({ error: 'Empty response received from profile service.' });
          return;
        }
        res.json({ answer });
        return;
      }

      const interaction = await callWithSingleRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: `Generate a structured campus field-guide profile for this location based strictly on the provided record and nearby mapped features.\n\nRecord:\n${contextSummary}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: {
                  type: 'string',
                  description: 'Concise 2-3 sentence overview distinguishing supplied record facts from general context.',
                },
                campusSignificance: {
                  type: 'string',
                  description: 'How this location or unit relates to the wider KNUST Obuasi Campus mission and layout.',
                },
                associatedFacilities: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Only confirmed or explicitly supplied facilities/services, or a single note stating none are recorded.',
                },
                spatialRelationships: {
                  type: 'string',
                  description: 'Brief explanation of spatial proximity to the nearby mapped features supplied in the context.',
                },
                uncertaintyNotes: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Explicit list of details that remain unverified, provisional, or missing in the current dataset.',
                },
              },
              required: [
                'summary',
                'campusSignificance',
                'associatedFacilities',
                'spatialRelationships',
                'uncertaintyNotes',
              ],
            },
          },
        })
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'No profile content returned.' });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Profile service returned malformed structured data.' });
        return;
      }

      if (!isValidGeminiProfile(parsed)) {
        res.status(502).json({ error: 'Profile response was missing required fields.' });
        return;
      }

      res.json({ profile: parsed, generatedAt: new Date().toISOString() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate campus profile.';
      const status =
        msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
          ? 429
          : msg.includes('403') || msg.includes('API_KEY_INVALID')
          ? 502
          : 500;
      res.status(status).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KNUST Obuasi Campus Explorer server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
