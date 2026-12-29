import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  BedDouble,
  BookOpen,
  Bookmark,
  ChevronDown,
  Compass,
  Database,
  Home,
  List,
  MapPinPlus,
  Navigation,
  Ruler,
  ShoppingBag,
  Wrench,
} from 'lucide-react';
import {
  AtlasWorkspaceSnapshot,
  BasemapMode,
  CATEGORY_META,
  CampusCategory,
  CampusLocation,
  DataStudioTab,
  DossierTab,
  FollowUpEntry,
  GeminiProfile,
  GeoJsonFeature,
  GeoreferencedOverlay,
  HostelListing,
  LatLng,
  LayerGroup,
  MapClickMode,
  PROVENANCE_META,
  RouteState,
  SpatialLayer,
  StudentRoute,
} from './types/atlas';
import {
  BASELINE_INSTITUTIONAL_RECORDS,
  OBUASI_REGIONAL_CAMERA_SEED,
} from './data/baselineCampus';
import { BASELINE_HOSTEL_LEADS } from './data/baselineHostels';
import { GuideLinkAction } from './data/campusGuideContent';
import { centroidOfGeometry, haversineDistanceMeters, mapOsmTagsToCategory } from './utils/geo';
import {
  BackupValidationResult,
  DEFAULT_STUDENT_PREFERENCES,
  StorageBackend,
  clearWorkspaceStorage,
  createEmptyWorkspace,
  downloadJsonFile,
  downloadLocationsCsv,
  loadUiPreferences,
  loadWorkspace,
  mergeWorkspaces,
  saveUiPreferences,
  saveWorkspace,
  validateBackupPayload,
} from './utils/storage';
import { AtlasMap } from './components/AtlasMap';
import { DirectoryRail, DirectoryScope } from './components/DirectoryRail';
import { LocationDossier } from './components/LocationDossier';
import { SpatialToolsBar } from './components/SpatialToolsBar';
import { DataStudioDrawer } from './components/DataStudioDrawer';
import { HomeView } from './components/HomeView';
import { HostelFinderView } from './components/HostelFinderView';
import { EssentialsView } from './components/EssentialsView';
import { CampusGuideView } from './components/CampusGuideView';
import { SavedView } from './components/SavedView';
import { StudentDeskView } from './components/StudentDeskView';
import { FeedbackView } from './components/FeedbackView';
import { recordSessionStart, trackEvent } from './utils/analytics';
import {
  buildHashRoute,
  buildShareableUrl,
  parseRouteFromUrl,
  shareStudentLink,
} from './utils/share';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

function resolveInitialParsedRoute() {
  if (typeof window === 'undefined') return { route: 'home' as StudentRoute };
  return parseRouteFromUrl(window.location.search, window.location.hash);
}

