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
  | 'osm_live'
  | 'provisional'
  | 'user_added';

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

export interface SimpleGeometry {
  type: 'Point' | 'LineString' | 'Polygon';
  coordinates: unknown;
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
  geometry: {
    type: 'Point' | 'LineString' | 'Polygon';
    coordinates: unknown;
  };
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

export type DataStudioTab = 'markers' | 'import' | 'calibrate' | 'export';

export type BasemapMode = 'atlas' | 'satellite';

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
    label: 'Verified — Google Places',
    shortLabel: 'Google Verified',
    description: 'Resolved live from Google Maps Platform Places API.',
    color: '#14532D',
  },
  verified_institutional: {
    label: 'Verified Institutional Record',
    shortLabel: 'Institutional',
    description: 'Confirmed from public KNUST / AngloGold Ashanti partnership records.',
    color: '#1E3A5F',
  },
  osm_live: {
    label: 'OpenStreetMap Live',
    shortLabel: 'OSM Live',
    description: 'Loaded dynamically from OpenStreetMap via Overpass API.',
    color: '#0F766E',
  },
  provisional: {
    label: 'Provisional Entry',
    shortLabel: 'Provisional',
    description: 'Included as a reference entry pending field verification.',
    color: '#9A5B25',
  },
  user_added: {
    label: 'User-Added Marker',
    shortLabel: 'User-Added',
    description: 'Created or positioned locally in this browser workspace.',
    color: '#5B4B8A',
  },
};
