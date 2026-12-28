import { CampusLocation, GeoJsonFeature, SpatialLayer } from '../types/atlas';
import { centroidOfGeometry, normalizeCategoryString } from './geo';

export interface ImportResult {
  layer: SpatialLayer;
  locations: CampusLocation[];
  warnings: string[];
  summary: string;
}

const DEFAULT_LAYER_COLOR = '#0F766E';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function splitFacilities(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/[;|,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function parseGeoJsonUpload(
  text: string,
  fileName: string,
  color = DEFAULT_LAYER_COLOR
): ImportResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON syntax. Please check the GeoJSON file format.');
  }

  const obj = parsed as Record<string, unknown>;
  let rawFeatures: Array<Record<string, unknown>> = [];

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    rawFeatures = obj.features as Array<Record<string, unknown>>;
  } else if (obj.type === 'Feature' && obj.geometry) {
    rawFeatures = [obj];
  } else if (obj.type === 'Point' || obj.type === 'LineString' || obj.type === 'Polygon') {
    rawFeatures = [{ type: 'Feature', geometry: obj, properties: { name: fileName } }];
  } else {
    throw new Error('Expected a GeoJSON FeatureCollection, Feature, or supported Geometry.');
  }

  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const now = new Date().toISOString();

  rawFeatures.forEach((raw, idx) => {
    const geom = raw.geometry as { type?: string; coordinates?: unknown } | null;
    const props = (raw.properties ?? {}) as Record<string, unknown>;
    if (!geom || !geom.type || !geom.coordinates) {
      warnings.push(`Feature ${idx + 1} skipped: missing geometry.`);
      return;
    }

    if (geom.type !== 'Point' && geom.type !== 'LineString' && geom.type !== 'Polygon') {
      if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates) && geom.coordinates[0]) {
        // Normalize first polygon ring cleanly for vector rendering
        features.push({
          type: 'Feature',
          id: makeId('gj'),
          geometry: { type: 'Polygon', coordinates: geom.coordinates[0] },
          properties: props,
        });
      } else {
        warnings.push(`Feature ${idx + 1} skipped: unsupported geometry type "${geom.type}".`);
        return;
      }
    } else {
      features.push({
        type: 'Feature',
        id: makeId('gj'),
        geometry: {
          type: geom.type,
          coordinates: geom.coordinates,
        },
        properties: props,
      });
    }

    const name = String(props.name ?? props.title ?? props.label ?? '').trim();
    const center = centroidOfGeometry(
      geom.type === 'MultiPolygon'
        ? { type: 'Polygon', coordinates: (geom.coordinates as unknown[])[0] }
        : { type: geom.type as 'Point' | 'LineString' | 'Polygon', coordinates: geom.coordinates }
    );

    if (center && isValidLatLng(center.lat, center.lng) && (name || geom.type === 'Point')) {
      locations.push({
        id: makeId('imp-gj'),
        name: name || `Imported Feature ${idx + 1}`,
        category: normalizeCategoryString(String(props.category ?? props.type ?? props.amenity ?? '')),
        coordinates: center,
        geometry:
          geom.type === 'MultiPolygon'
            ? { type: 'Polygon', coordinates: (geom.coordinates as unknown[])[0] }
            : { type: geom.type as 'Point' | 'LineString' | 'Polygon', coordinates: geom.coordinates },
        provenance: 'user_added',
        description: String(props.description ?? props.notes ?? '').trim() || `Imported from ${fileName}.`,
        unitOrDepartment: props.department ? String(props.department) : props.unit ? String(props.unit) : undefined,
        campusZone: props.zone ? String(props.zone) : undefined,
        facilities: splitFacilities(props.facilities),
        accessNotes: props.access ? String(props.access) : undefined,
        sourceRef: `GeoJSON import: ${fileName}`,
        updatedAt: now,
      });
    }
  });

  if (features.length === 0) {
    throw new Error('No valid Point, LineString, or Polygon features were found in this GeoJSON file.');
  }

  return {
    layer: {
      id: makeId('layer-gj'),
      name: fileName.replace(/\.(geo)?json$/i, ''),
      kind: 'imported_geojson',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      updatedAt: now,
    },
    locations,
    warnings,
    summary: `Imported ${features.length} spatial feature${features.length === 1 ? '' : 's'} and ${locations.length} directory marker${locations.length === 1 ? '' : 's'}.`,
  };
}

