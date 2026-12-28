import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  ChevronDown,
  Database,
  List,
  MapPinPlus,
  Navigation,
  Ruler,
  Search,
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
  LatLng,
  LayerGroup,
  MapClickMode,
  PROVENANCE_META,
  RouteState,
  SpatialLayer,
} from './types/atlas';
import {
  BASELINE_INSTITUTIONAL_RECORDS,
  OBUASI_REGIONAL_CAMERA_SEED,
} from './data/baselineCampus';
import { centroidOfGeometry, haversineDistanceMeters, mapOsmTagsToCategory } from './utils/geo';
import {
  clearWorkspaceStorage,
  createEmptyWorkspace,
  downloadJsonFile,
  downloadLocationsCsv,
  loadWorkspaceFromStorage,
  saveWorkspaceToStorage,
} from './utils/storage';
import { AtlasMap } from './components/AtlasMap';
import { DirectoryRail, DirectoryScope } from './components/DirectoryRail';
import { LocationDossier } from './components/LocationDossier';
import { SpatialToolsBar } from './components/SpatialToolsBar';
import { DataStudioDrawer } from './components/DataStudioDrawer';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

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

  // Persisted workspace state
  const [workspace, setWorkspace] = useState<AtlasWorkspaceSnapshot>(() =>
    loadWorkspaceFromStorage()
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

  // UI visibility & layout
  const [directoryOpen, setDirectoryOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [dataStudioOpen, setDataStudioOpen] = useState(false);
  const [dataStudioTab, setDataStudioTab] = useState<DataStudioTab>('markers');
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [basemapMode, setBasemapMode] = useState<BasemapMode>('atlas');
  const [calibrationActive, setCalibrationActive] = useState(false);

  // Filters & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<CampusCategory[]>([]);
  const [scope, setScope] = useState<DirectoryScope>('all');
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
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

  // Persist workspace to localStorage whenever modified
  useEffect(() => {
    saveWorkspaceToStorage(workspace);
  }, [workspace]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        if (clickMode !== 'inspect') {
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
  }, [clickMode, dataStudioOpen]);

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
        setOsmLastSynced(typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString());
        if (forceRefresh) {
          notify(`Synced ${rawFeatures.length} live OpenStreetMap features.`, 'success');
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

  // Map pins obey both directory filters and map layer group switches
  const visibleMapLocations = useMemo(() => {
    return directoryLocations.filter((loc) => {
      if (!loc.coordinates) return false;
      const group = CATEGORY_META[loc.category].layerGroup;
      return visibleLayerGroups[group];
    });
  }, [directoryLocations, visibleLayerGroups]);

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
                  ? { ...l, coordinates: coord, updatedAt: new Date().toISOString() }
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
              l.id === id ? { ...l, coordinates: coord, updatedAt: new Date().toISOString() } : l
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
      setWorkspace((prev) => ({
        ...prev,
        customLocations: prev.customLocations.filter((l) => l.id !== loc.id),
        deletedLocationIds: prev.deletedLocationIds.includes(loc.id)
          ? prev.deletedLocationIds
          : [...prev.deletedLocationIds, loc.id],
        bookmarks: prev.bookmarks.filter((b) => b !== loc.id),
      }));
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
      setWorkspace((prev) => ({
        ...prev,
        importedLayers: prev.importedLayers.filter((l) => l.id !== layerId),
      }));
      notify('Imported layer removed.', 'info');
    },
    [notify]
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
        const parsed = JSON.parse(text) as Partial<AtlasWorkspaceSnapshot>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.customLocations)) {
          throw new Error('File does not match the atlas backup JSON format.');
        }
        setWorkspace({
          version: 1,
          exportedAt: new Date().toISOString(),
          customLocations: parsed.customLocations,
          editedOverrides: parsed.editedOverrides ?? {},
          deletedLocationIds: Array.isArray(parsed.deletedLocationIds)
            ? parsed.deletedLocationIds
            : [],
          bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
          importedLayers: Array.isArray(parsed.importedLayers) ? parsed.importedLayers : [],
          overlay: parsed.overlay ?? null,
        });
        notify('Restored atlas workspace from backup.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Invalid backup JSON file.', 'error');
      }
    },
    [notify]
  );

  const handleExportCsv = useCallback(() => {
    downloadLocationsCsv('knust-obuasi-locations.csv', allLocations);
    notify('Exported campus directory locations (CSV).', 'success');
  }, [allLocations, notify]);

  const handleResetWorkspace = useCallback(() => {
    clearWorkspaceStorage();
    setWorkspace(createEmptyWorkspace());
    setSelectedLocationId(null);
    setCalibrationActive(false);
    notify('Local workspace cleared.', 'info');
  }, [notify]);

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

        {/* Top Single-Row Bar */}
        <header className="h-14 px-4 md:px-5 bg-[#FAF9F6] border-b border-[#E2DFD7] flex items-center justify-between gap-4 shrink-0 z-30">
          {/* Brand zone: single wordmark element */}
          <a
            href="#map"
            onClick={(e) => {
              e.preventDefault();
              setFlyToTarget({
                coord: campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED,
                zoom: 16,
                nonce: Date.now(),
              });
            }}
            className="text-[17px] md:text-[18px] font-extrabold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            KNUST Obuasi Atlas
          </a>

          {/* Compact desktop search bar */}
          <div className="hidden lg:flex relative flex-1 max-w-md mx-2">
            <Search className="w-4 h-4 text-[#56635E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={topSearchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!directoryOpen && e.target.value.trim()) setDirectoryOpen(true);
              }}
              placeholder="Find buildings, faculties, hostels... (/)"
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-white border border-[#E2DFD7] rounded-lg text-[#1C2421] placeholder:text-[#7B8782] focus:outline-none focus:border-[#14532D]"
            />
          </div>

          {/* Action controls */}
          <nav className="flex items-center gap-1.5 md:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDirectoryOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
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
                onClick={() => setToolsMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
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
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setDataStudioOpen((o) => !o);
                if (!dataStudioOpen) {
                  setSelectedLocationId(null);
                  setToolsMenuOpen(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dataStudioOpen
                  ? 'bg-[#14532D] text-[#FAF9F6]'
                  : 'bg-[#14532D] text-[#FAF9F6] hover:bg-[#0F4223]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Data Studio</span>
            </button>
          </nav>
        </header>

        {/* Main Workspace Row */}
        <main className="relative flex-1 flex overflow-hidden min-h-0">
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
            onSearchGooglePlaces={(q) => setPlacesSearchTrigger({ query: q, nonce: Date.now() })}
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
            onRetryOsm={() =>
              fetchOsmCampusData(campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED, true)
            }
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
              onChangeBasemap={setBasemapMode}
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
                })
              }
              onSwapRouteEndpoints={() =>
                setRouteState((prev) => ({
                  ...prev,
                  origin: prev.destination,
                  destination: prev.origin,
                }))
              }
              measurePoints={measurePoints}
              onUndoMeasurePoint={() => setMeasurePoints((prev) => prev.slice(0, -1))}
              onClearMeasure={() => setMeasurePoints([])}
            />

            {/* Toast Notification */}
            {toast && (
              <div
                role="status"
                className={`absolute bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg shadow-lg text-[12.5px] font-semibold whitespace-nowrap border ${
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
            />
          )}

          {/* Collapsible Data Studio Drawer */}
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
            onSyncOsm={() =>
              fetchOsmCampusData(campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED, true)
            }
            onExportJson={handleExportJson}
            onImportJsonFile={handleImportJsonFile}
            onExportCsv={handleExportCsv}
            onResetWorkspace={handleResetWorkspace}
          />
        </main>
      </div>
    </APIProvider>
  );
}
