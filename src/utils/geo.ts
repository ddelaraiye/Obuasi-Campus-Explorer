import { CampusCategory, LatLng, SimpleGeometry } from '../types/atlas';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearingDegrees(from: LatLng, to: LatLng): number {
  const y = Math.sin(toRad(to.lng - from.lng)) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.cos(toRad(to.lng - from.lng));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function bearingToCardinal(deg: number): string {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return directions[Math.round(deg / 22.5) % 16];
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const totalMin = Math.max(1, Math.round(ms / 60000));
  if (totalMin < 60) return `${totalMin} min`;
  const hrs = Math.floor(totalMin / 60);
  const rem = totalMin % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatArea(sqMeters: number): string {
  if (!Number.isFinite(sqMeters) || sqMeters <= 0) return '—';
  if (sqMeters < 10000) return `${Math.round(sqMeters).toLocaleString()} m²`;
  return `${(sqMeters / 10000).toFixed(2)} ha`;
}

export function formatCoordinatesDD(coord: LatLng): string {
  return `${coord.lat.toFixed(6)}, ${coord.lng.toFixed(6)}`;
}

function toDmsPart(value: number, positive: string, negative: string): string {
  const hemi = value >= 0 ? positive : negative;
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}°${String(min).padStart(2, '0')}'${sec.toFixed(1).padStart(4, '0')}"${hemi}`;
}

export function formatCoordinatesDMS(coord: LatLng): string {
  return `${toDmsPart(coord.lat, 'N', 'S')} ${toDmsPart(coord.lng, 'E', 'W')}`;
}

export function computePolygonAreaSqMeters(ring: Array<[number, number]>): number {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[(i + 1) % ring.length];
    total += toRad(lon2 - lon1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * Computes area in square meters for Polygon (outer minus holes) or MultiPolygon.
 */
export function computeGeometryAreaSqMeters(geometry?: SimpleGeometry): number {
  if (!geometry) return 0;
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const rings = geometry.coordinates as Array<Array<[number, number]>>;
    if (rings.length === 0) return 0;
    const outer = computePolygonAreaSqMeters(rings[0]);
    const holes = rings.slice(1).reduce((sum, r) => sum + computePolygonAreaSqMeters(r), 0);
    return Math.max(0, outer - holes);
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    const polys = geometry.coordinates as Array<Array<Array<[number, number]>>>;
    return polys.reduce(
      (sum, rings) =>
        sum + computeGeometryAreaSqMeters({ type: 'Polygon', coordinates: rings }),
      0
    );
  }
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    return geometry.geometries.reduce((sum, g) => sum + computeGeometryAreaSqMeters(g), 0);
  }
  return 0;
}

function collectLonLatPoints(geometry?: SimpleGeometry, out: Array<[number, number]> = []): Array<[number, number]> {
  if (!geometry) return out;
  if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
    const pt = geometry.coordinates as [number, number];
    if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) out.push([pt[0], pt[1]]);
    return out;
  }
  if (
    (geometry.type === 'MultiPoint' || geometry.type === 'LineString') &&
    Array.isArray(geometry.coordinates)
  ) {
    (geometry.coordinates as Array<[number, number]>).forEach((pt) => {
      if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) out.push([pt[0], pt[1]]);
    });
    return out;
  }
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    (geometry.coordinates as Array<Array<[number, number]>>).forEach((line) => {
      line.forEach((pt) => {
        if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) out.push([pt[0], pt[1]]);
      });
    });
    return out;
  }
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    const outer = (geometry.coordinates as Array<Array<[number, number]>>)[0];
    if (Array.isArray(outer)) {
      outer.forEach((pt) => {
        if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) out.push([pt[0], pt[1]]);
      });
    }
    return out;
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    (geometry.coordinates as Array<Array<Array<[number, number]>>>).forEach((rings) => {
      const outer = rings[0];
      if (Array.isArray(outer)) {
        outer.forEach((pt) => {
          if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) out.push([pt[0], pt[1]]);
        });
      }
    });
    return out;
  }
  if (geometry.type === 'GeometryCollection' && Array.isArray(geometry.geometries)) {
    geometry.geometries.forEach((g) => collectLonLatPoints(g, out));
  }
  return out;
}

