import {
  AtlasWorkspaceSnapshot,
  CATEGORY_META,
  CampusCategory,
  CampusLocation,
  GeoreferencedOverlay,
  HOSTEL_AVAILABILITY_META,
  HOSTEL_FACILITY_LABELS,
  HOSTEL_RENT_PERIOD_LABELS,
  HOSTEL_ROOM_TYPE_LABELS,
  HOSTEL_VERIFICATION_META,
  HostelAvailability,
  HostelFacility,
  HostelListing,
  HostelRentPeriod,
  HostelRoomType,
  HostelVerificationStatus,
  ProvenanceType,
  SpatialLayer,
  StudentPreferences,
} from '../types/atlas';

const LEGACY_STORAGE_KEY = 'knust-obuasi-atlas-workspace-v1';
const MIGRATION_FLAG_KEY = 'knust-obuasi-atlas-idb-migrated-v1';
const UI_PREFS_KEY = 'knust-obuasi-ui-prefs-v1';
const IDB_NAME = 'knust-obuasi-atlas-db';
const IDB_VERSION = 1;
const STORE_WORKSPACE = 'workspace';
const STORE_ASSETS = 'assets';
const WORKSPACE_RECORD_KEY = 'current';
const CURRENT_BACKUP_VERSION = 2;

export type StorageBackend = 'indexeddb' | 'localstorage' | 'memory';

export interface LoadWorkspaceResult {
  snapshot: AtlasWorkspaceSnapshot;
  backend: StorageBackend;
  migratedFromLocalStorage: boolean;
  warning?: string;
}

export interface SaveWorkspaceResult {
  ok: boolean;
  backend: StorageBackend;
  error?: string;
}

export interface BackupValidationResult {
  valid: boolean;
  snapshot?: AtlasWorkspaceSnapshot;
  errors: string[];
  warnings: string[];
  stats: {
    customLocations: number;
    editedOverrides: number;
    bookmarks: number;
    importedLayers: number;
    hasOverlay: boolean;
    duplicateLocationIds: string[];
    duplicateLayerIds: string[];
  };
}

const VALID_CATEGORIES = new Set<string>(Object.keys(CATEGORY_META));
const VALID_PROVENANCE = new Set<string>([
  'verified_google',
  'verified_institutional',
  'verified_property',
  'osm_live',
  'provisional',
  'user_added',
]);
const VALID_HOSTEL_AVAIL = new Set<string>(Object.keys(HOSTEL_AVAILABILITY_META));
const VALID_HOSTEL_VERIF = new Set<string>(Object.keys(HOSTEL_VERIFICATION_META));
const VALID_HOSTEL_ROOMS = new Set<string>(Object.keys(HOSTEL_ROOM_TYPE_LABELS));
const VALID_HOSTEL_FACILITIES = new Set<string>(Object.keys(HOSTEL_FACILITY_LABELS));
const VALID_HOSTEL_PERIODS = new Set<string>(Object.keys(HOSTEL_RENT_PERIOD_LABELS));
const VALID_GEOM_TYPES = new Set<string>([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
]);

export const DEFAULT_STUDENT_PREFERENCES: StudentPreferences = {
  preferredHostelView: 'list',
  defaultBasemap: 'atlas',
  osmSearchRadiusMeters: 5000,
};

export function createEmptyWorkspace(): AtlasWorkspaceSnapshot {
  return {
    version: CURRENT_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    customLocations: [],
    editedOverrides: {},
    deletedLocationIds: [],
    bookmarks: [],
    importedLayers: [],
    overlay: null,
    hostels: [],
    hostelOverrides: {},
    deletedHostelIds: [],
    hostelShortlist: [],
    hostelCompareIds: [],
    preferences: DEFAULT_STUDENT_PREFERENCES,
  };
}

export function loadUiPreferences(): StudentPreferences {
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return DEFAULT_STUDENT_PREFERENCES;
    const p = JSON.parse(raw) as Partial<StudentPreferences>;
    return {
      preferredHostelView: p.preferredHostelView === 'map' ? 'map' : 'list',
      defaultBasemap:
        p.defaultBasemap === 'satellite' || p.defaultBasemap === 'hybrid'
          ? p.defaultBasemap
          : 'atlas',
      osmSearchRadiusMeters:
        typeof p.osmSearchRadiusMeters === 'number' &&
        Number.isFinite(p.osmSearchRadiusMeters)
          ? Math.min(Math.max(p.osmSearchRadiusMeters, 850), 5000)
          : 5000,
    };
  } catch {
    return DEFAULT_STUDENT_PREFERENCES;
  }
}

