import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini client (server-side only)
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
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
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

interface OsmCacheEntry {
  timestamp: number;
  data: {
    fetchedAt: string;
    source: string;
    center: { lat: number; lng: number };
    radiusMeters: number;
    features: GeoJsonFeature[];
  };
}

const osmCache = new Map<string, OsmCacheEntry>();
const OSM_CACHE_TTL_MS = 15 * 60 * 1000;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function classifyOsmElement(tags: Record<string, string>): string {
  if (tags.amenity === 'university' || tags.amenity === 'college') {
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

    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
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
      const coords: Array<[number, number]> = el.geometry.map((pt) => [pt.lon, pt.lat]);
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
    } else if (el.type === 'relation' && el.center) {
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'knust-obuasi-atlas' });
  });

  // Live OpenStreetMap Overpass proxy around resolved campus coordinates
  app.get('/api/osm/campus', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const rawRadius = Number(req.query.radius ?? 750);
    const radiusMeters = Math.min(Math.max(Number.isFinite(rawRadius) ? rawRadius : 750, 200), 1500);
    const forceRefresh = req.query.refresh === '1';

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)},${Math.round(radiusMeters)}`;
    const cached = osmCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < OSM_CACHE_TTL_MS) {
      res.json({ ...cached.data, fromCache: true });
      return;
    }

    // Approximate degree deltas for the bounding box
    const latDelta = radiusMeters / 111320;
    const lngDelta = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
    const south = (lat - latDelta).toFixed(6);
    const west = (lng - lngDelta).toFixed(6);
    const north = (lat + latDelta).toFixed(6);
    const east = (lng + lngDelta).toFixed(6);
    const bbox = `${south},${west},${north},${east}`;

    const query = `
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

    try {
      const osmJson = await fetchOverpass(query);
      const elements = Array.isArray(osmJson.elements) ? osmJson.elements : [];
      const features = osmElementsToGeoJson(elements);
      const payload = {
        fetchedAt: new Date().toISOString(),
        source: 'OpenStreetMap via Overpass API',
        center: { lat, lng },
        radiusMeters,
        features,
      };
      osmCache.set(cacheKey, { timestamp: Date.now(), data: payload });
      res.json({ ...payload, fromCache: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OpenStreetMap query failed.';
      res.status(502).json({
        error: `Live OpenStreetMap data could not be loaded right now (${message}). You can retry or import a GeoJSON/KML file in Data Studio.`,
      });
    }
  });

  // Server-side Gemini profile generator (grounded strictly in supplied context)
  app.post('/api/gemini/profile', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini service is not configured on the server.',
      });
      return;
    }

    const body = req.body ?? {};
    const mode = body.mode === 'followup' ? 'followup' : 'profile';
    const location = body.location ?? {};
    const nearby = Array.isArray(body.nearby) ? body.nearby.slice(0, 12) : [];
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';

    if (!location.name || typeof location.name !== 'string') {
      res.status(400).json({ error: 'Location details are required.' });
      return;
    }

    const systemInstruction = `You are a careful cartographic archivist writing field-guide profiles for the KNUST Obuasi Campus Explorer (Kwame Nkrumah University of Science and Technology, Obuasi Campus, Ashanti Region, Ghana).

Verified institutional baseline you may reference ONLY when relevant:
- KNUST Obuasi Campus was established in 2019/2020 in partnership between KNUST, AngloGold Ashanti Ghana, the Obuasi Municipal Assembly, and traditional leaders.
- It occupies repurposed office and residential infrastructure from the former AngloGold Ashanti Northern Mines site ("Old AGC").
- Core academic programme areas include Engineering (e.g., Geological, Metallurgical, Civil, Electrical/Electronic, Mechanical, Materials, Geomatic), Environmental/Applied Sciences, Business Administration, and Allied Health Sciences (Nursing, Midwifery, Medical Laboratory Science).
- Off-campus student accommodation includes private hostels across Obuasi communities (such as Jabora Hostel and Lemez Hostel referenced in KNUST housing records).

STRICT GROUNDING RULES:
1. NEVER fabricate building names, room numbers, opening hours, street addresses, staff names, exact capacities, or geographic coordinates.
2. Rely strictly on the supplied location record, nearby mapped features, and the verified institutional baseline above.
3. Whenever a specific detail is unavailable or unverified, state that clearly in the "uncertaintyNotes" list rather than guessing.
4. Write in calm, editorial, field-guide prose—concise, accurate, and directly useful for students, staff, and visitors.`;

    const contextSummary = JSON.stringify(
      {
        location: {
          name: String(location.name).slice(0, 180),
          category: String(location.categoryLabel ?? location.category ?? '').slice(0, 80),
          provenance: String(location.provenanceLabel ?? location.provenance ?? '').slice(0, 80),
          description: String(location.description ?? '').slice(0, 800),
          unitOrDepartment: String(location.unitOrDepartment ?? '').slice(0, 200),
          campusZone: String(location.campusZone ?? '').slice(0, 120),
          facilities: Array.isArray(location.facilities) ? location.facilities.slice(0, 20) : [],
          accessNotes: String(location.accessNotes ?? '').slice(0, 400),
          hasVerifiedCoordinates: Boolean(location.coordinates),
        },
        nearbyMappedFeatures: nearby.map((n: Record<string, unknown>) => ({
          name: String(n.name ?? '').slice(0, 120),
          category: String(n.category ?? '').slice(0, 60),
          distanceMeters: typeof n.distanceMeters === 'number' ? Math.round(n.distanceMeters) : null,
        })),
      },
      null,
      2
    );

    try {
      if (mode === 'followup') {
        if (!question) {
          res.status(400).json({ error: 'Please enter a question.' });
          return;
        }
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: `Answer the user's question concisely (2–4 sentences or short bullet points) using ONLY the supplied record and verified institutional context. If the answer requires unverified facts, state clearly what is not yet recorded.\n\nRecord:\n${contextSummary}\n\nQuestion: ${question}`,
          store: false,
        });

        const answer = interaction.output_text?.trim() ?? '';
        if (!answer) {
          res.status(502).json({ error: 'Empty response received from profile service.' });
          return;
        }
        res.json({ answer });
        return;
      }

      const interaction = await ai.interactions.create({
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
                description: 'Concise 2-3 sentence overview of the location and its role on campus.',
              },
              campusSignificance: {
                type: 'string',
                description: 'How this location or unit relates to the wider KNUST Obuasi Campus mission and layout.',
              },
              associatedFacilities: {
                type: 'array',
                items: { type: 'string' },
                description: 'Only confirmed or explicitly supplied facilities/services, or a note that none are verified yet.',
              },
              spatialRelationships: {
                type: 'string',
                description: 'Brief explanation of how it relates spatially to nearby mapped features supplied in the context.',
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
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'No profile content returned.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ profile: parsed, generatedAt: new Date().toISOString() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate campus profile.';
      const status = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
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