function parseCoordString(coordText: string): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const tokens = coordText.trim().split(/\s+/);
  for (const token of tokens) {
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

export function parseKmlUpload(
  text: string,
  fileName: string,
  color = '#14532D'
): ImportResult {
  const warnings: string[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, 'application/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('Invalid KML XML file. Please verify the file contents.');
  }

  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
  if (placemarks.length === 0) {
    throw new Error('No KML <Placemark> elements found in this file.');
  }

  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const now = new Date().toISOString();

  placemarks.forEach((pm, idx) => {
    const name = pm.getElementsByTagName('name')[0]?.textContent?.trim() || `KML Feature ${idx + 1}`;
    const desc = pm.getElementsByTagName('description')[0]?.textContent?.trim() || `Imported from ${fileName}.`;

    const extData: Record<string, string> = {};
    const dataNodes = Array.from(pm.getElementsByTagName('Data'));
    dataNodes.forEach((dn) => {
      const key = dn.getAttribute('name');
      const val = dn.getElementsByTagName('value')[0]?.textContent?.trim();
      if (key && val) extData[key.toLowerCase()] = val;
    });

    const pointNode = pm.getElementsByTagName('Point')[0];
    const lineNode = pm.getElementsByTagName('LineString')[0];
    const polyNode = pm.getElementsByTagName('Polygon')[0];

    let geom: GeoJsonFeature['geometry'] | null = null;
    if (pointNode) {
      const coords = parseCoordString(pointNode.getElementsByTagName('coordinates')[0]?.textContent ?? '');
      if (coords.length > 0) {
        geom = { type: 'Point', coordinates: coords[0] };
      }
    } else if (lineNode) {
      const coords = parseCoordString(lineNode.getElementsByTagName('coordinates')[0]?.textContent ?? '');
      if (coords.length >= 2) {
        geom = { type: 'LineString', coordinates: coords };
      }
    } else if (polyNode) {
      const ringNode = polyNode.getElementsByTagName('outerBoundaryIs')[0] ?? polyNode;
      const coords = parseCoordString(ringNode.getElementsByTagName('coordinates')[0]?.textContent ?? '');
      if (coords.length >= 3) {
        geom = { type: 'Polygon', coordinates: [coords] };
      }
    }

    if (!geom) {
      warnings.push(`Placemark "${name}" skipped: no valid Point, LineString, or Polygon coordinates.`);
      return;
    }

    features.push({
      type: 'Feature',
      id: makeId('kml'),
      geometry: geom,
      properties: { name, description: desc, ...extData },
    });

    const center = centroidOfGeometry(geom);
    if (center) {
      locations.push({
        id: makeId('imp-kml'),
        name,
        category: normalizeCategoryString(extData.category ?? extData.type ?? name),
        coordinates: center,
        geometry: geom,
        provenance: 'user_added',
        description: desc,
        unitOrDepartment: extData.department ?? extData.unit,
        campusZone: extData.zone,
        facilities: splitFacilities(extData.facilities),
        sourceRef: `KML import: ${fileName}`,
        updatedAt: now,
      });
    }
  });

  if (features.length === 0) {
    throw new Error('Could not extract any valid geometries from this KML file.');
  }

  return {
    layer: {
      id: makeId('layer-kml'),
      name: fileName.replace(/\.kml$/i, ''),
      kind: 'imported_kml',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      updatedAt: now,
    },
    locations,
    warnings,
    summary: `Imported ${features.length} KML placemark${features.length === 1 ? '' : 's'} into the atlas.`,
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
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const nameIdx = findCol(['name', 'title', 'label', 'building', 'location']);
  const latIdx = findCol(['lat', 'latitude', 'y']);
  const lngIdx = findCol(['lng', 'lon', 'longitude', 'x']);
  const catIdx = findCol(['category', 'type', 'group']);
  const descIdx = findCol(['description', 'desc', 'notes', 'summary']);
  const deptIdx = findCol(['department', 'unit', 'faculty']);
  const zoneIdx = findCol(['zone', 'area', 'sector']);
  const facIdx = findCol(['facilities', 'amenities', 'services', 'rooms']);
  const accIdx = findCol(['access', 'entrance', 'accessibility']);

  if (latIdx === -1 || lngIdx === -1) {
    throw new Error('CSV needs latitude ("lat"/"latitude") and longitude ("lng"/"lon"/"longitude") columns.');
  }

  const features: GeoJsonFeature[] = [];
  const locations: CampusLocation[] = [];
  const warnings: string[] = [];
  const now = new Date().toISOString();

  rows.slice(1).forEach((row, rIdx) => {
    const lat = Number(row[latIdx]);
    const lng = Number(row[lngIdx]);
    if (!isValidLatLng(lat, lng)) {
      warnings.push(`Row ${rIdx + 2} skipped: invalid coordinates (${row[latIdx]}, ${row[lngIdx]}).`);
      return;
    }

    const name = (nameIdx >= 0 ? row[nameIdx] : '') || `Location ${rIdx + 1}`;
    const category = normalizeCategoryString(catIdx >= 0 ? row[catIdx] : '');
    const description = (descIdx >= 0 ? row[descIdx] : '') || `Imported from ${fileName}.`;

    features.push({
      type: 'Feature',
      id: makeId('csv'),
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: { name, category, description },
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
      updatedAt: now,
    });
  });

  if (locations.length === 0) {
    throw new Error('No rows contained valid latitude and longitude values.');
  }

  return {
    layer: {
      id: makeId('layer-csv'),
      name: fileName.replace(/\.csv$/i, ''),
      kind: 'imported_csv',
      visible: true,
      color,
      features,
      provenance: 'user_added',
      sourceLabel: fileName,
      updatedAt: now,
    },
    locations,
    warnings,
    summary: `Imported ${locations.length} location${locations.length === 1 ? '' : 's'} from CSV.`,
  };
}