export function centroidOfGeometry(geometry?: SimpleGeometry): LatLng | null {
  if (!geometry) return null;
  if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
    const [lng, lat] = geometry.coordinates as [number, number];
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    return null;
  }
  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    const pts = geometry.coordinates as Array<[number, number]>;
    if (pts.length === 0) return null;
    const mid = pts[Math.floor(pts.length / 2)];
    if (Array.isArray(mid) && Number.isFinite(mid[1]) && Number.isFinite(mid[0])) {
      return { lat: mid[1], lng: mid[0] };
    }
    return null;
  }
  const allPts = collectLonLatPoints(geometry);
  if (allPts.length === 0) return null;
  let sumLat = 0;
  let sumLng = 0;
  for (const [lng, lat] of allPts) {
    sumLng += lng;
    sumLat += lat;
  }
  return { lat: sumLat / allPts.length, lng: sumLng / allPts.length };
}

export function mapOsmTagsToCategory(tags: Record<string, string>): CampusCategory {
  const amenity = (tags.amenity || '').toLowerCase();
  const building = (tags.building || '').toLowerCase();
  const leisure = (tags.leisure || '').toLowerCase();
  const tourism = (tags.tourism || '').toLowerCase();
  const shop = (tags.shop || '').toLowerCase();
  const name = (tags.name || '').toLowerCase();

  if (amenity === 'library' || name.includes('library')) return 'library';
  if (
    amenity === 'parking' ||
    amenity === 'fuel' ||
    tags.barrier === 'gate' ||
    tags.entrance ||
    amenity === 'bus_station'
  ) {
    return 'transport';
  }
  if (
    amenity === 'clinic' ||
    amenity === 'hospital' ||
    amenity === 'pharmacy' ||
    amenity === 'doctors' ||
    shop === 'pharmacy' ||
    name.includes('clinic') ||
    name.includes('hospital') ||
    name.includes('pharmacy')
  ) {
    return 'health';
  }
  if (
    amenity === 'cafe' ||
    amenity === 'restaurant' ||
    amenity === 'fast_food' ||
    amenity === 'food_court' ||
    name.includes('canteen') ||
    name.includes('cafeteria') ||
    name.includes('kitchen')
  ) {
    return 'dining';
  }
  if (
    leisure === 'pitch' ||
    leisure === 'park' ||
    leisure === 'garden' ||
    leisure === 'sports_centre' ||
    leisure === 'playground' ||
    name.includes('park') ||
    name.includes('pitch') ||
    name.includes('field')
  ) {
    return 'sports';
  }
  if (
    ['hostel', 'guest_house', 'hotel', 'motel', 'apartment'].includes(tourism) ||
    building === 'dormitory' ||
    building === 'residential' ||
    building === 'apartments' ||
    name.includes('hostel') ||
    name.includes('hall of residence') ||
    name.includes('residence')
  ) {
    return 'accommodation';
  }
  if (name.includes('lab') || name.includes('laboratory') || name.includes('ict')) {
    return 'laboratory';
  }
  if (name.includes('lecture') || name.includes('auditorium') || name.includes('classroom')) {
    return 'lecture_hall';
  }
  if (name.includes('admin') || name.includes('registry') || building === 'office' || tags.office) {
    return 'administration';
  }
  if (
    amenity === 'university' ||
    amenity === 'college' ||
    building === 'university' ||
    building === 'college' ||
    building === 'school' ||
    name.includes('department') ||
    name.includes('faculty') ||
    name.includes('block')
  ) {
    return 'academic';
  }
  return 'landmark';
}