function buildWideAreaOsmLocations(
  features: GeoJsonFeature[],
  scope: 'hostels' | 'essentials'
): CampusLocation[] {
  const now = new Date().toISOString();
  const results: CampusLocation[] = [];
  const seen = new Set<string>();

  for (const f of features) {
    const center = centroidOfGeometry(f.geometry);
    if (!center) continue;
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const tags = (props.tags ?? {}) as Record<string, string>;
    const rawName = String(props.name ?? '').trim();
    const fallbackLabel =
      scope === 'hostels'
        ? tags.tourism === 'hostel'
          ? 'Unnamed Hostel (OSM)'
          : tags.tourism === 'guest_house'
          ? 'Unnamed Guest House (OSM)'
          : 'Accommodation Lead (OSM)'
        : tags.amenity
        ? `${tags.amenity.replace(/_/g, ' ')} (OSM)`
        : tags.shop
        ? `${tags.shop.replace(/_/g, ' ')} (OSM)`
        : '';
    const displayName = rawName || fallbackLabel;
    if (!displayName) continue;

    const dedupeKey = `${displayName.toLowerCase()}-${center.lat.toFixed(4)}-${center.lng.toFixed(4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const facilities: string[] = [];
    if (tags.amenity) facilities.push(`Amenity: ${tags.amenity.replace(/_/g, ' ')}`);
    if (tags.shop) facilities.push(`Shop: ${tags.shop.replace(/_/g, ' ')}`);
    if (tags.tourism) facilities.push(`Tourism: ${tags.tourism.replace(/_/g, ' ')}`);

    results.push({
      id: `osm-${scope}-${String(f.id ?? dedupeKey)}`,
      name: displayName,
      category: scope === 'hostels' ? 'accommodation' : mapOsmTagsToCategory(tags),
      coordinates: center,
      geometry: f.geometry,
      provenance: 'osm_live',
      description:
        scope === 'hostels'
          ? 'Unverified OpenStreetMap accommodation lead within 5 km of campus. Confirm suitability, rent, and availability directly.'
          : 'Local student service retrieved from OpenStreetMap within 5 km of campus.',
      facilities,
      openingHours: tags.opening_hours,
      sourceRef: `OpenStreetMap (${String(props.osmId ?? f.id ?? 'live')})`,
      rawProperties: tags,
      updatedAt: now,
    });
  }

  return results;
}

interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

function buildOsmLayersAndLocations(features: GeoJsonFeature[]): {
  layers: SpatialLayer[];
  locations: CampusLocation[];
} {
  const now = new Date().toISOString();
  const buckets: Record<string, GeoJsonFeature[]> = {
    osm_boundary: [],
    osm_buildings: [],
    osm_roads: [],
    osm_paths: [],
    osm_greenspace: [],
  };
  const locations: CampusLocation[] = [];
  const seenNames = new Set<string>();

  for (const f of features) {
    const props = f.properties ?? {};
    const kind = String(props.featureKind ?? '');
    const tags = (props.tags ?? {}) as Record<string, string>;
    const rawName = String(props.name ?? '').trim();

    if (kind === 'campus_boundary' && f.geometry.type !== 'Point') {
      buckets.osm_boundary.push(f);
    } else if (kind === 'building' && f.geometry.type === 'Polygon') {
      buckets.osm_buildings.push(f);
    } else if (kind === 'road' && f.geometry.type === 'LineString') {
      buckets.osm_roads.push(f);
    } else if (kind === 'footpath' && f.geometry.type === 'LineString') {
      buckets.osm_paths.push(f);
    } else if (kind === 'greenspace' && f.geometry.type === 'Polygon') {
      buckets.osm_greenspace.push(f);
    }

    // Create interactive directory entries only for named OSM features or key entrances/parking
    const isKeyAmenity =
      tags.amenity === 'parking' ||
      tags.amenity === 'library' ||
      tags.barrier === 'gate' ||
      tags.entrance === 'main';

    if ((rawName && kind !== 'road' && kind !== 'footpath') || isKeyAmenity) {
      const center = centroidOfGeometry(f.geometry);
      if (!center) continue;
      const displayName =
        rawName ||
        (tags.amenity === 'parking'
          ? 'Parking Area'
          : tags.barrier === 'gate'
          ? 'Campus Gate / Entrance'
          : 'Campus Feature');
      const dedupeKey = `${displayName.toLowerCase()}-${center.lat.toFixed(4)}-${center.lng.toFixed(4)}`;
      if (seenNames.has(dedupeKey)) continue;
      seenNames.add(dedupeKey);

      const category = mapOsmTagsToCategory(tags);
      const facilities: string[] = [];
      if (tags.amenity) facilities.push(`Amenity: ${tags.amenity.replace(/_/g, ' ')}`);
      if (tags.building && tags.building !== 'yes') {
        facilities.push(`Building type: ${tags.building.replace(/_/g, ' ')}`);
      }
      if (tags.wheelchair) facilities.push(`Wheelchair access: ${tags.wheelchair}`);

      locations.push({
        id: String(f.id ?? `osm-${dedupeKey}`),
        name: displayName,
        category,
        coordinates: center,
        geometry: f.geometry,
        provenance: 'osm_live',
        description: rawName
          ? `Mapped feature retrieved live from OpenStreetMap (${kind.replace(/_/g, ' ') || 'point of interest'}).`
          : 'Mapped infrastructure retrieved live from OpenStreetMap.',
        facilities,
        openingHours: tags.opening_hours,
        accessibility: tags.wheelchair ? `Wheelchair: ${tags.wheelchair}` : undefined,
        sourceRef: `OpenStreetMap (${String(props.osmId ?? f.id ?? 'live')})`,
        updatedAt: now,
      });
    }
  }

  const layerDefs: Array<{
    id: string;
    kind: SpatialLayer['kind'];
    name: string;
    color: string;
    visible: boolean;
  }> = [
    { id: 'osm-boundary', kind: 'osm_boundary', name: 'Campus Boundary (OSM)', color: '#14532D', visible: true },
    { id: 'osm-greenspace', kind: 'osm_greenspace', name: 'Open & Green Spaces (OSM)', color: '#3B7A57', visible: true },
    { id: 'osm-buildings', kind: 'osm_buildings', name: 'Building Footprints (OSM)', color: '#7A786F', visible: true },
    { id: 'osm-roads', kind: 'osm_roads', name: 'Internal Roads (OSM)', color: '#8B877D', visible: true },
    { id: 'osm-paths', kind: 'osm_paths', name: 'Footpaths & Walkways (OSM)', color: '#0F766E', visible: true },
  ];

  const layers: SpatialLayer[] = layerDefs
    .filter((def) => buckets[def.kind].length > 0)
    .map((def) => ({
      id: def.id,
      name: def.name,
      kind: def.kind,
      visible: def.visible,
      color: def.color,
      features: buckets[def.kind],
      provenance: 'osm_live',
      sourceLabel: 'OpenStreetMap Overpass API',
      updatedAt: now,
    }));

  return { layers, locations };
}

export default function App() {
  // Quota exceeded state (Demo Key Tier 1 & Tier 2)
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Persisted workspace state (hydrated asynchronously from IndexedDB)
  const [workspace, setWorkspace] = useState<AtlasWorkspaceSnapshot>(() => createEmptyWorkspace());
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);
  const [storageBackend, setStorageBackend] = useState<StorageBackend>('indexeddb');
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupValidationResult | null>(null);

  // Primary Student Companion route (separate from Maintainer Workspace `manage`)
  const [initialParsedRoute] = useState(() => resolveInitialParsedRoute());
  const [activeRoute, setActiveRoute] = useState<StudentRoute>(initialParsedRoute.route);
  const [hostelInitialSearch, setHostelInitialSearch] = useState<string>(
    initialParsedRoute.route === 'hostels' ? initialParsedRoute.searchQuery ?? '' : ''
  );
  const [hostelInitialSelectedId, setHostelInitialSelectedId] = useState<string | null>(
    initialParsedRoute.route === 'hostels' ? initialParsedRoute.hostelId ?? null : null
  );
  const [essentialsInitialSearch, setEssentialsInitialSearch] = useState<string>(
    initialParsedRoute.route === 'essentials' ? initialParsedRoute.searchQuery ?? '' : ''
  );
  const [feedbackContext, setFeedbackContext] = useState<string | null>(
    initialParsedRoute.feedbackContext ?? null
  );

  // Dynamic live data sources
  const [campusAnchor, setCampusAnchor] = useState<CampusLocation | null>(null);
  const [googlePlaces, setGooglePlaces] = useState<CampusLocation[]>([]);
  const [osmLocations, setOsmLocations] = useState<CampusLocation[]>([]);
  const [osmLayers, setOsmLayers] = useState<SpatialLayer[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState<string | null>(null);
  const [osmFeatureCount, setOsmFeatureCount] = useState(0);
  const [osmLastSynced, setOsmLastSynced] = useState<string | null>(null);
  const [osmStaleFallback, setOsmStaleFallback] = useState(false);

  // Wide-area 5 km OSM discovery feeds (Hostel Finder leads & Student Essentials)
  const [osmHostelLeads, setOsmHostelLeads] = useState<CampusLocation[]>([]);
  const [osmHostelLeadsLoading, setOsmHostelLeadsLoading] = useState(false);
  const [osmHostelLeadsError, setOsmHostelLeadsError] = useState<string | null>(null);
  const [osmHostelLeadsStale, setOsmHostelLeadsStale] = useState(false);

  const [osmEssentials, setOsmEssentials] = useState<CampusLocation[]>([]);
  const [osmEssentialsLoading, setOsmEssentialsLoading] = useState(false);
  const [osmEssentialsError, setOsmEssentialsError] = useState<string | null>(null);
  const [osmEssentialsStale, setOsmEssentialsStale] = useState(false);

  // UI visibility & persisted lightweight preferences
  const [initialPrefs] = useState(() => loadUiPreferences());
  const [directoryOpen, setDirectoryOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [dataStudioOpen, setDataStudioOpen] = useState(
    () => initialParsedRoute.route === 'manage'
  );
  const [dataStudioTab, setDataStudioTab] = useState<DataStudioTab>('markers');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>(initialPrefs.defaultBasemap);
  const [hostelViewMode, setHostelViewMode] = useState<'list' | 'map'>(
    initialPrefs.preferredHostelView
  );
  const [calibrationActive, setCalibrationActive] = useState(false);

  // Filters & selection
  const [searchQuery, setSearchQuery] = useState(
    initialParsedRoute.route === 'explore' ? initialParsedRoute.searchQuery ?? '' : ''
  );
  const [selectedCategories, setSelectedCategories] = useState<CampusCategory[]>([]);
  const [scope, setScope] = useState<DirectoryScope>('all');
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    initialParsedRoute.route === 'explore' ? initialParsedRoute.locationId ?? null : null
  );
  const [dossierTab, setDossierTab] = useState<DossierTab>('overview');
  const [visibleLayerGroups, setVisibleLayerGroups] = useState<Record<LayerGroup, boolean>>({
    academic: true,
    facilities: true,
    accommodation: true,
    transport: true,
    amenities: true,
    outdoor: true,
  });

  // Spatial tools state
  const [clickMode, setClickMode] = useState<MapClickMode>('inspect');
  const [repositionTargetId, setRepositionTargetId] = useState<string | null>(null);
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [pickedCoordForForm, setPickedCoordForForm] = useState<LatLng | null>(null);
  const [measurePoints, setMeasurePoints] = useState<LatLng[]>([]);
  const [nearbyRadiusMeters, setNearbyRadiusMeters] = useState<number | null>(null);
  const [routeState, setRouteState] = useState<RouteState>({
    origin: null,
    destination: null,
    travelMode: 'WALKING',
    distanceMeters: null,
    durationMillis: null,
    loading: false,
    error: null,
    retryNonce: 0,
  });

  // Camera & Places search triggers
  const [flyToTarget, setFlyToTarget] = useState<{
    coord: LatLng;
    zoom?: number;
    nonce: number;
  } | null>(null);
  const [placesSearchTrigger, setPlacesSearchTrigger] = useState<{
    query: string;
    nonce: number;
  } | null>(null);

  // Gemini profile cache per location
  const [profilesById, setProfilesById] = useState<Record<string, GeminiProfile>>({});
  const [profileLoadingId, setProfileLoadingId] = useState<string | null>(null);
  const [profileErrorsById, setProfileErrorsById] = useState<Record<string, string>>({});
  const [followUpsById, setFollowUpsById] = useState<Record<string, FollowUpEntry[]>>({});
  const [followUpLoadingId, setFollowUpLoadingId] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const osmFetchedForKeyRef = useRef<string | null>(null);
  const topSearchInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3600);
    },
    []
  );

  // Listen to global Google Maps quota events
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Hydrate workspace asynchronously from IndexedDB (migrates legacy localStorage non-destructively)
  useEffect(() => {
    let cancelled = false;
    loadWorkspace().then((res) => {
      if (cancelled) return;
      setWorkspace(res.snapshot);
      if (res.snapshot.preferences) {
        setBasemapMode(res.snapshot.preferences.defaultBasemap);
        setHostelViewMode(res.snapshot.preferences.preferredHostelView);
      }
      setStorageBackend(res.backend);
      setWorkspaceHydrated(true);
      if (res.migratedFromLocalStorage) {
        notify('Migrated saved browser workspace to IndexedDB for higher capacity.', 'info');
      } else if (res.warning) {
        notify(res.warning, 'info');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [notify]);

  // Record minimal session start analytics (no-op unless provider is registered)
  useEffect(() => {
    recordSessionStart();
  }, []);

  // Sync browser hash navigation (supports deep links, #desk, #feedback, #manage, Back/Forward)
  useEffect(() => {
    const onHashChange = () => {
      const parsed = resolveInitialParsedRoute();
      setActiveRoute(parsed.route);
      if (parsed.route === 'manage') {
        setDataStudioOpen(true);
      } else {
        setDataStudioOpen(false);
        setCalibrationActive(false);
      }
      if (parsed.route === 'explore') {
        if (parsed.locationId) {
          setSelectedLocationId(parsed.locationId);
          setDossierTab('overview');
        }
        if (parsed.searchQuery !== undefined) setSearchQuery(parsed.searchQuery);
      }
      if (parsed.route === 'hostels') {
        if (parsed.hostelId) setHostelInitialSelectedId(parsed.hostelId);
        if (parsed.searchQuery !== undefined) setHostelInitialSearch(parsed.searchQuery);
      }
      if (parsed.route === 'essentials' && parsed.searchQuery !== undefined) {
        setEssentialsInitialSearch(parsed.searchQuery);
      }
      if (parsed.route === 'feedback' && parsed.feedbackContext) {
        setFeedbackContext(parsed.feedbackContext);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Persist lightweight UI preferences to localStorage
  useEffect(() => {
    saveUiPreferences({
      preferredHostelView: hostelViewMode,
      defaultBasemap: basemapMode,
      osmSearchRadiusMeters:
        workspace.preferences?.osmSearchRadiusMeters ??
        DEFAULT_STUDENT_PREFERENCES.osmSearchRadiusMeters,
    });
  }, [hostelViewMode, basemapMode, workspace.preferences?.osmSearchRadiusMeters]);

  // Explicit save helper that surfaces storage failures honestly
  const persistWorkspace = useCallback(async (snapshot: AtlasWorkspaceSnapshot) => {
    const res = await saveWorkspace(snapshot);
    setStorageBackend(res.backend);
    if (res.ok) {
      setPersistenceError(null);
    } else {
      setPersistenceError(res.error || 'Unable to save workspace locally.');
    }
    return res;
  }, []);

  // Debounced persistence ONLY after initial hydration completes (prevents overwriting existing data)
  useEffect(() => {
    if (!workspaceHydrated) return;
    const timer = window.setTimeout(() => {
      void persistWorkspace(workspace);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [workspace, workspaceHydrated, persistWorkspace]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        if (pendingBackup) {
          setPendingBackup(null);
        } else if (clickMode !== 'inspect') {
          setClickMode('inspect');
          setRepositionTargetId(null);
        } else if (dataStudioOpen) {
          setDataStudioOpen(false);
        }
      } else if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        topSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clickMode, dataStudioOpen, pendingBackup]);

  // Fetch live OpenStreetMap features around resolved campus center
  const fetchOsmCampusData = useCallback(
    async (coord: LatLng, forceRefresh = false) => {
      const key = `${coord.lat.toFixed(4)},${coord.lng.toFixed(4)}`;
      if (!forceRefresh && osmFetchedForKeyRef.current === key) return;
      osmFetchedForKeyRef.current = key;
      setOsmLoading(true);
      setOsmError(null);

      try {
        const res = await fetch(
          `/api/osm/campus?lat=${encodeURIComponent(coord.lat)}&lng=${encodeURIComponent(coord.lng)}&radius=850${forceRefresh ? '&refresh=1' : ''}`
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Unable to load OpenStreetMap features.');
        }
        const rawFeatures = Array.isArray(data.features) ? (data.features as GeoJsonFeature[]) : [];
        const { layers, locations } = buildOsmLayersAndLocations(rawFeatures);
        setOsmLayers(layers);
        setOsmLocations(locations);
        setOsmFeatureCount(rawFeatures.length);
        setOsmStaleFallback(Boolean(data.staleFallback));
        setOsmLastSynced(typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString());
        if (forceRefresh) {
          if (data.staleFallback) {
            notify('Overpass API busy — showing cached OpenStreetMap features.', 'info');
          } else {
            notify(`Synced ${rawFeatures.length} OpenStreetMap features.`, 'success');
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'OpenStreetMap sync failed.';
        setOsmError(message);
        if (forceRefresh) {
          notify(message, 'error');
        }
      } finally {
        setOsmLoading(false);
      }
    },
    [notify]
  );

  // Wide-area 5 km OSM accommodation leads scanner
  const fetchOsmHostelLeads = useCallback(
    async (forceRefresh = true) => {
      const coord = campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED;
      setOsmHostelLeadsLoading(true);
      setOsmHostelLeadsError(null);
      try {
        const res = await fetch(
          `/api/osm/campus?lat=${encodeURIComponent(coord.lat)}&lng=${encodeURIComponent(coord.lng)}&radius=5000&scope=hostels${forceRefresh ? '&refresh=1' : ''}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unable to scan Obuasi accommodation leads.');
        const rawFeatures = Array.isArray(data.features) ? (data.features as GeoJsonFeature[]) : [];
        const leads = buildWideAreaOsmLocations(rawFeatures, 'hostels');
        setOsmHostelLeads(leads);
        setOsmHostelLeadsStale(Boolean(data.staleFallback));
        notify(
          leads.length > 0
            ? `Found ${leads.length} unverified OSM accommodation lead(s) within 5 km.`
            : 'No OSM accommodation leads returned within 5 km.',
          'info'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OSM accommodation scan failed.';
        setOsmHostelLeadsError(msg);
        notify(msg, 'error');
      } finally {
        setOsmHostelLeadsLoading(false);
      }
    },
    [campusAnchor?.coordinates, notify]
  );

  // Wide-area 5 km OSM student essentials scanner
  const fetchOsmEssentials = useCallback(
    async (forceRefresh = true) => {
      const coord = campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED;
      setOsmEssentialsLoading(true);
      setOsmEssentialsError(null);
      try {
        const res = await fetch(
          `/api/osm/campus?lat=${encodeURIComponent(coord.lat)}&lng=${encodeURIComponent(coord.lng)}&radius=5000&scope=essentials${forceRefresh ? '&refresh=1' : ''}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unable to scan Obuasi student essentials.');
        const rawFeatures = Array.isArray(data.features) ? (data.features as GeoJsonFeature[]) : [];
        const items = buildWideAreaOsmLocations(rawFeatures, 'essentials');
        setOsmEssentials(items);
        setOsmEssentialsStale(Boolean(data.staleFallback));
        if (forceRefresh) {
          notify(
            items.length > 0
              ? `Loaded ${items.length} local services within 5 km of campus.`
              : 'No OSM services returned within 5 km.',
            'info'
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OSM essentials scan failed.';
        setOsmEssentialsError(msg);
        if (forceRefresh) notify(msg, 'error');
      } finally {
        setOsmEssentialsLoading(false);
      }
    },
    [campusAnchor?.coordinates, notify]
  );

  // Merge all hostel listings (baseline leads + maintainer additions/overrides - deletions)
  const allHostels = useMemo<HostelListing[]>(() => {
    const deleted = new Set(workspace.deletedHostelIds ?? []);
    const byId: Record<string, HostelListing> = {};

    const add = (h: HostelListing) => {
      if (deleted.has(h.id)) return;
      const override = workspace.hostelOverrides?.[h.id];
      byId[h.id] = override ? { ...h, ...override } : h;
    };

    BASELINE_HOSTEL_LEADS.forEach(add);
    (workspace.hostels ?? []).forEach(add);

    return Object.values(byId).sort((a, b) => a.name.localeCompare(b.name));
  }, [workspace.hostels, workspace.hostelOverrides, workspace.deletedHostelIds]);

  const hostelShortlist = workspace.hostelShortlist ?? [];
  const hostelCompareIds = workspace.hostelCompareIds ?? [];

  // Trigger initial OSM fetch right away around seed or once campus anchor resolves
  useEffect(() => {
    const coord = campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED;
    fetchOsmCampusData(coord, false);
  }, [campusAnchor?.coordinates?.lat, campusAnchor?.coordinates?.lng, fetchOsmCampusData]);

  // Merge all locations with local overrides and deletions
  const allLocations = useMemo<CampusLocation[]>(() => {
    const deleted = new Set(workspace.deletedLocationIds);
    const byId: Record<string, CampusLocation> = {};

    const add = (loc: CampusLocation) => {
      if (deleted.has(loc.id)) return;
      const override = workspace.editedOverrides[loc.id];
      byId[loc.id] = override ? { ...loc, ...override } : loc;
    };

    if (campusAnchor) add(campusAnchor);
    googlePlaces.forEach(add);
    BASELINE_INSTITUTIONAL_RECORDS.forEach(add);
    osmLocations.forEach(add);
    workspace.customLocations.forEach(add);

    return Object.values(byId);
  }, [campusAnchor, googlePlaces, osmLocations, workspace]);

  // Center map once when opening a shared #explore?location=... link
  const initialDeepLinkFlownRef = useRef(false);
  useEffect(() => {
    if (initialDeepLinkFlownRef.current) return;
    if (initialParsedRoute.route !== 'explore' || !initialParsedRoute.locationId) {
      initialDeepLinkFlownRef.current = true;
      return;
    }
    const target = allLocations.find((l) => l.id === initialParsedRoute.locationId);
    if (target?.coordinates) {
      initialDeepLinkFlownRef.current = true;
      setFlyToTarget({ coord: target.coordinates, zoom: 17, nonce: Date.now() });
    }
  }, [initialParsedRoute, allLocations]);

  const selectedLocation = useMemo(
    () => allLocations.find((l) => l.id === selectedLocationId) ?? null,
    [allLocations, selectedLocationId]
  );

  const editingLocation = useMemo(
    () => (editingLocationId ? allLocations.find((l) => l.id === editingLocationId) ?? null : null),
    [allLocations, editingLocationId]
  );

  const allSpatialLayers = useMemo(
    () => [...osmLayers, ...workspace.importedLayers],
    [osmLayers, workspace.importedLayers]
  );

  // Directory filtered list
  const directoryLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const catSet = new Set(selectedCategories);
    const bookmarkSet = new Set(workspace.bookmarks);

    return allLocations
      .filter((loc) => {
        if (scope === 'mapped' && !loc.coordinates) return false;
        if (scope === 'unplaced' && loc.coordinates !== null) return false;
        if (scope === 'saved' && !bookmarkSet.has(loc.id)) return false;
        if (catSet.size > 0 && !catSet.has(loc.category)) return false;
        if (q) {
          const hay = [
            loc.name,
            loc.description,
            loc.unitOrDepartment ?? '',
            loc.campusZone ?? '',
            CATEGORY_META[loc.category].label,
            loc.facilities.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Put verified campus anchor first, then mapped before unplaced, then alphabetical
        if (campusAnchor && a.id === campusAnchor.id) return -1;
        if (campusAnchor && b.id === campusAnchor.id) return 1;
        if (Boolean(a.coordinates) !== Boolean(b.coordinates)) {
          return a.coordinates ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [allLocations, searchQuery, selectedCategories, scope, workspace.bookmarks, campusAnchor]);

  // Track how many custom markers belong to each imported layer
  const layerLocationCounts = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const loc of workspace.customLocations) {
      if (loc.sourceLayerId) {
        counts[loc.sourceLayerId] = (counts[loc.sourceLayerId] ?? 0) + 1;
      }
    }
    return counts;
  }, [workspace.customLocations]);

  // Map pins obey directory filters, layer group switches, AND imported layer visibility toggles
  const visibleMapLocations = useMemo(() => {
    const hiddenLayerIds = new Set(
      workspace.importedLayers.filter((l) => !l.visible).map((l) => l.id)
    );
    return directoryLocations.filter((loc) => {
      if (!loc.coordinates) return false;
      if (loc.sourceLayerId && hiddenLayerIds.has(loc.sourceLayerId)) return false;
      const group = CATEGORY_META[loc.category].layerGroup;
      return visibleLayerGroups[group];
    });
  }, [directoryLocations, visibleLayerGroups, workspace.importedLayers]);

  const handleCampusAnchorResolved = useCallback(
    (anchor: CampusLocation, extraPlaces: CampusLocation[]) => {
      setCampusAnchor(anchor);
      setGooglePlaces((prev) => {
        const existing = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const p of extraPlaces) {
          if (!existing.has(p.id)) merged.push(p);
        }
        return merged;
      });
    },
    []
  );

  const handlePlacesSearchResults = useCallback(
    (results: CampusLocation[]) => {
      if (results.length === 0) return;
      setGooglePlaces((prev) => {
        const byId: Record<string, CampusLocation> = {};
        for (const p of prev) byId[p.id] = p;
        for (const r of results) byId[r.id] = r;
        return Object.values(byId);
      });
      const first = results[0];
      if (first.coordinates) {
        setFlyToTarget({ coord: first.coordinates, zoom: 17, nonce: Date.now() });
        setSelectedLocationId(first.id);
        setDossierTab('overview');
        setDataStudioOpen(false);
      }
    },
    []
  );

  const handleSelectLocation = useCallback(
    (id: string) => {
      const target = allLocations.find((l) => l.id === id);
      if (!target) return;

      if (clickMode === 'pick_route_start' && target.coordinates) {
        setRouteState((prev) => ({
          ...prev,
          origin: { label: target.name, locationId: target.id, coordinates: target.coordinates! },
        }));
        setClickMode(routeState.destination ? 'inspect' : 'pick_route_end');
        return;
      }
      if (clickMode === 'pick_route_end' && target.coordinates) {
        setRouteState((prev) => ({
          ...prev,
          destination: { label: target.name, locationId: target.id, coordinates: target.coordinates! },
        }));
        setClickMode('inspect');
        return;
      }

      setSelectedLocationId(id);
      setDossierTab('overview');
      setDataStudioOpen(false);
      trackEvent('campus_location_viewed', {
        locationId: target.id,
        category: target.category,
        provenance: target.provenance,
      });
      if (window.innerWidth < 768) {
        setDirectoryOpen(false);
      }
      if (target.coordinates) {
        setFlyToTarget({ coord: target.coordinates, zoom: 17, nonce: Date.now() });
      }
    },
    [allLocations, clickMode, routeState.destination]
  );

  const handleMapClickCoord = useCallback(
    (coord: LatLng) => {
      if (clickMode === 'measure') {
        setMeasurePoints((prev) => [...prev, coord]);
        return;
      }
      if (clickMode === 'add_marker') {
        setPickedCoordForForm(coord);
        setClickMode('inspect');
        setDataStudioOpen(true);
        setDataStudioTab('markers');
        return;
      }
      if (clickMode === 'reposition_marker' && repositionTargetId) {
        setWorkspace((prev) => {
          const isCustom = prev.customLocations.some((l) => l.id === repositionTargetId);
          if (isCustom) {
            return {
              ...prev,
              customLocations: prev.customLocations.map((l) =>
                l.id === repositionTargetId
                  ? {
                      ...l,
                      coordinates: coord,
                      modifiedFromSource: l.sourceLayerId ? true : l.modifiedFromSource,
                      updatedAt: new Date().toISOString(),
                    }
                  : l
              ),
            };
          }
          return {
            ...prev,
            editedOverrides: {
              ...prev.editedOverrides,
              [repositionTargetId]: {
                ...(prev.editedOverrides[repositionTargetId] ?? {}),
                coordinates: coord,
                provenance: 'user_added',
                modifiedFromSource: true,
                updatedAt: new Date().toISOString(),
              },
            },
          };
        });
        setSelectedLocationId(repositionTargetId);
        setRepositionTargetId(null);
        setClickMode('inspect');
        notify('Location pin updated.', 'success');
        return;
      }
      if (clickMode === 'pick_route_start') {
        setRouteState((prev) => ({
          ...prev,
          origin: {
            label: `${coord.lat.toFixed(5)}, ${coord.lng.toFixed(5)}`,
            coordinates: coord,
          },
        }));
        setClickMode(routeState.destination ? 'inspect' : 'pick_route_end');
        return;
      }
      if (clickMode === 'pick_route_end') {
        setRouteState((prev) => ({
          ...prev,
          destination: {
            label: `${coord.lat.toFixed(5)}, ${coord.lng.toFixed(5)}`,
            coordinates: coord,
          },
        }));
        setClickMode('inspect');
        return;
      }
      if (clickMode === 'calibrate_sw' && workspace.overlay) {
        setWorkspace((prev) =>
          prev.overlay
            ? {
                ...prev,
                overlay: {
                  ...prev.overlay,
                  bounds: { ...prev.overlay.bounds, south: coord.lat, west: coord.lng },
                  calibratedAt: new Date().toISOString(),
                },
              }
            : prev
        );
        setClickMode('inspect');
        notify('South-West corner updated.', 'success');
        return;
      }
      if (clickMode === 'calibrate_ne' && workspace.overlay) {
        setWorkspace((prev) =>
          prev.overlay
            ? {
                ...prev,
                overlay: {
                  ...prev.overlay,
                  bounds: { ...prev.overlay.bounds, north: coord.lat, east: coord.lng },
                  calibratedAt: new Date().toISOString(),
                },
              }
            : prev
        );
        setClickMode('inspect');
        notify('North-East corner updated.', 'success');
      }
    },
    [clickMode, repositionTargetId, routeState.destination, workspace.overlay, notify]
  );

  const handleMoveUserMarker = useCallback(
    (id: string, coord: LatLng) => {
      setWorkspace((prev) => {
        const isCustom = prev.customLocations.some((l) => l.id === id);
        if (isCustom) {
          return {
            ...prev,
            customLocations: prev.customLocations.map((l) =>
              l.id === id
                ? {
                    ...l,
                    coordinates: coord,
                    modifiedFromSource: l.sourceLayerId ? true : l.modifiedFromSource,
                    updatedAt: new Date().toISOString(),
                  }
                : l
            ),
          };
        }
        return {
          ...prev,
          editedOverrides: {
            ...prev.editedOverrides,
            [id]: {
              ...(prev.editedOverrides[id] ?? {}),
              coordinates: coord,
              modifiedFromSource: true,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
      notify('Marker position saved.', 'success');
    },
    [notify]
  );

  const handleToggleBookmark = useCallback((id: string) => {
    setWorkspace((prev) => {
      const exists = prev.bookmarks.includes(id);
      trackEvent('place_saved', {
        itemType: 'location',
        itemId: id,
        saved: !exists,
      });
      return {
        ...prev,
        bookmarks: exists ? prev.bookmarks.filter((b) => b !== id) : [...prev.bookmarks, id],
      };
    });
  }, []);

  const handleSaveLocation = useCallback(
    (loc: CampusLocation, isEdit: boolean) => {
      setWorkspace((prev) => {
        if (!isEdit) {
          return { ...prev, customLocations: [loc, ...prev.customLocations] };
        }
        const isCustom = prev.customLocations.some((l) => l.id === loc.id);
        if (isCustom) {
          return {
            ...prev,
            customLocations: prev.customLocations.map((l) => (l.id === loc.id ? loc : l)),
          };
        }
        return {
          ...prev,
          editedOverrides: {
            ...prev.editedOverrides,
            [loc.id]: loc,
          },
        };
      });
      setEditingLocationId(null);
      setSelectedLocationId(loc.id);
      if (loc.coordinates) {
        setFlyToTarget({ coord: loc.coordinates, zoom: 17, nonce: Date.now() });
      }
      notify(isEdit ? 'Location updated.' : `"${loc.name}" added to the atlas.`, 'success');
    },
    [notify]
  );

  const handleDeleteLocation = useCallback(
    (loc: CampusLocation) => {
      setWorkspace((prev) => {
        const nextOverrides = { ...prev.editedOverrides };
        delete nextOverrides[loc.id];
        return {
          ...prev,
          customLocations: prev.customLocations.filter((l) => l.id !== loc.id),
          editedOverrides: nextOverrides,
          deletedLocationIds: prev.deletedLocationIds.includes(loc.id)
            ? prev.deletedLocationIds
            : [...prev.deletedLocationIds, loc.id],
          bookmarks: prev.bookmarks.filter((b) => b !== loc.id),
        };
      });
      if (selectedLocationId === loc.id) setSelectedLocationId(null);
      notify(`Removed "${loc.name}".`, 'info');
    },
    [selectedLocationId, notify]
  );

  const handleToggleLayerGroup = useCallback((group: LayerGroup) => {
    setVisibleLayerGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  }, []);

  const handleToggleSpatialLayer = useCallback((layerId: string) => {
    setOsmLayers((prev) => {
      if (prev.some((l) => l.id === layerId)) {
        return prev.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l));
      }
      return prev;
    });
    setWorkspace((prev) => ({
      ...prev,
      importedLayers: prev.importedLayers.map((l) =>
        l.id === layerId ? { ...l, visible: !l.visible } : l
      ),
    }));
  }, []);

  const handleAddImportedLayer = useCallback(
    (layer: SpatialLayer, locations: CampusLocation[], summary: string) => {
      setWorkspace((prev) => ({
        ...prev,
        importedLayers: [layer, ...prev.importedLayers],
        customLocations: [...locations, ...prev.customLocations],
      }));
      const firstCoord = locations.find((l) => l.coordinates)?.coordinates;
      if (firstCoord) {
        setFlyToTarget({ coord: firstCoord, zoom: 16, nonce: Date.now() });
      }
      notify(summary, 'success');
    },
    [notify]
  );

  const handleRemoveImportedLayer = useCallback(
    (layerId: string) => {
      const removedIds = new Set(
        workspace.customLocations
          .filter((l) => l.sourceLayerId === layerId)
          .map((l) => l.id)
      );
      setWorkspace((prev) => {
        const nextOverrides = { ...prev.editedOverrides };
        removedIds.forEach((id) => delete nextOverrides[id]);
        return {
          ...prev,
          importedLayers: prev.importedLayers.filter((l) => l.id !== layerId),
          customLocations: prev.customLocations.filter((l) => l.sourceLayerId !== layerId),
          editedOverrides: nextOverrides,
          bookmarks: prev.bookmarks.filter((id) => !removedIds.has(id)),
        };
      });
      if (selectedLocationId && removedIds.has(selectedLocationId)) {
        setSelectedLocationId(null);
      }
      notify(
        removedIds.size > 0
          ? `Layer removed along with ${removedIds.size} linked marker(s).`
          : 'Imported layer removed.',
        'info'
      );
    },
    [workspace.customLocations, selectedLocationId, notify]
  );

  const handleUpdateOverlayBounds = useCallback((bounds: GeoreferencedOverlay['bounds']) => {
    setWorkspace((prev) =>
      prev.overlay
        ? {
            ...prev,
            overlay: { ...prev.overlay, bounds, calibratedAt: new Date().toISOString() },
          }
        : prev
    );
  }, []);

  const handleRouteSummary = useCallback(
    (update: {
      distanceMeters: number | null;
      durationMillis: number | null;
      loading: boolean;
      error: string | null;
    }) => {
      setRouteState((prev) => ({ ...prev, ...update }));
    },
    []
  );

  const handleGenerateProfile = useCallback(
    async (loc: CampusLocation) => {
      setProfileLoadingId(loc.id);
      setProfileErrorsById((prev) => {
        const next = { ...prev };
        delete next[loc.id];
        return next;
      });

      const nearby = loc.coordinates
        ? allLocations
            .filter((o) => o.id !== loc.id && o.coordinates !== null)
            .map((o) => ({
              name: o.name,
              category: CATEGORY_META[o.category].shortLabel,
              distanceMeters: haversineDistanceMeters(loc.coordinates!, o.coordinates!),
            }))
            .sort((a, b) => a.distanceMeters - b.distanceMeters)
            .slice(0, 8)
        : [];

      try {
        const res = await fetch('/api/gemini/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'profile',
            location: {
              ...loc,
              categoryLabel: CATEGORY_META[loc.category].label,
              provenanceLabel: PROVENANCE_META[loc.provenance].label,
            },
            nearby,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to generate campus profile.');
        setProfilesById((prev) => ({
          ...prev,
          [loc.id]: { ...(data.profile as GeminiProfile), generatedAt: data.generatedAt },
        }));
      } catch (err) {
        setProfileErrorsById((prev) => ({
          ...prev,
          [loc.id]: err instanceof Error ? err.message : 'Unable to generate profile.',
        }));
      } finally {
        setProfileLoadingId(null);
      }
    },
    [allLocations]
  );

  const handleAskFollowUp = useCallback(
    async (loc: CampusLocation, question: string) => {
      setFollowUpLoadingId(loc.id);
      const nearby = loc.coordinates
        ? allLocations
            .filter((o) => o.id !== loc.id && o.coordinates !== null)
            .map((o) => ({
              name: o.name,
              category: CATEGORY_META[o.category].shortLabel,
              distanceMeters: haversineDistanceMeters(loc.coordinates!, o.coordinates!),
            }))
            .sort((a, b) => a.distanceMeters - b.distanceMeters)
            .slice(0, 8)
        : [];

      try {
        const res = await fetch('/api/gemini/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'followup',
            location: {
              ...loc,
              categoryLabel: CATEGORY_META[loc.category].label,
              provenanceLabel: PROVENANCE_META[loc.provenance].label,
            },
            nearby,
            question,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not answer question.');
        setFollowUpsById((prev) => ({
          ...prev,
          [loc.id]: [
            ...(prev[loc.id] ?? []),
            { question, answer: String(data.answer ?? ''), createdAt: new Date().toISOString() },
          ],
        }));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Follow-up request failed.', 'error');
      } finally {
        setFollowUpLoadingId(null);
      }
    },
    [allLocations, notify]
  );

  const handleExportJson = useCallback(() => {
    downloadJsonFile('knust-obuasi-atlas-backup.json', {
      ...workspace,
      exportedAt: new Date().toISOString(),
    });
    notify('Exported atlas workspace backup (JSON).', 'success');
  }, [workspace, notify]);

  const handleImportJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as unknown;
        const validation = validateBackupPayload(parsed);
        setPendingBackup(validation);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Invalid backup JSON file.', 'error');
      }
    },
    [notify]
  );

  const handleConfirmBackupRestore = useCallback(
    async (mode: 'merge' | 'replace') => {
      if (!pendingBackup?.valid || !pendingBackup.snapshot) return;
      const next =
        mode === 'merge'
          ? mergeWorkspaces(workspace, pendingBackup.snapshot)
          : pendingBackup.snapshot;
      setWorkspace(next);
      setPendingBackup(null);
      if (mode === 'replace') {
        setSelectedLocationId(null);
        setCalibrationActive(false);
      }
      const saveRes = await persistWorkspace(next);
      if (saveRes.ok) {
        notify(
          mode === 'merge'
            ? 'Merged backup into current workspace.'
            : 'Replaced workspace from backup.',
          'success'
        );
      } else {
        notify(`Loaded backup in memory, but save failed: ${saveRes.error ?? 'storage error'}`, 'error');
      }
    },
    [pendingBackup, workspace, persistWorkspace, notify]
  );

  const handleExportCsv = useCallback(() => {
    downloadLocationsCsv('knust-obuasi-locations.csv', allLocations);
    notify('Exported campus directory locations (CSV).', 'success');
  }, [allLocations, notify]);

  const handleResetWorkspace = useCallback(async () => {
    await clearWorkspaceStorage();
    setWorkspace(createEmptyWorkspace());
    setPersistenceError(null);
    setSelectedLocationId(null);
    setCalibrationActive(false);
    notify('Local workspace cleared.', 'info');
  }, [notify]);

  // Hostel CRUD & shortlist/compare handlers
  const handleSaveHostel = useCallback(
    (hostel: HostelListing) => {
      setWorkspace((prev) => {
        const current = prev.hostels ?? [];
        const exists = current.some((h) => h.id === hostel.id);
        const isBaseline = BASELINE_HOSTEL_LEADS.some((b) => b.id === hostel.id);
        const nextDeleted = (prev.deletedHostelIds ?? []).filter((id) => id !== hostel.id);
        if (isBaseline && !exists) {
          return {
            ...prev,
            deletedHostelIds: nextDeleted,
            hostelOverrides: { ...(prev.hostelOverrides ?? {}), [hostel.id]: hostel },
          };
        }
        return {
          ...prev,
          deletedHostelIds: nextDeleted,
          hostels: exists
            ? current.map((h) => (h.id === hostel.id ? hostel : h))
            : [hostel, ...current],
        };
      });
      notify(`Saved hostel "${hostel.name}".`, 'success');
    },
    [notify]
  );

  const handleDeleteHostel = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const nextOverrides = { ...(prev.hostelOverrides ?? {}) };
        delete nextOverrides[id];
        return {
          ...prev,
          hostels: (prev.hostels ?? []).filter((h) => h.id !== id),
          hostelOverrides: nextOverrides,
          deletedHostelIds: (prev.deletedHostelIds ?? []).includes(id)
            ? prev.deletedHostelIds
            : [...(prev.deletedHostelIds ?? []), id],
          hostelShortlist: (prev.hostelShortlist ?? []).filter((x) => x !== id),
          hostelCompareIds: (prev.hostelCompareIds ?? []).filter((x) => x !== id),
        };
      });
      notify('Removed hostel listing.', 'info');
    },
    [notify]
  );

  const handleImportHostels = useCallback(
    (imported: HostelListing[]) => {
      setWorkspace((prev) => {
        const byId = new Map<string, HostelListing>();
        (prev.hostels ?? []).forEach((h) => byId.set(h.id, h));
        imported.forEach((h) => byId.set(h.id, h));
        const importedIds = new Set(imported.map((h) => h.id));
        return {
          ...prev,
          hostels: Array.from(byId.values()),
          deletedHostelIds: (prev.deletedHostelIds ?? []).filter((id) => !importedIds.has(id)),
        };
      });
      notify(`Imported ${imported.length} hostel listing(s).`, 'success');
    },
    [notify]
  );

  const handleToggleHostelShortlist = useCallback((id: string) => {
    setWorkspace((prev) => {
      const current = prev.hostelShortlist ?? [];
      const exists = current.includes(id);
      trackEvent('place_saved', {
        itemType: 'hostel',
        itemId: id,
        saved: !exists,
      });
      return {
        ...prev,
        hostelShortlist: exists ? current.filter((x) => x !== id) : [...current, id],
      };
    });
  }, []);

  const handleToggleHostelCompare = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const current = prev.hostelCompareIds ?? [];
        if (current.includes(id)) {
          return { ...prev, hostelCompareIds: current.filter((x) => x !== id) };
        }
        if (current.length >= 3) {
          notify('You can compare up to 3 hostels at a time.', 'info');
          return prev;
        }
        return { ...prev, hostelCompareIds: [...current, id] };
      });
    },
    [notify]
  );

  const handleClearHostelCompare = useCallback(() => {
    setWorkspace((prev) => ({ ...prev, hostelCompareIds: [] }));
  }, []);

  const handleChangeBasemap = useCallback((mode: BasemapMode) => {
    setBasemapMode(mode);
    setWorkspace((prev) => ({
      ...prev,
      preferences: {
        preferredHostelView: prev.preferences?.preferredHostelView ?? 'list',
        defaultBasemap: mode,
        osmSearchRadiusMeters:
          prev.preferences?.osmSearchRadiusMeters ??
          DEFAULT_STUDENT_PREFERENCES.osmSearchRadiusMeters,
      },
    }));
  }, []);

  const handleChangeHostelViewMode = useCallback((mode: 'list' | 'map') => {
    setHostelViewMode(mode);
    setWorkspace((prev) => ({
      ...prev,
      preferences: {
        preferredHostelView: mode,
        defaultBasemap: prev.preferences?.defaultBasemap ?? 'atlas',
        osmSearchRadiusMeters:
          prev.preferences?.osmSearchRadiusMeters ??
          DEFAULT_STUDENT_PREFERENCES.osmSearchRadiusMeters,
      },
    }));
  }, []);

  // Navigation helper syncing shareable URL hash for student/maintainer transitions
  const navigateTo = useCallback(
    (
      route: StudentRoute,
      options?: {
        searchQuery?: string;
        category?: CampusCategory;
        locationId?: string;
        hostelId?: string;
        feedbackContext?: string;
      }
    ) => {
      setActiveRoute(route);
      setToolsMenuOpen(false);
      if (typeof window !== 'undefined') {
        const hash = buildHashRoute(route, {
          locationId: options?.locationId,
          hostelId: options?.hostelId,
          searchQuery: options?.searchQuery,
          feedbackContext: options?.feedbackContext,
        });
        window.history.replaceState(null, '', hash);
      }
      if (route === 'manage') {
        setDataStudioOpen(true);
      } else {
        setDataStudioOpen(false);
        setCalibrationActive(false);
      }
      if (route === 'feedback') {
        setFeedbackContext(options?.feedbackContext ?? null);
      }
      if (route === 'essentials' && options?.searchQuery !== undefined) {
        setEssentialsInitialSearch(options.searchQuery);
      }
      if (route === 'hostels') {
        if (options?.searchQuery !== undefined) setHostelInitialSearch(options.searchQuery);
        if (options?.hostelId) setHostelInitialSelectedId(options.hostelId);
      }
      if (route === 'explore') {
        if (options?.searchQuery !== undefined) setSearchQuery(options.searchQuery);
        if (options?.category) setSelectedCategories([options.category]);
        if (options?.locationId) {
          setSelectedLocationId(options.locationId);
          setDossierTab('overview');
          const target = allLocations.find((l) => l.id === options.locationId);
          if (target?.coordinates) {
            setFlyToTarget({ coord: target.coordinates, zoom: 17, nonce: Date.now() });
          }
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setDirectoryOpen(false);
          }
        }
      }
    },
    [allLocations]
  );

  const handleOpenExternalPoiOnMap = useCallback(
    (loc: CampusLocation) => {
      setGooglePlaces((prev) => {
        if (prev.some((p) => p.id === loc.id)) return prev;
        return [...prev, loc];
      });
      setActiveRoute('explore');
      setDataStudioOpen(false);
      setSelectedLocationId(loc.id);
      setDossierTab('overview');
      if (loc.coordinates) {
        setFlyToTarget({ coord: loc.coordinates, zoom: 17, nonce: Date.now() });
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setDirectoryOpen(false);
      }
    },
    []
  );

  const handleRequestRouteToHostel = useCallback(
    (hostel: HostelListing, travelMode: 'WALKING' | 'DRIVING') => {
      if (!hostel.coordinates) return;
      const origin = campusAnchor?.coordinates
        ? {
            label: campusAnchor.name,
            locationId: campusAnchor.id,
            coordinates: campusAnchor.coordinates,
          }
        : null;
      setRouteState((prev) => ({
        ...prev,
        origin,
        destination: {
          label: hostel.name,
          locationId: hostel.id,
          coordinates: hostel.coordinates!,
        },
        travelMode,
        error: null,
        retryNonce: prev.retryNonce + 1,
      }));
      setActiveRoute('explore');
      setDataStudioOpen(false);
      setFlyToTarget({ coord: hostel.coordinates, zoom: 15, nonce: Date.now() });
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setDirectoryOpen(false);
      }
      if (!origin) {
        setClickMode('pick_route_start');
        notify('Select a starting point on the map.', 'info');
      } else {
        notify(`Planning ${travelMode === 'WALKING' ? 'walking' : 'driving'} route to ${hostel.name}.`, 'info');
      }
    },
    [campusAnchor, notify]
  );

  const handleGuideAction = useCallback(
    (action: GuideLinkAction) => {
      navigateTo(action.route, {
        searchQuery: action.searchQuery,
        category: action.category,
        locationId: action.locationId,
      });
    },
    [navigateTo]
  );

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="GH">
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#FAF9F6]">
        {/* Demo Key Quota Exceeded Banner */}
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Top Single-Row Bar (3-Zone Header Contract: Wordmark · 5 Student Nav Links · 1 Action Zone) */}
        <header className="h-12 md:h-14 px-3.5 md:px-5 bg-[#FAF9F6] border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0 z-30">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('home');
            }}
            className="text-[15px] md:text-[17px] font-extrabold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            KNUST Obuasi <span className="hidden sm:inline">Student Map</span>
            <span className="sm:hidden">Map</span>
          </a>

          {/* Zone 2: Primary Student Navigation (Desktop — 5 clean links, zero Data Studio clutter) */}
          <nav
            aria-label="Primary student navigation"
            className="hidden md:flex items-center gap-1 lg:gap-1.5"
          >
            {([
              ['home', 'Home'],
              ['explore', 'Explore'],
              ['hostels', 'Hostels'],
              ['saved', 'Saved'],
              ['guide', 'Campus Guide'],
            ] as Array<[StudentRoute, string]>).map(([route, label]) => {
              const active = activeRoute === route;
              return (
                <button
                  key={route}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigateTo(route)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E9F2EC] text-[#14532D]'
                      : 'text-[#56635E] hover:text-[#1C2421] hover:bg-[#F2F0EA]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single contextual action area */}
          <div className="flex items-center gap-1.5 shrink-0">
            {activeRoute === 'explore' || activeRoute === 'manage' ? (
              <>
                <button
                  type="button"
                  aria-expanded={directoryOpen}
                  onClick={() => {
                    setDirectoryOpen((o) => {
                      const next = !o;
                      if (next && window.innerWidth < 768) {
                        setDataStudioOpen(false);
                      }
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    directoryOpen
                      ? 'bg-[#E9F2EC] border-[#BBD6C3] text-[#14532D]'
                      : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Directory</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={toolsMenuOpen}
                    onClick={() => setToolsMenuOpen((o) => !o)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      toolsMenuOpen || clickMode !== 'inspect'
                        ? 'bg-[#E6F4F2] border-[#B5DBD6] text-[#0F766E]'
                        : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Tools</span>
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>

                  {toolsMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-52 bg-white border border-[#E2DFD7] rounded-xl shadow-lg py-1.5 z-50 text-[12.5px]">
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setClickMode('pick_route_start');
                          notify('Select a start location on the map or directory.', 'info');
                        }}
                        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-[#1C2421] hover:bg-[#F2F0EA] cursor-pointer"
                      >
                        <Navigation className="w-4 h-4 text-[#0F766E]" />
                        <span>Route Planner</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setClickMode('measure');
                          setMeasurePoints([]);
                          notify('Click points on the map to measure distance.', 'info');
                        }}
                        className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-[#1C2421] hover:bg-[#F2F0EA] cursor-pointer"
                      >
                        <Ruler className="w-4 h-4 text-[#B48A3E]" />
                        <span>Measure Distance</span>
                      </button>
                      {activeRoute === 'manage' && (
                        <button
                          type="button"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            setEditingLocationId(null);
                            setClickMode('add_marker');
                            notify('Click the map to place a custom campus marker.', 'info');
                          }}
                          className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-[#1C2421] hover:bg-[#F2F0EA] cursor-pointer"
                        >
                          <MapPinPlus className="w-4 h-4 text-[#14532D]" />
                          <span>Add Custom Marker</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {activeRoute === 'manage' && (
                  <button
                    type="button"
                    aria-expanded={dataStudioOpen}
                    onClick={() => {
                      setDataStudioOpen((o) => {
                        const next = !o;
                        if (next) {
                          setSelectedLocationId(null);
                          setToolsMenuOpen(false);
                          if (window.innerWidth < 768) {
                            setDirectoryOpen(false);
                          }
                        }
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold bg-[#14532D] text-[#FAF9F6] hover:bg-[#0F4223] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Data Studio</span>
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo(activeRoute === 'essentials' ? 'explore' : 'essentials')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[#14532D] text-[#FAF9F6] hover:bg-[#0F4223] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeRoute === 'essentials' ? (
                  <>
                    <Compass className="w-3.5 h-3.5" />
                    <span>Explore Map</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Essentials</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Maintainer Workspace separation banner (clear non-auth disclaimer) */}
        {activeRoute === 'manage' && (
          <div className="bg-[#F2F0EA] border-b border-[#E2DFD7] px-4 py-1.5 text-[11.5px] text-[#56635E] flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
            <span>
              <strong className="text-[#1C2421]">Maintainer Workspace</strong> — Local workflow separation only (not security authentication). Changes save in this browser.
            </span>
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="font-semibold text-[#14532D] hover:underline cursor-pointer whitespace-nowrap"
            >
              Return to Student View
            </button>
          </div>
        )}

        {/* Explicit storage failure banner (never falsely confirm failed saves) */}
        {persistenceError && (
          <div
            role="alert"
            className="bg-[#FAECEC] border-b border-[#E6C5C5] text-[#9E2A2B] px-4 py-2 text-xs flex items-center justify-center gap-3 shrink-0 z-40"
          >
            <span>Local save failed: {persistenceError}</span>
            <button
              type="button"
              onClick={() => void persistWorkspace(workspace)}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Retry save
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Export JSON
            </button>
          </div>
        )}

        {/* Active Experience View */}
        <main className="relative flex-1 flex overflow-hidden min-h-0">
          {activeRoute === 'home' && (
            <HomeView
              campusAnchor={campusAnchor}
              locations={allLocations}
              hostels={allHostels}
              bookmarks={workspace.bookmarks}
              hostelShortlist={hostelShortlist}
              onNavigate={(route, options) => navigateTo(route, options)}
              onSearchGooglePlaces={(q) => {
                trackEvent('search_submitted', { surface: 'home_places', queryLength: q.trim().length });
                setActiveRoute('explore');
                setPlacesSearchTrigger({ query: q, nonce: Date.now() });
              }}
            />
          )}

          {activeRoute === 'hostels' && (
            <HostelFinderView
              campusAnchor={campusAnchor}
              hostels={allHostels}
              osmHostelLeads={osmHostelLeads}
              osmHostelLeadsLoading={osmHostelLeadsLoading}
              osmHostelLeadsError={osmHostelLeadsError}
              osmHostelLeadsStale={osmHostelLeadsStale}
              onLoadOsmHostelLeads={() => void fetchOsmHostelLeads(true)}
              shortlistIds={hostelShortlist}
              compareIds={hostelCompareIds}
              onToggleShortlist={handleToggleHostelShortlist}
              onToggleCompare={handleToggleHostelCompare}
              onClearCompare={handleClearHostelCompare}
              viewMode={hostelViewMode}
              onChangeViewMode={handleChangeHostelViewMode}
              initialSearchQuery={hostelInitialSearch}
              initialSelectedHostelId={hostelInitialSelectedId}
              onClearInitialSelection={() => setHostelInitialSelectedId(null)}
              onRequestRouteToHostel={handleRequestRouteToHostel}
              onOpenLeadOnMap={handleOpenExternalPoiOnMap}
              basemapMode={basemapMode}
              onChangeBasemap={handleChangeBasemap}
              routeState={routeState}
              onRouteSummary={handleRouteSummary}
              onNotify={notify}
              onReportHostel={(hostel) =>
                navigateTo('feedback', {
                  feedbackContext: `Hostel listing: ${hostel.name} (${hostel.id})`,
                })
              }
            />
          )}

          {activeRoute === 'essentials' && (
            <EssentialsView
              campusAnchor={campusAnchor}
              locations={allLocations}
              osmEssentials={osmEssentials}
              osmEssentialsLoading={osmEssentialsLoading}
              osmEssentialsError={osmEssentialsError}
              osmEssentialsStale={osmEssentialsStale}
              bookmarks={workspace.bookmarks}
              initialSearchQuery={essentialsInitialSearch}
              onRefreshEssentials={() => void fetchOsmEssentials(true)}
              onToggleBookmark={handleToggleBookmark}
              onOpenOnMap={handleOpenExternalPoiOnMap}
              onSearchGooglePlaces={(q) => {
                trackEvent('search_submitted', { surface: 'essentials_places', queryLength: q.trim().length });
                setActiveRoute('explore');
                setPlacesSearchTrigger({ query: q, nonce: Date.now() });
              }}
              onSuggestMissing={(ctx) => navigateTo('feedback', { feedbackContext: ctx })}
            />
          )}

          {activeRoute === 'saved' && (
            <SavedView
              campusAnchor={campusAnchor}
              allLocations={Array.from(
                new Map(
                  [...allLocations, ...osmEssentials, ...osmHostelLeads].map((loc) => [loc.id, loc])
                ).values()
              )}
              bookmarks={workspace.bookmarks}
              hostels={allHostels}
              hostelShortlist={hostelShortlist}
              hostelCompareIds={hostelCompareIds}
              onToggleBookmark={handleToggleBookmark}
              onToggleHostelShortlist={handleToggleHostelShortlist}
              onToggleCompare={handleToggleHostelCompare}
              onOpenLocation={(id) => {
                const external =
                  osmEssentials.find((l) => l.id === id) ??
                  osmHostelLeads.find((l) => l.id === id);
                if (external && !allLocations.some((l) => l.id === id)) {
                  handleOpenExternalPoiOnMap(external);
                } else {
                  navigateTo('explore', { locationId: id });
                }
              }}
              onOpenHostel={(id) => navigateTo('hostels', { hostelId: id })}
              onNavigate={(route) => navigateTo(route)}
              onExportBackup={handleExportJson}
              onImportBackup={(file) => void handleImportJsonFile(file)}
            />
          )}

          {activeRoute === 'guide' && <CampusGuideView onAction={handleGuideAction} />}

          {activeRoute === 'desk' && <StudentDeskView onNavigate={navigateTo} />}

          {activeRoute === 'feedback' && (
            <FeedbackView
              contextLabel={feedbackContext}
              onClearContext={() => setFeedbackContext(null)}
              onNotify={notify}
            />
          )}

          {(activeRoute === 'explore' || activeRoute === 'manage') && (
            <>
              {/* Left Directory Rail */}
              <DirectoryRail
                open={directoryOpen}
                onClose={() => setDirectoryOpen(false)}
                locations={directoryLocations}
                allLocationsCount={allLocations.length}
                selectedLocationId={selectedLocationId}
                referenceLocation={selectedLocation ?? campusAnchor}
                bookmarks={workspace.bookmarks}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onSearchGooglePlaces={(q) => {
                  trackEvent('search_submitted', { surface: 'explore_places', queryLength: q.trim().length });
                  setPlacesSearchTrigger({ query: q, nonce: Date.now() });
                }}
                selectedCategories={selectedCategories}
                onToggleCategory={(cat) =>
                  setSelectedCategories((prev) =>
                    prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                  )
                }
                onClearCategories={() => setSelectedCategories([])}
                scope={scope}
                onChangeScope={setScope}
                onSelectLocation={handleSelectLocation}
                onToggleBookmark={handleToggleBookmark}
                onStartPlaceUnplaced={(id) => {
                  setRepositionTargetId(id);
                  setClickMode('reposition_marker');
                  if (window.innerWidth < 768) setDirectoryOpen(false);
                  notify('Click the map to place this verified location.', 'info');
                }}
                osmLoading={osmLoading}
                osmError={osmError}
                osmFeatureCount={osmFeatureCount}
                osmStaleFallback={osmStaleFallback}
                onRetryOsm={() =>
                  fetchOsmCampusData(campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED, true)
                }
                showMaintainerActions={activeRoute === 'manage'}
              />

              {/* Central Full-Bleed Map Viewport */}
              <div className="relative flex-1 h-full min-w-0">
                <AtlasMap
                  locations={visibleMapLocations}
                  selectedLocationId={selectedLocationId}
                  bookmarks={workspace.bookmarks}
                  spatialLayers={allSpatialLayers}
                  visibleLayerGroups={visibleLayerGroups}
                  onToggleLayerGroup={handleToggleLayerGroup}
                  onToggleSpatialLayer={handleToggleSpatialLayer}
                  basemapMode={basemapMode}
                  onChangeBasemap={handleChangeBasemap}
                  campusAnchor={campusAnchor}
                  onCampusAnchorResolved={handleCampusAnchorResolved}
                  onSelectLocation={handleSelectLocation}
                  onMapClickCoord={handleMapClickCoord}
                  onMoveUserMarker={handleMoveUserMarker}
                  clickMode={clickMode}
                  routeState={routeState}
                  onRouteSummary={handleRouteSummary}
                  measurePoints={measurePoints}
                  nearbyRadiusMeters={nearbyRadiusMeters}
                  overlay={workspace.overlay}
                  calibrationActive={calibrationActive}
                  onUpdateOverlayBounds={handleUpdateOverlayBounds}
                  flyToTarget={flyToTarget}
                  placesSearchTrigger={placesSearchTrigger}
                  onPlacesSearchResults={handlePlacesSearchResults}
                  onNotify={notify}
                />

                <SpatialToolsBar
                  clickMode={clickMode}
                  onSetClickMode={(mode) => {
                    setClickMode(mode);
                    if (mode === 'inspect') setRepositionTargetId(null);
                  }}
                  routeState={routeState}
                  onToggleTravelMode={(travelMode) =>
                    setRouteState((prev) => ({ ...prev, travelMode }))
                  }
                  onClearRoute={() =>
                    setRouteState({
                      origin: null,
                      destination: null,
                      travelMode: routeState.travelMode,
                      distanceMeters: null,
                      durationMillis: null,
                      loading: false,
                      error: null,
                      retryNonce: 0,
                    })
                  }
                  onSwapRouteEndpoints={() =>
                    setRouteState((prev) => ({
                      ...prev,
                      origin: prev.destination,
                      destination: prev.origin,
                    }))
                  }
                  onRetryRoute={() =>
                    setRouteState((prev) => ({
                      ...prev,
                      error: null,
                      retryNonce: prev.retryNonce + 1,
                    }))
                  }
                  measurePoints={measurePoints}
                  onUndoMeasurePoint={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                  onClearMeasure={() => setMeasurePoints([])}
                />
              </div>

              {/* Right Contextual Location Dossier */}
              {!dataStudioOpen && selectedLocation && (
                <LocationDossier
                  location={selectedLocation}
                  allLocations={allLocations}
                  campusAnchor={campusAnchor}
                  activeTab={dossierTab}
                  onChangeTab={setDossierTab}
                  isBookmarked={workspace.bookmarks.includes(selectedLocation.id)}
                  onToggleBookmark={() => handleToggleBookmark(selectedLocation.id)}
                  onClose={() => {
                    setSelectedLocationId(null);
                    setNearbyRadiusMeters(null);
                  }}
                  onSelectNearby={handleSelectLocation}
                  onRouteFrom={(loc) => {
                    if (!loc.coordinates) return;
                    setRouteState((prev) => ({
                      ...prev,
                      origin: { label: loc.name, locationId: loc.id, coordinates: loc.coordinates! },
                    }));
                    if (!routeState.destination) {
                      setClickMode('pick_route_end');
                      notify('Now pick a destination on the map or directory.', 'info');
                    }
                  }}
                  onRouteTo={(loc) => {
                    if (!loc.coordinates) return;
                    const fallbackOrigin =
                      !routeState.origin && campusAnchor?.coordinates && campusAnchor.id !== loc.id
                        ? {
                            label: campusAnchor.name,
                            locationId: campusAnchor.id,
                            coordinates: campusAnchor.coordinates,
                          }
                        : routeState.origin;
                    setRouteState((prev) => ({
                      ...prev,
                      origin: fallbackOrigin,
                      destination: { label: loc.name, locationId: loc.id, coordinates: loc.coordinates! },
                    }));
                    if (!fallbackOrigin) {
                      setClickMode('pick_route_start');
                      notify('Now select a starting point.', 'info');
                    }
                  }}
                  onMeasureFrom={(loc) => {
                    if (!loc.coordinates) return;
                    setClickMode('measure');
                    setMeasurePoints([loc.coordinates]);
                    notify('Click another point on the map to measure distance.', 'info');
                  }}
                  onSetNearbyRadius={setNearbyRadiusMeters}
                  nearbyRadiusMeters={nearbyRadiusMeters}
                  onEditLocation={(loc) => {
                    setEditingLocationId(loc.id);
                    setDataStudioOpen(true);
                    setDataStudioTab('markers');
                  }}
                  onRepositionLocation={(loc) => {
                    setRepositionTargetId(loc.id);
                    setClickMode('reposition_marker');
                    if (window.innerWidth < 768) setSelectedLocationId(null);
                    notify('Click the map to place this location pin.', 'info');
                  }}
                  onDeleteLocation={handleDeleteLocation}
                  profile={profilesById[selectedLocation.id] ?? null}
                  profileLoading={profileLoadingId === selectedLocation.id}
                  profileError={profileErrorsById[selectedLocation.id] ?? null}
                  onGenerateProfile={() => handleGenerateProfile(selectedLocation)}
                  followUps={followUpsById[selectedLocation.id] ?? []}
                  followUpLoading={followUpLoadingId === selectedLocation.id}
                  onAskFollowUp={(q) => handleAskFollowUp(selectedLocation, q)}
                  showMaintainerActions={activeRoute === 'manage'}
                  onShareLocation={(loc) => {
                    const url = buildShareableUrl('explore', { locationId: loc.id });
                    trackEvent('place_shared', {
                      itemType: 'location',
                      itemId: loc.id,
                      channel: 'link',
                    });
                    void shareStudentLink({
                      title: `${loc.name} — KNUST Obuasi Student Map`,
                      text: `View ${loc.name} on the KNUST Obuasi Student Map`,
                      url,
                    }).then((res) => {
                      if (res === 'clipboard') notify('Direct link copied to clipboard.', 'success');
                      else if (res === 'failed') notify('Could not copy link automatically.', 'info');
                    });
                  }}
                  onReportLocation={(loc) =>
                    navigateTo('feedback', {
                      feedbackContext: `Map location: ${loc.name} (${loc.id})`,
                    })
                  }
                />
              )}

              {/* Collapsible Data Studio Drawer (Maintainer Workspace only) */}
              {activeRoute === 'manage' && (
                <DataStudioDrawer
                  open={dataStudioOpen}
                  onClose={() => {
                    setDataStudioOpen(false);
                    setCalibrationActive(false);
                  }}
                  activeTab={dataStudioTab}
                  onChangeTab={setDataStudioTab}
                  editingLocation={editingLocation}
                  pickedCoord={pickedCoordForForm}
                  onConsumePickedCoord={() => setPickedCoordForForm(null)}
                  onStartPickMarkerCoord={() => {
                    setClickMode('add_marker');
                    notify('Click anywhere on the map to capture coordinates.', 'info');
                  }}
                  onSaveLocation={handleSaveLocation}
                  onClearEditing={() => setEditingLocationId(null)}
                  importedLayers={workspace.importedLayers}
                  layerLocationCounts={layerLocationCounts}
                  onAddImportedLayer={handleAddImportedLayer}
                  onToggleLayer={handleToggleSpatialLayer}
                  onRemoveLayer={handleRemoveImportedLayer}
                  overlay={workspace.overlay}
                  onSetOverlay={(ov) => setWorkspace((prev) => ({ ...prev, overlay: ov }))}
                  calibrationActive={calibrationActive}
                  onToggleCalibrationActive={setCalibrationActive}
                  onStartPickCorner={(corner) => {
                    setClickMode(corner === 'sw' ? 'calibrate_sw' : 'calibrate_ne');
                    notify(
                      corner === 'sw'
                        ? 'Click the map to set the South-West corner.'
                        : 'Click the map to set the North-East corner.',
                      'info'
                    );
                  }}
                  campusAnchorCoord={campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED}
                  clickMode={clickMode}
                  osmLoading={osmLoading}
                  osmFeatureCount={osmFeatureCount}
                  osmLastSynced={osmLastSynced}
                  osmStaleFallback={osmStaleFallback}
                  onSyncOsm={() =>
                    fetchOsmCampusData(campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED, true)
                  }
                  storageBackend={storageBackend}
                  persistenceError={persistenceError}
                  onRetryPersist={() => void persistWorkspace(workspace)}
                  onExportJson={handleExportJson}
                  onImportJsonFile={handleImportJsonFile}
                  onExportCsv={handleExportCsv}
                  onResetWorkspace={() => void handleResetWorkspace()}
                  hostels={allHostels}
                  onSaveHostel={handleSaveHostel}
                  onDeleteHostel={handleDeleteHostel}
                  onImportHostels={handleImportHostels}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Tab Bar (5 Student Destinations — h-14, only below md breakpoint) */}
        <nav
          aria-label="Mobile student navigation"
          className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-[#FAF9F6] border-t border-[#E2DFD7] grid grid-cols-5 z-30 shrink-0"
        >
          {([
            ['home', 'Home', Home],
            ['explore', 'Explore', Compass],
            ['hostels', 'Hostels', BedDouble],
            ['saved', 'Saved', Bookmark],
            ['guide', 'Guide', BookOpen],
          ] as Array<[StudentRoute, string, typeof Home]>).map(([route, label, Icon]) => {
            const active = activeRoute === route;
            return (
              <button
                key={route}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateTo(route)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer ${
                  active ? 'text-[#14532D]' : 'text-[#56635E]'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={active ? 2.25 : 1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Global Toast Notification (visible across all student & maintainer views) */}
        {toast && (
          <div
            role="status"
            className={`fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-lg text-[12.5px] font-semibold whitespace-nowrap border ${
              toast.tone === 'success'
                ? 'bg-[#14532D] text-[#FAF9F6] border-[#14532D]'
                : toast.tone === 'error'
                ? 'bg-[#9E2A2B] text-[#FAF9F6] border-[#9E2A2B]'
                : 'bg-[#1C2421] text-[#FAF9F6] border-[#1C2421]'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Backup Import Validation & Replace-vs-Merge Modal */}
        {pendingBackup && (
          <div
            className="fixed inset-0 z-50 bg-[#1C2421]/45 flex items-center justify-center p-4"
            onClick={() => setPendingBackup(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Review atlas backup import"
              className="w-full max-w-md bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl shadow-2xl p-5 space-y-3.5 text-[13px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <h2 className="text-[16px] font-bold text-[#1C2421]">
                  {pendingBackup.valid ? 'Review Backup Restore' : 'Backup Validation Failed'}
                </h2>
                <p className="text-[12px] text-[#56635E] mt-0.5">
                  {pendingBackup.valid
                    ? 'Choose whether to merge this backup into your current workspace or replace existing data.'
                    : 'This JSON file could not be restored due to schema errors.'}
                </p>
              </div>

              {pendingBackup.valid && (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 py-2.5 border-t border-b border-[#E2DFD7] text-[12px]">
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Custom markers</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.stats.customLocations}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">GIS layers</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.stats.importedLayers}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Bookmarks</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.stats.bookmarks}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Map overlay</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.stats.hasOverlay ? 'Yes' : 'No'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Hostels</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.snapshot?.hostels?.length ?? 0}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Shortlisted</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingBackup.snapshot?.hostelShortlist?.length ?? 0}
                    </dd>
                  </div>
                </dl>
              )}

              {pendingBackup.errors.length > 0 && (
                <ul className="list-disc pl-5 text-[12px] text-[#9E2A2B] space-y-1 bg-[#FAECEC] border border-[#E6C5C5] rounded-lg p-3">
                  {pendingBackup.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}

              {pendingBackup.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-[11.5px] text-[#6E521C] space-y-0.5 bg-[#F7F1E3] border border-[#E5D6B2] rounded-lg p-3 max-h-28 overflow-y-auto atlas-scroll">
                  {pendingBackup.warnings.slice(0, 8).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white text-[#56635E] text-[12.5px] font-semibold hover:bg-[#F2F0EA] cursor-pointer"
                >
                  Cancel
                </button>
                {pendingBackup.valid && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleConfirmBackupRestore('merge')}
                      className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-[12.5px] font-semibold hover:bg-[#0B5D57] cursor-pointer"
                    >
                      Merge into Current
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmBackupRestore('replace')}
                      className="px-3.5 py-2 rounded-lg bg-[#14532D] text-white text-[12.5px] font-semibold hover:bg-[#0F4223] cursor-pointer"
                    >
                      Replace Workspace
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </APIProvider>
  );
}
