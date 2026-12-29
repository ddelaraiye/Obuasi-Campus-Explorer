export type CampusCategory =
  | 'academic'
  | 'administration'
  | 'laboratory'
  | 'lecture_hall'
  | 'library'
  | 'accommodation'
  | 'dining'
  | 'health'
  | 'sports'
  | 'transport'
  | 'landmark';

export type ProvenanceType =
  | 'verified_google'
  | 'verified_institutional'
  | 'verified_property'
  | 'osm_live'
  | 'provisional'
  | 'user_added';

export type StudentRoute =
  | 'home'
  | 'explore'
  | 'hostels'
  | 'essentials'
  | 'saved'
  | 'guide'
  | 'desk'
  | 'feedback'
  | 'manage';

export type HostelVerificationStatus =
  | 'verified'
  | 'awaiting_verification'
  | 'provisional'
  | 'outdated';

export type HostelAvailability =
  | 'available'
  | 'limited'
  | 'full'
  | 'unconfirmed';

export type HostelRentPeriod =
  | 'per_academic_year'
  | 'per_semester'
  | 'per_month';

export type HostelRoomType =
  | 'single'
  | 'shared_2'
  | 'shared_3'
  | 'shared_4_plus'
  | 'self_contained'
  | 'other';

export type HostelFacility =
  | 'water'
  | 'electricity'
  | 'private_bathroom'
  | 'shared_bathroom'
  | 'kitchen'
  | 'furnishing'
  | 'internet'
  | 'security'
  | 'parking'
  | 'study_room'
  | 'laundry'
  | 'generator_backup';

export interface HostelContactDetails {
  phone: string | null;
  whatsapp: string | null;
  notes: string | null;
}

export interface HostelListing {
  id: string;
  name: string;
  description: string | null;
  coordinates: LatLng | null;
  neighbourhood: string | null;
  community: string | null;
  address: string | null;
  images: string[];
  rentAmount: number | null;
  currency: 'GHS';
  rentPeriod: HostelRentPeriod | null;
  additionalCharges: string | null;
  lastPriceVerifiedAt: string | null;
  roomTypes: HostelRoomType[];
  occupancy: string | null;
  facilities: HostelFacility[];
  otherAmenities: string[];
  furnishing: string | null;
  availability: HostelAvailability;
  availabilityConfirmedAt: string | null;
  contactDetails: HostelContactDetails;
  provenance: ProvenanceType;
  verificationStatus: HostelVerificationStatus;
  sourceReference: string | null;
  /** Kept separate from public description (maintainer-only notes). */
  internalNotes: string | null;
  lastVerifiedAt: string | null;
  updatedAt: string;
}

export interface StudentPreferences {
  preferredHostelView: 'list' | 'map';
  defaultBasemap: BasemapMode;
  osmSearchRadiusMeters: number;
}

export type LayerGroup =
  | 'academic'
  | 'facilities'
  | 'accommodation'
  | 'transport'
  | 'amenities'
  | 'outdoor';

export interface LatLng {
  lat: number;
  lng: number;
}

export type GeoJsonGeometryType =
  | 'Point'
  | 'MultiPoint'
  | 'LineString'
  | 'MultiLineString'
  | 'Polygon'
  | 'MultiPolygon'
  | 'GeometryCollection';

export interface SimpleGeometry {
  type: GeoJsonGeometryType;
  coordinates?: unknown;
  geometries?: SimpleGeometry[];
}

export interface CampusLocation {
  id: string;
  name: string;
  category: CampusCategory;
  coordinates: LatLng | null;
  geometry?: SimpleGeometry;
  provenance: ProvenanceType;
  description: string;
  unitOrDepartment?: string;
  campusZone?: string;
  facilities: string[];
  accessNotes?: string;
  accessibility?: string;
  openingHours?: string;
  address?: string;
  sourceRef?: string;
  placeId?: string;
  /** Originating dataset/layer ID when created via GIS import (prevents orphaned records). */
  sourceLayerId?: string;
  /** Original feature attributes preserved from GeoJSON, KML, CSV, or OSM. */
  rawProperties?: Record<string, unknown>;
  /** True when user edited a record imported from a dataset or baseline. */
  modifiedFromSource?: boolean;
  updatedAt: string;
}

export type SpatialLayerKind =
  | 'osm_boundary'
  | 'osm_buildings'
  | 'osm_roads'
  | 'osm_paths'
  | 'osm_greenspace'
  | 'imported_geojson'
  | 'imported_kml'
  | 'imported_csv';

export interface GeoJsonFeature {
  type: 'Feature';
  id?: string;
  geometry: SimpleGeometry;
  properties: Record<string, unknown>;
}