export function saveUiPreferences(prefs: StudentPreferences): void {
  try {
    window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Non-fatal preference cache error
  }
}

export function sanitizeHostelListing(
  raw: unknown,
  idx: number,
  warnings: string[]
): HostelListing | null {
  if (!raw || typeof raw !== 'object') {
    warnings.push(`Skipped invalid hostel entry at index ${idx}.`);
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!id || !name) {
    warnings.push(`Skipped hostel entry at index ${idx}: missing id or name.`);
    return null;
  }

  let coords: { lat: number; lng: number } | null = null;
  if (obj.coordinates !== null && obj.coordinates !== undefined) {
    const c = obj.coordinates as Record<string, unknown>;
    if (!isFiniteCoordPair(c?.lat, c?.lng)) {
      warnings.push(`Hostel "${name}" had invalid coordinates; cleared to unplaced.`);
      coords = null;
    } else {
      coords = { lat: Number(c.lat), lng: Number(c.lng) };
    }
  }

  const rentAmount =
    typeof obj.rentAmount === 'number' && Number.isFinite(obj.rentAmount) && obj.rentAmount >= 0
      ? obj.rentAmount
      : null;

  const rentPeriod: HostelRentPeriod | null =
    typeof obj.rentPeriod === 'string' && VALID_HOSTEL_PERIODS.has(obj.rentPeriod)
      ? (obj.rentPeriod as HostelRentPeriod)
      : null;

  const availability: HostelAvailability =
    typeof obj.availability === 'string' && VALID_HOSTEL_AVAIL.has(obj.availability)
      ? (obj.availability as HostelAvailability)
      : 'unconfirmed';

  const verificationStatus: HostelVerificationStatus =
    typeof obj.verificationStatus === 'string' && VALID_HOSTEL_VERIF.has(obj.verificationStatus)
      ? (obj.verificationStatus as HostelVerificationStatus)
      : 'provisional';

  const provenance: ProvenanceType =
    typeof obj.provenance === 'string' && VALID_PROVENANCE.has(obj.provenance)
      ? (obj.provenance as ProvenanceType)
      : 'provisional';

  const contactRaw =
    obj.contactDetails && typeof obj.contactDetails === 'object'
      ? (obj.contactDetails as Record<string, unknown>)
      : {};

  const nullableStr = (v: unknown): string | null =>
    typeof v === 'string' && v.trim() ? v.trim() : null;

  return {
    id,
    name,
    description: nullableStr(obj.description),
    coordinates: coords,
    neighbourhood: nullableStr(obj.neighbourhood),
    community: nullableStr(obj.community),
    address: nullableStr(obj.address),
    images: Array.isArray(obj.images)
      ? obj.images.filter((img): img is string => typeof img === 'string' && img.startsWith('data:image/'))
      : [],
    rentAmount,
    currency: 'GHS',
    rentPeriod,
    additionalCharges: nullableStr(obj.additionalCharges),
    lastPriceVerifiedAt: nullableStr(obj.lastPriceVerifiedAt),
    roomTypes: Array.isArray(obj.roomTypes)
      ? obj.roomTypes.filter((r): r is HostelRoomType => typeof r === 'string' && VALID_HOSTEL_ROOMS.has(r))
      : [],
    occupancy: nullableStr(obj.occupancy),
    facilities: Array.isArray(obj.facilities)
      ? obj.facilities.filter((f): f is HostelFacility => typeof f === 'string' && VALID_HOSTEL_FACILITIES.has(f))
      : [],
    otherAmenities: Array.isArray(obj.otherAmenities)
      ? obj.otherAmenities.map((a) => String(a).trim()).filter(Boolean)
      : [],
    furnishing: nullableStr(obj.furnishing),
    availability,
    availabilityConfirmedAt: nullableStr(obj.availabilityConfirmedAt),
    contactDetails: {
      phone: nullableStr(contactRaw.phone),
      whatsapp: nullableStr(contactRaw.whatsapp),
      notes: nullableStr(contactRaw.notes),
    },
    provenance,
    verificationStatus,
    sourceReference: nullableStr(obj.sourceReference),
    internalNotes: nullableStr(obj.internalNotes),
    lastVerifiedAt: nullableStr(obj.lastVerifiedAt),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

function isFiniteCoordPair(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function isValidGeometry(geom: unknown): boolean {
  if (!geom || typeof geom !== 'object') return false;
  const g = geom as Record<string, unknown>;
  if (typeof g.type !== 'string' || !VALID_GEOM_TYPES.has(g.type)) return false;
  if (g.type === 'GeometryCollection') {
    return Array.isArray(g.geometries) && g.geometries.every(isValidGeometry);
  }
  return g.coordinates !== undefined;
}

function sanitizeLocation(raw: unknown, idx: number, warnings: string[]): CampusLocation | null {
  if (!raw || typeof raw !== 'object') {
    warnings.push(`Skipped invalid location entry at index ${idx}.`);
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!id || !name) {
    warnings.push(`Skipped location entry at index ${idx}: missing id or name.`);
    return null;
  }

  let coords: { lat: number; lng: number } | null = null;
  if (obj.coordinates !== null && obj.coordinates !== undefined) {
    const c = obj.coordinates as Record<string, unknown>;
    if (!isFiniteCoordPair(c?.lat, c?.lng)) {
      warnings.push(`Location "${name}" had invalid coordinates; restored as unplaced.`);
      coords = null;
    } else {
      coords = { lat: Number(c.lat), lng: Number(c.lng) };
    }
  }

  const category: CampusCategory =
    typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category)
      ? (obj.category as CampusCategory)
      : 'landmark';
  const provenance: ProvenanceType =
    typeof obj.provenance === 'string' && VALID_PROVENANCE.has(obj.provenance)
      ? (obj.provenance as ProvenanceType)
      : 'user_added';

  return {
    id,
    name,
    category,
    coordinates: coords,
    geometry: isValidGeometry(obj.geometry) ? (obj.geometry as CampusLocation['geometry']) : undefined,
    provenance,
    description: typeof obj.description === 'string' ? obj.description : '',
    unitOrDepartment: typeof obj.unitOrDepartment === 'string' ? obj.unitOrDepartment : undefined,
    campusZone: typeof obj.campusZone === 'string' ? obj.campusZone : undefined,
    facilities: Array.isArray(obj.facilities)
      ? obj.facilities.map((f) => String(f).trim()).filter(Boolean)
      : [],
    accessNotes: typeof obj.accessNotes === 'string' ? obj.accessNotes : undefined,
    accessibility: typeof obj.accessibility === 'string' ? obj.accessibility : undefined,
    openingHours: typeof obj.openingHours === 'string' ? obj.openingHours : undefined,
    address: typeof obj.address === 'string' ? obj.address : undefined,
    sourceRef: typeof obj.sourceRef === 'string' ? obj.sourceRef : undefined,
    placeId: typeof obj.placeId === 'string' ? obj.placeId : undefined,
    sourceLayerId: typeof obj.sourceLayerId === 'string' ? obj.sourceLayerId : undefined,
    rawProperties:
      obj.rawProperties && typeof obj.rawProperties === 'object'
        ? (obj.rawProperties as Record<string, unknown>)
        : undefined,
    modifiedFromSource: typeof obj.modifiedFromSource === 'boolean' ? obj.modifiedFromSource : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

function sanitizeLayer(raw: unknown, idx: number, warnings: string[]): SpatialLayer | null {
  if (!raw || typeof raw !== 'object') {
    warnings.push(`Skipped invalid spatial layer at index ${idx}.`);
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!id || !name || !Array.isArray(obj.features)) {
    warnings.push(`Skipped layer entry at index ${idx}: missing id, name, or features array.`);
    return null;
  }

  const validFeatures = obj.features.filter((f): f is SpatialLayer['features'][number] => {
    if (!f || typeof f !== 'object') return false;
    const feat = f as Record<string, unknown>;
    return feat.type === 'Feature' && isValidGeometry(feat.geometry);
  });

  if (validFeatures.length < obj.features.length) {
    warnings.push(
      `Layer "${name}": skipped ${obj.features.length - validFeatures.length} malformed feature(s).`
    );
  }
  if (validFeatures.length === 0) {
    warnings.push(`Skipped layer "${name}": no valid GeoJSON features remained.`);
    return null;
  }

  const allowedKinds = new Set([
    'osm_boundary',
    'osm_buildings',
    'osm_roads',
    'osm_paths',
    'osm_greenspace',
    'imported_geojson',
    'imported_kml',
    'imported_csv',
  ]);
  const kind =
    typeof obj.kind === 'string' && allowedKinds.has(obj.kind)
      ? (obj.kind as SpatialLayer['kind'])
      : 'imported_geojson';

  const provenance: ProvenanceType =
    typeof obj.provenance === 'string' && VALID_PROVENANCE.has(obj.provenance)
      ? (obj.provenance as ProvenanceType)
      : 'user_added';

  return {
    id,
    name,
    kind,
    visible: obj.visible !== false,
    color: typeof obj.color === 'string' && obj.color.trim() ? obj.color : '#0F766E',
    features: validFeatures.map((f) => ({
      ...f,
      properties: f.properties && typeof f.properties === 'object' ? f.properties : {},
    })),
    provenance,
    sourceLabel: typeof obj.sourceLabel === 'string' ? obj.sourceLabel : undefined,
    contentHash: typeof obj.contentHash === 'string' ? obj.contentHash : undefined,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString(),
  };
}

function sanitizeOverlay(raw: unknown, warnings: string[]): GeoreferencedOverlay | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object') {
    warnings.push('Ignored invalid calibrated overlay object.');
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const bounds = obj.bounds as Record<string, unknown> | undefined;
  if (
    !bounds ||
    !isFiniteCoordPair(bounds.south, bounds.west) ||
    !isFiniteCoordPair(bounds.north, bounds.east)
  ) {
    warnings.push('Ignored calibrated overlay: invalid geographic bounds.');
    return null;
  }
  const south = Number(bounds.south);
  const north = Number(bounds.north);
  const west = Number(bounds.west);
  const east = Number(bounds.east);
  if (south >= north || west >= east) {
    warnings.push('Ignored calibrated overlay: SW corner must be south-west of NE corner.');
    return null;
  }
  if (typeof obj.imageDataUrl !== 'string' || !obj.imageDataUrl.startsWith('data:image/')) {
    warnings.push('Ignored calibrated overlay: missing or unsupported image data URL.');
    return null;
  }

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `overlay-${Date.now()}`,
    label: typeof obj.label === 'string' && obj.label ? obj.label : 'Campus Overlay',
    imageDataUrl: obj.imageDataUrl,
    bounds: { north, south, east, west },
    rotationDeg:
      typeof obj.rotationDeg === 'number' && Number.isFinite(obj.rotationDeg)
        ? Math.max(-180, Math.min(180, obj.rotationDeg))
        : 0,
    opacity:
      typeof obj.opacity === 'number' && Number.isFinite(obj.opacity)
        ? Math.max(0.05, Math.min(1, obj.opacity))
        : 0.65,
    visible: obj.visible !== false,
    calibratedAt:
      typeof obj.calibratedAt === 'string' ? obj.calibratedAt : new Date().toISOString(),
  };
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const emptyStats = {
    customLocations: 0,
    editedOverrides: 0,
    bookmarks: 0,
    importedLayers: 0,
    hasOverlay: false,
    duplicateLocationIds: [] as string[],
    duplicateLayerIds: [] as string[],
  };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ['Backup file must be a JSON object.'],
      warnings,
      stats: emptyStats,
    };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== undefined && typeof obj.version !== 'number') {
    errors.push('Invalid backup version field.');
  } else if (typeof obj.version === 'number' && obj.version > CURRENT_BACKUP_VERSION) {
    errors.push(
      `Unsupported backup schema version (${obj.version}). This app supports version ${CURRENT_BACKUP_VERSION}.`
    );
  }

  if (!Array.isArray(obj.customLocations)) {
    errors.push('Backup is missing the "customLocations" array.');
  }
  if (obj.importedLayers !== undefined && !Array.isArray(obj.importedLayers)) {
    errors.push('"importedLayers" must be an array.');
  }
  if (obj.bookmarks !== undefined && !Array.isArray(obj.bookmarks)) {
    errors.push('"bookmarks" must be an array.');
  }
  if (
    obj.editedOverrides !== undefined &&
    (typeof obj.editedOverrides !== 'object' ||
      obj.editedOverrides === null ||
      Array.isArray(obj.editedOverrides))
  ) {
    errors.push('"editedOverrides" must be an object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, stats: emptyStats };
  }

  const seenLocIds = new Set<string>();
  const duplicateLocationIds: string[] = [];
  const customLocations: CampusLocation[] = [];
  (obj.customLocations as unknown[]).forEach((item, idx) => {
    const clean = sanitizeLocation(item, idx, warnings);
    if (!clean) return;
    if (seenLocIds.has(clean.id)) {
      duplicateLocationIds.push(clean.id);
      warnings.push(`Duplicate location ID "${clean.id}" found in backup (kept last entry).`);
      const existingIdx = customLocations.findIndex((l) => l.id === clean.id);
      if (existingIdx >= 0) customLocations[existingIdx] = clean;
      return;
    }
    seenLocIds.add(clean.id);
    customLocations.push(clean);
  });

  const seenLayerIds = new Set<string>();
  const duplicateLayerIds: string[] = [];
  const importedLayers: SpatialLayer[] = [];
  if (Array.isArray(obj.importedLayers)) {
    obj.importedLayers.forEach((item, idx) => {
      const clean = sanitizeLayer(item, idx, warnings);
      if (!clean) return;
      if (seenLayerIds.has(clean.id)) {
        duplicateLayerIds.push(clean.id);
        warnings.push(`Duplicate layer ID "${clean.id}" found in backup (kept last entry).`);
        const existingIdx = importedLayers.findIndex((l) => l.id === clean.id);
        if (existingIdx >= 0) importedLayers[existingIdx] = clean;
        return;
      }
      seenLayerIds.add(clean.id);
      importedLayers.push(clean);
    });
  }

  const overlay = sanitizeOverlay(obj.overlay, warnings);
  const editedOverrides: Record<string, Partial<CampusLocation>> = {};
  if (obj.editedOverrides && typeof obj.editedOverrides === 'object') {
    for (const [k, v] of Object.entries(obj.editedOverrides as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        editedOverrides[k] = v as Partial<CampusLocation>;
      }
    }
  }

  const bookmarks = Array.isArray(obj.bookmarks)
    ? Array.from(new Set(obj.bookmarks.filter((b): b is string => typeof b === 'string' && b.trim().length > 0)))
    : [];

  const deletedLocationIds = Array.isArray(obj.deletedLocationIds)
    ? Array.from(
        new Set(
          obj.deletedLocationIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      )
    : [];

  const hostels: HostelListing[] = [];
  if (Array.isArray(obj.hostels)) {
    const seenHostelIds = new Set<string>();
    obj.hostels.forEach((item, idx) => {
      const clean = sanitizeHostelListing(item, idx, warnings);
      if (!clean) return;
      if (seenHostelIds.has(clean.id)) {
        warnings.push(`Duplicate hostel ID "${clean.id}" found in backup (kept last entry).`);
        const existingIdx = hostels.findIndex((h) => h.id === clean.id);
        if (existingIdx >= 0) hostels[existingIdx] = clean;
        return;
      }
      seenHostelIds.add(clean.id);
      hostels.push(clean);
    });
  }

  const hostelOverrides: Record<string, Partial<HostelListing>> = {};
  if (obj.hostelOverrides && typeof obj.hostelOverrides === 'object' && !Array.isArray(obj.hostelOverrides)) {
    for (const [k, v] of Object.entries(obj.hostelOverrides as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        hostelOverrides[k] = v as Partial<HostelListing>;
      }
    }
  }

  const deletedHostelIds = Array.isArray(obj.deletedHostelIds)
    ? Array.from(
        new Set(
          obj.deletedHostelIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      )
    : [];

  const hostelShortlist = Array.isArray(obj.hostelShortlist)
    ? Array.from(
        new Set(
          obj.hostelShortlist.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      )
    : [];

  const hostelCompareIds = Array.isArray(obj.hostelCompareIds)
    ? Array.from(
        new Set(
          obj.hostelCompareIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      ).slice(0, 3)
    : [];

  const prefsRaw = obj.preferences as Partial<StudentPreferences> | undefined;
  const preferences: StudentPreferences = {
    preferredHostelView: prefsRaw?.preferredHostelView === 'map' ? 'map' : 'list',
    defaultBasemap:
      prefsRaw?.defaultBasemap === 'satellite' || prefsRaw?.defaultBasemap === 'hybrid'
        ? prefsRaw.defaultBasemap
        : 'atlas',
    osmSearchRadiusMeters:
      typeof prefsRaw?.osmSearchRadiusMeters === 'number' && Number.isFinite(prefsRaw.osmSearchRadiusMeters)
        ? Math.min(Math.max(prefsRaw.osmSearchRadiusMeters, 850), 5000)
        : 5000,
  };

  const snapshot: AtlasWorkspaceSnapshot = {
    version: CURRENT_BACKUP_VERSION,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    customLocations,
    editedOverrides,
    deletedLocationIds,
    bookmarks,
    importedLayers,
    overlay,
    hostels,
    hostelOverrides,
    deletedHostelIds,
    hostelShortlist,
    hostelCompareIds,
    preferences,
  };

  return {
    valid: true,
    snapshot,
    errors,
    warnings,
    stats: {
      customLocations: customLocations.length,
      editedOverrides: Object.keys(editedOverrides).length,
      bookmarks: bookmarks.length,
      importedLayers: importedLayers.length,
      hasOverlay: overlay !== null,
      duplicateLocationIds,
      duplicateLayerIds,
    },
  };
}

export function mergeWorkspaces(
  current: AtlasWorkspaceSnapshot,
  incoming: AtlasWorkspaceSnapshot
): AtlasWorkspaceSnapshot {
  const locMap: Record<string, CampusLocation> = {};
  current.customLocations.forEach((l) => {
    locMap[l.id] = l;
  });
  incoming.customLocations.forEach((l) => {
    locMap[l.id] = l;
  });

  const layerMap: Record<string, SpatialLayer> = {};
  current.importedLayers.forEach((l) => {
    layerMap[l.id] = l;
  });
  incoming.importedLayers.forEach((l) => {
    layerMap[l.id] = l;
  });

  const hostelMap: Record<string, HostelListing> = {};
  (current.hostels ?? []).forEach((h) => {
    hostelMap[h.id] = h;
  });
  (incoming.hostels ?? []).forEach((h) => {
    hostelMap[h.id] = h;
  });

  const deleted = new Set(current.deletedLocationIds);
  incoming.deletedLocationIds.forEach((id) => deleted.add(id));
  incoming.customLocations.forEach((l) => deleted.delete(l.id));

  const deletedHostels = new Set(current.deletedHostelIds ?? []);
  (incoming.deletedHostelIds ?? []).forEach((id) => deletedHostels.add(id));
  (incoming.hostels ?? []).forEach((h) => deletedHostels.delete(h.id));

  const bookmarks = Array.from(new Set([...current.bookmarks, ...incoming.bookmarks]));
  const hostelShortlist = Array.from(
    new Set([...(current.hostelShortlist ?? []), ...(incoming.hostelShortlist ?? [])])
  );
  const hostelCompareIds = Array.from(
    new Set([...(current.hostelCompareIds ?? []), ...(incoming.hostelCompareIds ?? [])])
  ).slice(0, 3);

  return {
    version: CURRENT_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    customLocations: Object.values(locMap),
    editedOverrides: { ...current.editedOverrides, ...incoming.editedOverrides },
    deletedLocationIds: Array.from(deleted),
    bookmarks,
    importedLayers: Object.values(layerMap),
    overlay: incoming.overlay ?? current.overlay,
    hostels: Object.values(hostelMap),
    hostelOverrides: { ...(current.hostelOverrides ?? {}), ...(incoming.hostelOverrides ?? {}) },
    deletedHostelIds: Array.from(deletedHostels),
    hostelShortlist,
    hostelCompareIds,
    preferences: incoming.preferences ?? current.preferences ?? DEFAULT_STUDENT_PREFERENCES,
  };
}

function openAtlasDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
        db.createObjectStore(STORE_WORKSPACE);
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading ${storeName}/${key}.`));
  });
}

interface PersistedWorkspaceRecord extends Omit<AtlasWorkspaceSnapshot, 'overlay'> {
  overlayMeta: Omit<GeoreferencedOverlay, 'imageDataUrl'> | null;
  overlayAssetKey: string | null;
}

function loadLegacyLocalStorage(): AtlasWorkspaceSnapshot | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = validateBackupPayload(parsed);
    return check.valid && check.snapshot ? check.snapshot : null;
  } catch {
    return null;
  }
}

export async function loadWorkspace(): Promise<LoadWorkspaceResult> {
  // Attempt IndexedDB first (handles large GIS layers and calibrated images reliably)
  try {
    const db = await openAtlasDb();
    const record = await idbGet<PersistedWorkspaceRecord>(
      db,
      STORE_WORKSPACE,
      WORKSPACE_RECORD_KEY
    );

    if (record) {
      let overlay: GeoreferencedOverlay | null = null;
      if (record.overlayMeta && record.overlayAssetKey) {
        const imageDataUrl = await idbGet<string>(db, STORE_ASSETS, record.overlayAssetKey);
        if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
          overlay = { ...record.overlayMeta, imageDataUrl };
        }
      }
      db.close();
      return {
        snapshot: {
          version: CURRENT_BACKUP_VERSION,
          exportedAt: record.exportedAt ?? new Date().toISOString(),
          customLocations: Array.isArray(record.customLocations) ? record.customLocations : [],
          editedOverrides: record.editedOverrides ?? {},
          deletedLocationIds: Array.isArray(record.deletedLocationIds) ? record.deletedLocationIds : [],
          bookmarks: Array.isArray(record.bookmarks) ? record.bookmarks : [],
          importedLayers: Array.isArray(record.importedLayers) ? record.importedLayers : [],
          overlay,
          hostels: Array.isArray(record.hostels) ? record.hostels : [],
          hostelOverrides: record.hostelOverrides ?? {},
          deletedHostelIds: Array.isArray(record.deletedHostelIds) ? record.deletedHostelIds : [],
          hostelShortlist: Array.isArray(record.hostelShortlist) ? record.hostelShortlist : [],
          hostelCompareIds: Array.isArray(record.hostelCompareIds)
            ? record.hostelCompareIds.slice(0, 3)
            : [],
          preferences: record.preferences ?? loadUiPreferences(),
        },
        backend: 'indexeddb',
        migratedFromLocalStorage: false,
      };
    }

    // No IndexedDB data yet — check legacy localStorage and migrate non-destructively
    const legacy = loadLegacyLocalStorage();
    db.close();
    if (legacy) {
      const saveRes = await saveWorkspace(legacy);
      if (saveRes.ok && saveRes.backend === 'indexeddb') {
        try {
          window.localStorage.setItem(MIGRATION_FLAG_KEY, new Date().toISOString());
        } catch {
          // Non-fatal
        }
        return {
          snapshot: legacy,
          backend: 'indexeddb',
          migratedFromLocalStorage: true,
        };
      }
      return {
        snapshot: legacy,
        backend: saveRes.backend,
        migratedFromLocalStorage: false,
        warning: 'Could not migrate legacy browser storage to IndexedDB; continuing with existing localStorage data.',
      };
    }

    return {
      snapshot: createEmptyWorkspace(),
      backend: 'indexeddb',
      migratedFromLocalStorage: false,
    };
  } catch {
    // Fallback to localStorage if IndexedDB is blocked or unavailable
    const legacy = loadLegacyLocalStorage();
    return {
      snapshot: legacy ?? createEmptyWorkspace(),
      backend: 'localstorage',
      migratedFromLocalStorage: false,
      warning: 'IndexedDB is unavailable in this browser context. Using localStorage with reduced capacity.',
    };
  }
}

export async function saveWorkspace(
  snapshot: AtlasWorkspaceSnapshot
): Promise<SaveWorkspaceResult> {
  const stamped: AtlasWorkspaceSnapshot = {
    ...snapshot,
    version: CURRENT_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
  };

  try {
    const db = await openAtlasDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_WORKSPACE, STORE_ASSETS], 'readwrite');
      const wsStore = tx.objectStore(STORE_WORKSPACE);
      const assetStore = tx.objectStore(STORE_ASSETS);

      let overlayMeta: PersistedWorkspaceRecord['overlayMeta'] = null;
      let overlayAssetKey: string | null = null;

      if (stamped.overlay) {
        overlayAssetKey = `overlay:${stamped.overlay.id}`;
        const { imageDataUrl, ...meta } = stamped.overlay;
        overlayMeta = meta;
        assetStore.put(imageDataUrl, overlayAssetKey);
      } else {
        assetStore.clear();
      }

      const record: PersistedWorkspaceRecord = {
        version: stamped.version,
        exportedAt: stamped.exportedAt,
        customLocations: stamped.customLocations,
        editedOverrides: stamped.editedOverrides,
        deletedLocationIds: stamped.deletedLocationIds,
        bookmarks: stamped.bookmarks,
        importedLayers: stamped.importedLayers,
        overlayMeta,
        overlayAssetKey,
        hostels: stamped.hostels ?? [],
        hostelOverrides: stamped.hostelOverrides ?? {},
        deletedHostelIds: stamped.deletedHostelIds ?? [],
        hostelShortlist: stamped.hostelShortlist ?? [],
        hostelCompareIds: (stamped.hostelCompareIds ?? []).slice(0, 3),
        preferences: stamped.preferences ?? DEFAULT_STUDENT_PREFERENCES,
      };
      wsStore.put(record, WORKSPACE_RECORD_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
    });
    db.close();
    return { ok: true, backend: 'indexeddb' };
  } catch (idbErr) {
    // Attempt localStorage fallback ONLY if payload fits; otherwise explicitly report failure
    try {
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(stamped));
      return { ok: true, backend: 'localstorage' };
    } catch (lsErr) {
      const reason =
        lsErr instanceof Error && lsErr.name === 'QuotaExceededError'
          ? 'Browser storage quota exceeded. Export a JSON backup and remove large overlays or layers.'
          : idbErr instanceof Error
          ? idbErr.message
          : 'Unable to persist workspace in browser storage.';
      return { ok: false, backend: 'memory', error: reason };
    }
  }
}

export async function clearWorkspaceStorage(): Promise<void> {
  try {
    const db = await openAtlasDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_WORKSPACE, STORE_ASSETS], 'readwrite');
      tx.objectStore(STORE_WORKSPACE).clear();
      tx.objectStore(STORE_ASSETS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB clear failure
  }
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.removeItem(MIGRATION_FLAG_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function downloadJsonFile(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLayerAsGeoJson(layer: SpatialLayer): void {
  const slug = layer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'layer';
  downloadJsonFile(`${slug}.geojson`, {
    type: 'FeatureCollection',
    name: layer.name,
    properties: {
      sourceLabel: layer.sourceLabel,
      provenance: layer.provenance,
      exportedAt: new Date().toISOString(),
    },
    features: layer.features,
  });
}

export function exportHostelsAsJson(hostels: HostelListing[]): void {
  downloadJsonFile('knust-obuasi-hostels.json', {
    type: 'knust-obuasi-hostels',
    version: 1,
    exportedAt: new Date().toISOString(),
    hostels,
  });
}

export function parseHostelsJsonImport(raw: unknown): {
  hostels: HostelListing[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).hostels)
    ? ((raw as Record<string, unknown>).hostels as unknown[])
    : null;
  if (!arr) {
    throw new Error('Expected a JSON array of hostels or an object with a "hostels" array.');
  }
  const hostels: HostelListing[] = [];
  arr.forEach((item, idx) => {
    const clean = sanitizeHostelListing(item, idx, warnings);
    if (clean) hostels.push(clean);
  });
  return { hostels, warnings };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function downloadLocationsCsv(filename: string, locations: CampusLocation[]): void {
  const headers = [
    'name',
    'category',
    'lat',
    'lng',
    'provenance',
    'unitOrDepartment',
    'campusZone',
    'facilities',
    'description',
    'accessNotes',
    'sourceRef',
    'sourceLayerId',
  ];
  const lines = [headers.join(',')];
  for (const loc of locations) {
    const row = [
      loc.name,
      loc.category,
      loc.coordinates ? String(loc.coordinates.lat) : '',
      loc.coordinates ? String(loc.coordinates.lng) : '',
      loc.provenance,
      loc.unitOrDepartment ?? '',
      loc.campusZone ?? '',
      loc.facilities.join('; '),
      loc.description,
      loc.accessNotes ?? '',
      loc.sourceRef ?? '',
      loc.sourceLayerId ?? '',
    ].map(escapeCsvCell);
    lines.push(row.join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