export function mapGooglePlaceTypesToCategory(
  types: string[] | undefined,
  primaryType: string | undefined,
  displayName: string
): CampusCategory {
  const name = displayName.toLowerCase();
  const typeSet = new Set((types ?? []).map((t) => t.toLowerCase()));
  if (primaryType) typeSet.add(primaryType.toLowerCase());

  if (typeSet.has('library') || name.includes('library')) return 'library';
  if (
    typeSet.has('hospital') ||
    typeSet.has('medical_clinic') ||
    typeSet.has('doctor') ||
    typeSet.has('pharmacy') ||
    typeSet.has('health') ||
    name.includes('clinic') ||
    name.includes('hospital')
  ) {
    return 'health';
  }
  if (
    typeSet.has('restaurant') ||
    typeSet.has('cafe') ||
    typeSet.has('fast_food_restaurant') ||
    typeSet.has('meal_takeaway') ||
    typeSet.has('bakery') ||
    typeSet.has('food_court') ||
    name.includes('canteen') ||
    name.includes('cafeteria')
  ) {
    return 'dining';
  }
  if (
    typeSet.has('lodging') ||
    typeSet.has('hotel') ||
    typeSet.has('guest_house') ||
    typeSet.has('student_housing') ||
    name.includes('hostel') ||
    name.includes('hall')
  ) {
    return 'accommodation';
  }
  if (
    typeSet.has('parking') ||
    typeSet.has('bus_station') ||
    typeSet.has('bus_stop') ||
    typeSet.has('transit_station') ||
    typeSet.has('gas_station') ||
    name.includes('gate') ||
    name.includes('entrance') ||
    name.includes('station')
  ) {
    return 'transport';
  }
  if (
    typeSet.has('park') ||
    typeSet.has('gym') ||
    typeSet.has('stadium') ||
    typeSet.has('athletic_field') ||
    typeSet.has('sports_complex') ||
    name.includes('pitch') ||
    name.includes('stadium') ||
    name.includes('park')
  ) {
    return 'sports';
  }
  if (name.includes('lab') || name.includes('laboratory') || name.includes('ict')) {
    return 'laboratory';
  }
  if (name.includes('lecture') || name.includes('auditorium') || name.includes('classroom')) {
    return 'lecture_hall';
  }
  if (
    typeSet.has('local_government_office') ||
    typeSet.has('city_hall') ||
    name.includes('admin') ||
    name.includes('registry')
  ) {
    return 'administration';
  }
  if (
    typeSet.has('university') ||
    typeSet.has('college') ||
    typeSet.has('school') ||
    name.includes('faculty') ||
    name.includes('department')
  ) {
    return 'academic';
  }
  return 'landmark';
}

export function normalizeCategoryString(raw: string): CampusCategory {
  const value = (raw || '').trim().toLowerCase();
  if (value.includes('admin') || value.includes('office') || value.includes('registry')) return 'administration';
  if (value.includes('lab') || value.includes('research') || value.includes('ict')) return 'laboratory';
  if (value.includes('lecture') || value.includes('class') || value.includes('auditorium')) return 'lecture_hall';
  if (value.includes('libr') || value.includes('study')) return 'library';
  if (value.includes('hostel') || value.includes('accomm') || value.includes('dorm') || value.includes('resid')) return 'accommodation';
  if (value.includes('din') || value.includes('food') || value.includes('cafe') || value.includes('canteen')) return 'dining';
  if (value.includes('health') || value.includes('clinic') || value.includes('hosp') || value.includes('pharm')) return 'health';
  if (value.includes('sport') || value.includes('rec') || value.includes('pitch')) return 'sports';
  if (value.includes('trans') || value.includes('parking') || value.includes('gate') || value.includes('entr') || value.includes('bus')) return 'transport';
  if (value.includes('park')) return 'sports';
  if (value.includes('acad') || value.includes('dept') || value.includes('facul') || value.includes('school') || value.includes('univ')) return 'academic';
  return 'landmark';
}

export function computeTotalPathDistance(points: LatLng[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return sum;
}