export interface SpatialLayer {
  id: string;
  name: string;
  kind: SpatialLayerKind;
  visible: boolean;
  color: string;
  features: GeoJsonFeature[];
  provenance: ProvenanceType;
  sourceLabel?: string;
  /** Content fingerprint for duplicate-dataset re-import detection. */
  contentHash?: string;
  updatedAt: string;
}

export interface GeoreferencedOverlay {
  id: string;
  label: string;
  imageDataUrl: string;
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  rotationDeg: number;
  opacity: number;
  visible: boolean;
  calibratedAt: string;
}

export interface GeminiProfile {
  summary: string;
  campusSignificance: string;
  associatedFacilities: string[];
  spatialRelationships: string;
  uncertaintyNotes: string[];
  generatedAt?: string;
}

export interface FollowUpEntry {
  question: string;
  answer: string;
  createdAt: string;
}

export type MapClickMode =
  | 'inspect'
  | 'pick_route_start'
  | 'pick_route_end'
  | 'measure'
  | 'add_marker'
  | 'reposition_marker'
  | 'calibrate_sw'
  | 'calibrate_ne';

export type DossierTab = 'overview' | 'facilities' | 'access' | 'metrics';

export type DataStudioTab = 'markers' | 'hostels' | 'import' | 'calibrate' | 'export';

export type BasemapMode = 'atlas' | 'satellite' | 'hybrid';

export interface RouteEndpoint {
  label: string;
  locationId?: string;
  coordinates: LatLng;
}

export interface RouteState {
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  travelMode: 'WALKING' | 'DRIVING';
  distanceMeters: number | null;
  durationMillis: number | null;
  loading: boolean;
  error: string | null;
  retryNonce: number;
}

export interface AtlasWorkspaceSnapshot {
  version: number;
  exportedAt: string;
  customLocations: CampusLocation[];
  editedOverrides: Record<string, Partial<CampusLocation>>;
  deletedLocationIds: string[];
  bookmarks: string[];
  importedLayers: SpatialLayer[];
  overlay: GeoreferencedOverlay | null;
  // Student Companion v2 additions (optional on legacy v1 backups)
  hostels?: HostelListing[];
  hostelOverrides?: Record<string, Partial<HostelListing>>;
  deletedHostelIds?: string[];
  hostelShortlist?: string[];
  hostelCompareIds?: string[];
  preferences?: StudentPreferences;
}

export interface CategoryMeta {
  id: CampusCategory;
  label: string;
  shortLabel: string;
  layerGroup: LayerGroup;
  color: string;
  bgTint: string;
  description: string;
}

