import {
  CampusLocation,
  GeoJsonFeature,
  GeoJsonGeometryType,
  SimpleGeometry,
  SpatialLayer,
} from '../types/atlas';
import { centroidOfGeometry, normalizeCategoryString } from './geo';

export interface ImportPreview {
  fileName: string;
  format: 'GeoJSON' | 'KML' | 'CSV';
  featureCount: number;
  locationCount: number;
  geometryTypes: string[];
  detectedAttributes: string[];
  warnings: string[];
  skippedCount: number;
  duplicateCount: number;
  contentHash: string;
}

export interface ImportResult {
  layer: SpatialLayer;
  locations: CampusLocation[];
  warnings: string[];
  summary: string;
  preview: ImportPreview;
}

const DEFAULT_LAYER_COLOR = '#0F766E';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function hashText(input: string): string {
  // Fast deterministic FNV-1a 32-bit hex digest for duplicate dataset detection
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${(hash >>> 0).toString(16)}-${input.length}`;
}

function splitFacilities(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const delimiter = raw.includes(';') ? ';' : raw.includes('|') ? '|' : null;
    if (delimiter) {
      return raw
        .split(delimiter)
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [raw.trim()];
  }
  return [];
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function inspectGeoJsonCoordPair(pair: unknown, warnings: string[], label: string): 'ok' | 'projected' | 'invalid' {
  if (!Array.isArray(pair) || pair.length < 2) return 'invalid';
  const lng = Number(pair[0]);
  const lat = Number(pair[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return 'invalid';
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) {
    warnings.push(
      `${label}: coordinate [${lng}, ${lat}] is outside WGS84 degree ranges (looks like a projected CRS such as UTM). Reproject to EPSG:4326 (WGS84) before importing.`
    );
    return 'projected';
  }
  return 'ok';
}

function validateGeometryCoords(
  geom: SimpleGeometry,
  warnings: string[],
  label: string
): boolean {
  if (geom.type === 'Point') {
    return inspectGeoJsonCoordPair(geom.coordinates, warnings, label) === 'ok';
  }
  if (geom.type === 'MultiPoint' || geom.type === 'LineString') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return false;
    const minPts = geom.type === 'LineString' ? 2 : 1;
    const valid = geom.coordinates.filter((pt) => inspectGeoJsonCoordPair(pt, warnings, label) === 'ok');
    return valid.length >= minPts;
  }
  if (geom.type === 'MultiLineString') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return false;
    return (geom.coordinates as unknown[]).every(
      (line) =>
        Array.isArray(line) &&
        line.length >= 2 &&
        line.every((pt) => inspectGeoJsonCoordPair(pt, warnings, label) === 'ok')
    );
  }
  if (geom.type === 'Polygon') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return false;
    const outer = (geom.coordinates as unknown[])[0];
    return (
      Array.isArray(outer) &&
      outer.length >= 3 &&
      outer.every((pt) => inspectGeoJsonCoordPair(pt, warnings, label) === 'ok')
    );
  }
  if (geom.type === 'MultiPolygon') {
    if (!Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return false;
    return (geom.coordinates as unknown[]).every(
      (poly) =>
        Array.isArray(poly) &&
        poly.length > 0 &&
        Array.isArray(poly[0]) &&
        poly[0].length >= 3 &&
        poly[0].every((pt) => inspectGeoJsonCoordPair(pt, warnings, label) === 'ok')
    );
  }
  if (geom.type === 'GeometryCollection') {
    return (
      Array.isArray(geom.geometries) &&
      geom.geometries.length > 0 &&
      geom.geometries.every((sub) => validateGeometryCoords(sub, warnings, label))
    );
  }
  return false;
}

const SUPPORTED_GEOJSON_TYPES = new Set<GeoJsonGeometryType>([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
]);

function checkGeoJsonCrs(obj: Record<string, unknown>, warnings: string[]): void {
  const crs = obj.crs as { properties?: { name?: string } } | undefined;
  const crsName = crs?.properties?.name;
  if (typeof crsName === 'string' && crsName.trim()) {
    const upper = crsName.toUpperCase();
    const isWgs84 =
      upper.includes('4326') ||
      upper.includes('CRS84') ||
      upper.includes('WGS84') ||
      upper.includes('WGS 84');
    if (!isWgs84) {
      throw new Error(
        `Unsupported coordinate reference system "${crsName}". Please reproject this dataset to EPSG:4326 (WGS84 longitude, latitude) in QGIS before importing.`
      );
    }
    warnings.push(`Declared CRS "${crsName}" verified as WGS84.`);
  }
}

export function parseGeoJsonUpload(
  text: string,
  fileName: string,
  color = DEFAULT_LAYER_COLOR
): ImportResult {
  const warnings: string[] = [];
  const cleaned = text.replace(/^\uFEFF/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Invalid JSON syntax. Please check the GeoJSON file format.');
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj || typeof obj !== 'object') {
    throw new Error('Expected a GeoJSON object.');
  }

  checkGeoJsonCrs(obj, warnings);

  let rawFeatures: Array<Record<string, unknown>> = [];
  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    rawFeatures = obj.features as Array<Record<string, unknown>>;
  } else if (obj.type === 'Feature' && obj.geometry) {
    rawFeatures = [obj];
  } else if (typeof obj.type === 'string' && SUPPORTED_GEOJSON_TYPES.has(obj.type as GeoJsonGeometryType)) {
    rawFeatures = [{ type: 'Feature', geometry: obj, properties: { name: fileName } }];
  } else {
    throw new Error('Expected a GeoJSON FeatureCollection, Feature, or supported Geometry.');
  }

  const layerId = makeId('layer-gj');
  const contentHash = hashText(cleaned);
  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const geomTypeSet = new Set<string>();
  const attrSet = new Set<string>();
  const seenLocKeys = new Set<string>();
  let skippedCount = 0;
  let duplicateCount = 0;
  let hasGhanaSwapHint = false;
  const now = new Date().toISOString();

  rawFeatures.forEach((raw, idx) => {
    const geom = raw.geometry as SimpleGeometry | null;
    const props =
      raw.properties && typeof raw.properties === 'object'
        ? (raw.properties as Record<string, unknown>)
        : {};
    Object.keys(props).forEach((k) => attrSet.add(k));

    if (!geom || typeof geom.type !== 'string' || !SUPPORTED_GEOJSON_TYPES.has(geom.type)) {
      skippedCount++;
      warnings.push(`Feature ${idx + 1} skipped: missing or unsupported geometry type.`);
      return;
    }

    const label = String(props.name ?? props.title ?? `Feature ${idx + 1}`);
    const coordWarnings: string[] = [];
    const valid = validateGeometryCoords(geom, coordWarnings, label);
    if (!valid) {
      skippedCount++;
      if (coordWarnings.length > 0) {
        warnings.push(...coordWarnings.slice(0, 2));
      } else {
        warnings.push(`Feature ${idx + 1} ("${label}") skipped: invalid coordinates.`);
      }
      return;
    }

    geomTypeSet.add(geom.type);
    const featureId = raw.id !== undefined ? String(raw.id) : makeId('gj');
    features.push({
      type: 'Feature',
      id: featureId,
      geometry: geom,
      properties: { ...props, _sourceLayerId: layerId },
    });

    const center = centroidOfGeometry(geom);
    if (center && isValidLatLng(center.lat, center.lng)) {
      if (!hasGhanaSwapHint && center.lng > 4 && center.lng < 12 && center.lat < 1 && center.lat > -4) {
        hasGhanaSwapHint = true;
        warnings.push(
          'Possible swapped coordinates detected: GeoJSON requires [longitude, latitude] order (around [-1.67, 6.20] for Obuasi).'
        );
      }

      const name = String(props.name ?? props.title ?? props.label ?? '').trim();
      const createDirEntry = name || geom.type === 'Point' || geom.type === 'MultiPoint';
      if (createDirEntry) {
        const displayName = name || `Imported Feature ${idx + 1}`;
        const dupKey = `${displayName.toLowerCase()}|${center.lat.toFixed(5)}|${center.lng.toFixed(5)}`;
        if (seenLocKeys.has(dupKey)) {
          duplicateCount++;
          warnings.push(`Duplicate entry skipped in directory preview: "${displayName}".`);
          return;
        }
        seenLocKeys.add(dupKey);

        locations.push({
          id: makeId('imp-gj'),
          name: displayName,
          category: normalizeCategoryString(
            String(props.category ?? props.type ?? props.amenity ?? '')
          ),
          coordinates: center,
          geometry: geom,
          provenance: 'user_added',
          description:
            String(props.description ?? props.notes ?? '').trim() ||
            `Imported from ${fileName} (${geom.type}).`,
          unitOrDepartment: props.department
            ? String(props.department)
            : props.unit
            ? String(props.unit)
            : undefined,
          campusZone: props.zone ? String(props.zone) : undefined,
          facilities: splitFacilities(props.facilities),
          accessNotes: props.access ? String(props.access) : undefined,
          sourceRef: `GeoJSON import: ${fileName}`,
          sourceLayerId: layerId,
          rawProperties: { ...props },
          updatedAt: now,
        });
      }
    }
  });

  if (features.length === 0) {
    const firstWarn = warnings[0] ?? 'No valid WGS84 features were found in this GeoJSON file.';
    throw new Error(firstWarn);
  }

  const summary = `Parsed ${features.length} feature${features.length === 1 ? '' : 's'} (${Array.from(geomTypeSet).join(', ')}) and ${locations.length} directory marker${locations.length === 1 ? '' : 's'}.`;

  return {
    layer: {
      id: layerId,
      name: fileName.replace(/\.(geo)?json$/i, ''),
      kind: 'imported_geojson',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      contentHash,
      updatedAt: now,
    },
    locations,
    warnings,
    summary,
    preview: {
      fileName,
      format: 'GeoJSON',
      featureCount: features.length,
      locationCount: locations.length,
      geometryTypes: Array.from(geomTypeSet),
      detectedAttributes: Array.from(attrSet).slice(0, 16),
      warnings,
      skippedCount,
      duplicateCount,
      contentHash,
    },
  };
}

function parseCoordString(coordText: string): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const tokens = coordText.trim().split(/\s+/);
  for (const token of tokens) {
    if (!token) continue;
    const parts = token.split(',');
    if (parts.length >= 2) {
      const lng = Number(parts[0]);
      const lat = Number(parts[1]);
      if (isValidLatLng(lat, lng)) {
        pts.push([lng, lat]);
      }
    }
  }
  return pts;
}

function extractKmlGeometryFromElement(el: Element): SimpleGeometry | null {
  const tag = el.localName || el.tagName;
  if (tag === 'Point') {
    const coords = parseCoordString(
      el.getElementsByTagName('coordinates')[0]?.textContent ?? ''
    );
    return coords.length > 0 ? { type: 'Point', coordinates: coords[0] } : null;
  }
  if (tag === 'LineString') {
    const coords = parseCoordString(
      el.getElementsByTagName('coordinates')[0]?.textContent ?? ''
    );
    return coords.length >= 2 ? { type: 'LineString', coordinates: coords } : null;
  }
  if (tag === 'Polygon') {
    const outerNode = el.getElementsByTagName('outerBoundaryIs')[0];
    const outerCoords = outerNode
      ? parseCoordString(outerNode.getElementsByTagName('coordinates')[0]?.textContent ?? '')
      : parseCoordString(el.getElementsByTagName('coordinates')[0]?.textContent ?? '');
    if (outerCoords.length < 3) return null;

    const rings: Array<Array<[number, number]>> = [outerCoords];
    const innerNodes = Array.from(el.getElementsByTagName('innerBoundaryIs'));
    for (const inner of innerNodes) {
      const holeCoords = parseCoordString(
        inner.getElementsByTagName('coordinates')[0]?.textContent ?? ''
      );
      if (holeCoords.length >= 3) {
        rings.push(holeCoords);
      }
    }
    return { type: 'Polygon', coordinates: rings };
  }
  if (tag === 'MultiGeometry') {
    const subs: SimpleGeometry[] = [];
    for (const child of Array.from(el.children)) {
      const sub = extractKmlGeometryFromElement(child);
      if (sub) subs.push(sub);
    }
    if (subs.length === 0) return null;
    if (subs.length === 1) return subs[0];
    if (subs.every((s) => s.type === 'Polygon')) {
      return {
        type: 'MultiPolygon',
        coordinates: subs.map((s) => s.coordinates),
      };
    }
    if (subs.every((s) => s.type === 'LineString')) {
      return {
        type: 'MultiLineString',
        coordinates: subs.map((s) => s.coordinates),
      };
    }
    if (subs.every((s) => s.type === 'Point')) {
      return {
        type: 'MultiPoint',
        coordinates: subs.map((s) => s.coordinates),
      };
    }
    return { type: 'GeometryCollection', geometries: subs };
  }
  return null;
}

export function parseKmlUpload(
  text: string,
  fileName: string,
  color = '#14532D'
): ImportResult {
  const warnings: string[] = [];
  const cleaned = text.replace(/^\uFEFF/, '');
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleaned, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('Invalid KML XML file. Please verify the file contents.');
  }

  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
  if (placemarks.length === 0) {
    throw new Error('No KML <Placemark> elements found in this file.');
  }

  const layerId = makeId('layer-kml');
  const contentHash = hashText(cleaned);
  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const geomTypeSet = new Set<string>();
  const attrSet = new Set<string>();
  const seenKeys = new Set<string>();
  let skippedCount = 0;
  let duplicateCount = 0;
  const now = new Date().toISOString();

  placemarks.forEach((pm, idx) => {
    const name =
      pm.getElementsByTagName('name')[0]?.textContent?.trim() || `KML Feature ${idx + 1}`;
    const desc =
      pm.getElementsByTagName('description')[0]?.textContent?.trim() ||
      `Imported from ${fileName}.`;

    const extData: Record<string, string> = {};
    // Standard ExtendedData / Data elements
    Array.from(pm.getElementsByTagName('Data')).forEach((dn) => {
      const key = dn.getAttribute('name')?.trim();
      const val = dn.getElementsByTagName('value')[0]?.textContent?.trim();
      if (key && val !== undefined) {
        extData[key] = val;
        attrSet.add(key);
      }
    });
    // QGIS ExtendedData / SchemaData / SimpleData elements
    Array.from(pm.getElementsByTagName('SimpleData')).forEach((sd) => {
      const key = sd.getAttribute('name')?.trim();
      const val = sd.textContent?.trim();
      if (key && val !== undefined) {
        extData[key] = val;
        attrSet.add(key);
      }
    });

    const lowerExt: Record<string, string> = {};
    for (const [k, v] of Object.entries(extData)) {
      lowerExt[k.toLowerCase()] = v;
    }

    // Prefer top-level MultiGeometry if present directly under Placemark
    let geom: SimpleGeometry | null = null;
    for (const child of Array.from(pm.children)) {
      const extracted = extractKmlGeometryFromElement(child);
      if (extracted) {
        geom = extracted;
        break;
      }
    }

    if (!geom) {
      skippedCount++;
      warnings.push(`Placemark "${name}" skipped: no valid Point, LineString, Polygon, or MultiGeometry found.`);
      return;
    }

    geomTypeSet.add(geom.type);
    features.push({
      type: 'Feature',
      id: makeId('kml'),
      geometry: geom,
      properties: { name, description: desc, ...extData, _sourceLayerId: layerId },
    });

    const center = centroidOfGeometry(geom);
    if (center) {
      const dupKey = `${name.toLowerCase()}|${center.lat.toFixed(5)}|${center.lng.toFixed(5)}`;
      if (seenKeys.has(dupKey)) {
        duplicateCount++;
        warnings.push(`Duplicate KML placemark skipped in directory: "${name}".`);
        return;
      }
      seenKeys.add(dupKey);

      locations.push({
        id: makeId('imp-kml'),
        name,
        category: normalizeCategoryString(lowerExt.category ?? lowerExt.type ?? name),
        coordinates: center,
        geometry: geom,
        provenance: 'user_added',
        description: desc,
        unitOrDepartment: lowerExt.department ?? lowerExt.unit,
        campusZone: lowerExt.zone,
        facilities: splitFacilities(lowerExt.facilities),
        sourceRef: `KML import: ${fileName}`,
        sourceLayerId: layerId,
        rawProperties: { name, description: desc, ...extData },
        updatedAt: now,
      });
    }
  });

  if (features.length === 0) {
    throw new Error('Could not extract any valid geometries from this KML file.');
  }

  const summary = `Parsed ${features.length} KML placemark${features.length === 1 ? '' : 's'} (${Array.from(geomTypeSet).join(', ')}).`;

  return {
    layer: {
      id: layerId,
      name: fileName.replace(/\.kml$/i, ''),
      kind: 'imported_kml',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      contentHash,
      updatedAt: now,
    },
    locations,
    warnings,
    summary,
    preview: {
      fileName,
      format: 'KML',
      featureCount: features.length,
      locationCount: locations.length,
      geometryTypes: Array.from(geomTypeSet),
      detectedAttributes: Array.from(attrSet).slice(0, 16),
      warnings,
      skippedCount,
      duplicateCount,
      contentHash,
    },
  };
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"' && inQuotes && next === '"') {
      field += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      current.push(field.trim());
      field = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      current.push(field.trim());
      field = '';
      if (current.some((cell) => cell.length > 0)) {
        rows.push(current);
      }
      current = [];
    } else {
      field += ch;
    }
  }
  current.push(field.trim());
  if (current.some((cell) => cell.length > 0)) {
    rows.push(current);
  }
  return rows;
}

export function parseCsvUpload(
  text: string,
  fileName: string,
  color = '#B48A3E'
): ImportResult {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows = parseCsvRows(cleaned);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const originalHeaders = rows[0].map((h) => h.trim());
  const headers = originalHeaders.map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const nameIdx = findCol(['name', 'title', 'label', 'building', 'location']);
  const latIdx = findCol(['lat', 'latitude', 'northing', 'y']);
  const lngIdx = findCol(['lng', 'lon', 'longitude', 'easting', 'x']);
  const catIdx = findCol(['category', 'type', 'group']);
  const descIdx = findCol(['description', 'desc', 'notes', 'summary']);
  const deptIdx = findCol(['department', 'unit', 'faculty']);
  const zoneIdx = findCol(['zone', 'area', 'sector']);
  const facIdx = findCol(['facilities', 'amenities', 'services', 'rooms']);
  const accIdx = findCol(['access', 'entrance', 'accessibility']);

  if (latIdx === -1 || lngIdx === -1) {
    throw new Error(
      'CSV needs latitude ("lat"/"latitude") and longitude ("lng"/"lon"/"longitude") columns.'
    );
  }

  const layerId = makeId('layer-csv');
  const contentHash = hashText(cleaned);
  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const warnings: string[] = [];
  const seenKeys = new Set<string>();
  let skippedCount = 0;
  let duplicateCount = 0;
  const now = new Date().toISOString();

  rows.slice(1).forEach((row, rIdx) => {
    const rawLat = row[latIdx] ?? '';
    const rawLng = row[lngIdx] ?? '';
    const lat = Number(rawLat);
    const lng = Number(rawLng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || rawLat === '' || rawLng === '') {
      skippedCount++;
      warnings.push(`Row ${rIdx + 2} skipped: missing or non-numeric coordinates (${rawLat}, ${rawLng}).`);
      return;
    }
    if (!isValidLatLng(lat, lng)) {
      skippedCount++;
      warnings.push(
        `Row ${rIdx + 2} skipped: coordinates (${lat}, ${lng}) are outside WGS84 bounds (-90..90, -180..180).`
      );
      return;
    }

    const name = (nameIdx >= 0 ? row[nameIdx] : '') || `Location ${rIdx + 1}`;
    const dupKey = `${name.toLowerCase()}|${lat.toFixed(5)}|${lng.toFixed(5)}`;
    if (seenKeys.has(dupKey)) {
      duplicateCount++;
      warnings.push(`Row ${rIdx + 2} skipped: duplicate entry "${name}" at same coordinates.`);
      return;
    }
    seenKeys.add(dupKey);

    const rawProps: Record<string, unknown> = {};
    originalHeaders.forEach((h, cIdx) => {
      if (h && row[cIdx] !== undefined && row[cIdx] !== '') {
        rawProps[h] = row[cIdx];
      }
    });

    const category = normalizeCategoryString(catIdx >= 0 ? row[catIdx] : '');
    const description = (descIdx >= 0 ? row[descIdx] : '') || `Imported from ${fileName}.`;

    features.push({
      type: 'Feature',
      id: makeId('csv'),
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: { ...rawProps, name, category, description, _sourceLayerId: layerId },
    });

    locations.push({
      id: makeId('imp-csv'),
      name,
      category,
      coordinates: { lat, lng },
      provenance: 'user_added',
      description,
      unitOrDepartment: deptIdx >= 0 && row[deptIdx] ? row[deptIdx] : undefined,
      campusZone: zoneIdx >= 0 && row[zoneIdx] ? row[zoneIdx] : undefined,
      facilities: facIdx >= 0 ? splitFacilities(row[facIdx]) : [],
      accessNotes: accIdx >= 0 && row[accIdx] ? row[accIdx] : undefined,
      sourceRef: `CSV import: ${fileName}`,
      sourceLayerId: layerId,
      rawProperties: rawProps,
      updatedAt: now,
    });
  });

  if (locations.length === 0) {
    throw new Error('No rows contained valid WGS84 latitude and longitude values.');
  }

  const summary = `Parsed ${locations.length} location${locations.length === 1 ? '' : 's'} from CSV.`;

  return {
    layer: {
      id: layerId,
      name: fileName.replace(/\.csv$/i, ''),
      kind: 'imported_csv',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      contentHash,
      updatedAt: now,
    },
    locations,
    warnings,
    summary,
    preview: {
      fileName,
      format: 'CSV',
      featureCount: features.length,
      locationCount: locations.length,
      geometryTypes: ['Point'],
      detectedAttributes: originalHeaders.filter(Boolean).slice(0, 16),
      warnings,
      skippedCount,
      duplicateCount,
      contentHash,
    },
  };
}