export const CATEGORY_META: Record<CampusCategory, CategoryMeta> = {
  academic: {
    id: 'academic',
    label: 'Academic Buildings & Departments',
    shortLabel: 'Academic',
    layerGroup: 'academic',
    color: '#14532D',
    bgTint: '#E9F2EC',
    description: 'Faculties, academic departments, and teaching blocks.',
  },
  administration: {
    id: 'administration',
    label: 'Administrative Offices',
    shortLabel: 'Administration',
    layerGroup: 'facilities',
    color: '#1E3A5F',
    bgTint: '#EAF0F6',
    description: 'Registry, campus management, and student administration.',
  },
  laboratory: {
    id: 'laboratory',
    label: 'Laboratories & Research Facilities',
    shortLabel: 'Labs & Research',
    layerGroup: 'academic',
    color: '#0F766E',
    bgTint: '#E6F4F2',
    description: 'Engineering labs, clinical training, and ICT hubs.',
  },
  lecture_hall: {
    id: 'lecture_hall',
    label: 'Lecture Halls & Classrooms',
    shortLabel: 'Lecture Halls',
    layerGroup: 'academic',
    color: '#1D6B44',
    bgTint: '#E9F4EE',
    description: 'Seminar rooms, auditoria, and classroom spaces.',
  },
  library: {
    id: 'library',
    label: 'Libraries & Study Spaces',
    shortLabel: 'Libraries',
    layerGroup: 'academic',
    color: '#5B4B8A',
    bgTint: '#F1EEF8',
    description: 'Reading rooms, digital collections, and study zones.',
  },
  accommodation: {
    id: 'accommodation',
    label: 'Student Accommodation',
    shortLabel: 'Accommodation',
    layerGroup: 'accommodation',
    color: '#9A5B25',
    bgTint: '#FBF2EA',
    description: 'On-campus residences and approved private hostels.',
  },
  dining: {
    id: 'dining',
    label: 'Dining & Food Outlets',
    shortLabel: 'Dining',
    layerGroup: 'amenities',
    color: '#A1462E',
    bgTint: '#FBECE8',
    description: 'Cafeterias, canteens, and food services.',
  },
  health: {
    id: 'health',
    label: 'Health & Welfare Facilities',
    shortLabel: 'Health',
    layerGroup: 'amenities',
    color: '#9E2A2B',
    bgTint: '#FAECEC',
    description: 'Clinics, pharmacies, and student counseling services.',
  },
  sports: {
    id: 'sports',
    label: 'Sports & Recreational Spaces',
    shortLabel: 'Sports & Rec',
    layerGroup: 'outdoor',
    color: '#2E7D32',
    bgTint: '#ECF5EC',
    description: 'Pitches, courts, parks, and open gathering grounds.',
  },
  transport: {
    id: 'transport',
    label: 'Transport, Parking & Entrances',
    shortLabel: 'Transport',
    layerGroup: 'transport',
    color: '#455A64',
    bgTint: '#EEF2F4',
    description: 'Campus gates, vehicle parking, shuttles, and stops.',
  },
  landmark: {
    id: 'landmark',
    label: 'Campus Landmarks & Amenities',
    shortLabel: 'Landmarks',
    layerGroup: 'outdoor',
    color: '#B48A3E',
    bgTint: '#F7F1E3',
    description: 'Notable reference points, services, and civic amenities.',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(CATEGORY_META);

export const LAYER_GROUP_LABELS: Record<LayerGroup, string> = {
  academic: 'Academic Spaces',
  facilities: 'Campus Facilities',
  accommodation: 'Accommodation',
  transport: 'Transport & Access',
  amenities: 'Amenities & Welfare',
  outdoor: 'Outdoor & Landmarks',
};

export const PROVENANCE_META: Record<
  ProvenanceType,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  verified_google: {
    label: 'Google Places Listing',
    shortLabel: 'Google Places',
    description: 'Resolved live from Google Maps Platform Places API (not an official institutional verification).',
    color: '#14532D',
  },
  verified_institutional: {
    label: 'Verified Institutional Record',
    shortLabel: 'Institutional',
    description: 'Documented from public KNUST / AngloGold Ashanti partnership sources.',
    color: '#1E3A5F',
  },
  verified_property: {
    label: 'Verified Listing',
    shortLabel: 'Verified listing',
    description: 'Property details confirmed directly or through documented verification.',
    color: '#14532D',
  },
  osm_live: {
    label: 'OpenStreetMap',
    shortLabel: 'OpenStreetMap',
    description: 'Mapped feature contributed by OpenStreetMap contributors via Overpass API.',
    color: '#0F766E',
  },
  provisional: {
    label: 'Provisional Lead',
    shortLabel: 'Provisional',
    description: 'Reference entry pending field or direct verification.',
    color: '#9A5B25',
  },
  user_added: {
    label: 'User-Added Data',
    shortLabel: 'User-Added',
    description: 'Created, imported, or positioned locally in this browser workspace.',
    color: '#5B4B8A',
  },
};

export const HOSTEL_ROOM_TYPE_LABELS: Record<HostelRoomType, string> = {
  single: 'Single occupancy',
  shared_2: '2-in-a-room',
  shared_3: '3-in-a-room',
  shared_4_plus: '4+ shared',
  self_contained: 'Self-contained',
  other: 'Other configuration',
};

export const HOSTEL_FACILITY_LABELS: Record<HostelFacility, string> = {
  water: 'Water supply',
  electricity: 'Electricity',
  private_bathroom: 'Private bathroom',
  shared_bathroom: 'Shared bathroom',
  kitchen: 'Kitchen',
  furnishing: 'Furnished',
  internet: 'Internet / Wi-Fi',
  security: 'Security',
  parking: 'Parking',
  study_room: 'Study space',
  laundry: 'Laundry area',
  generator_backup: 'Backup power',
};

export const HOSTEL_RENT_PERIOD_LABELS: Record<HostelRentPeriod, string> = {
  per_academic_year: 'per academic year',
  per_semester: 'per semester',
  per_month: 'per month',
};

export const HOSTEL_AVAILABILITY_META: Record<
  HostelAvailability,
  { label: string; color: string }
> = {
  available: { label: 'Available', color: '#14532D' },
  limited: { label: 'Limited availability', color: '#9A5B25' },
  full: { label: 'Fully occupied', color: '#9E2A2B' },
  unconfirmed: { label: 'Unconfirmed', color: '#56635E' },
};

export const HOSTEL_VERIFICATION_META: Record<
  HostelVerificationStatus,
  { label: string; shortLabel: string; color: string }
> = {
  verified: { label: 'Verified listing', shortLabel: 'Verified', color: '#14532D' },
  awaiting_verification: {
    label: 'Awaiting verification',
    shortLabel: 'Awaiting check',
    color: '#1E3A5F',
  },
  provisional: { label: 'Provisional lead', shortLabel: 'Provisional', color: '#9A5B25' },
  outdated: { label: 'Information outdated', shortLabel: 'Outdated', color: '#9E2A2B' },
};
