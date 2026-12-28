/// <reference types="google.maps" />
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MarkerClusterer, type Marker as ClusterMarker } from '@googlemaps/markerclusterer';
import {
  Crosshair,
  Layers,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  BasemapMode,
  CATEGORY_META,
  CampusLocation,
  GeoreferencedOverlay,
  LAYER_GROUP_LABELS,
  LatLng,
  LayerGroup,
  MapClickMode,
  RouteState,
  SpatialLayer,
} from '../types/atlas';
import { OBUASI_REGIONAL_CAMERA_SEED, OBUASI_REGIONAL_ZOOM } from '../data/baselineCampus';
import {
  computeTotalPathDistance,
  formatDistance,
  mapGooglePlaceTypesToCategory,
} from '../utils/geo';
import { getCategoryGlyphSvg } from './CategoryIcon';

const GOOGLE_MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';

interface AtlasMapProps {
  locations: CampusLocation[];
  selectedLocationId: string | null;
  bookmarks: string[];
  spatialLayers: SpatialLayer[];
  visibleLayerGroups: Record<LayerGroup, boolean>;
  onToggleLayerGroup: (group: LayerGroup) => void;
  onToggleSpatialLayer: (layerId: string) => void;
  basemapMode: BasemapMode;
  onChangeBasemap: (mode: BasemapMode) => void;
  campusAnchor: CampusLocation | null;
  onCampusAnchorResolved: (anchor: CampusLocation, extraPlaces: CampusLocation[]) => void;
  onSelectLocation: (locationId: string) => void;
  onMapClickCoord: (coord: LatLng) => void;
  onMoveUserMarker: (locationId: string, coord: LatLng) => void;
  clickMode: MapClickMode;
  routeState: RouteState;
  onRouteSummary: (update: {
    distanceMeters: number | null;
    durationMillis: number | null;
    loading: boolean;
    error: string | null;
  }) => void;
  measurePoints: LatLng[];
  nearbyRadiusMeters: number | null;
  overlay: GeoreferencedOverlay | null;
  calibrationActive: boolean;
  onUpdateOverlayBounds: (bounds: GeoreferencedOverlay['bounds']) => void;
  flyToTarget: { coord: LatLng; zoom?: number; nonce: number } | null;
  placesSearchTrigger: { query: string; nonce: number } | null;
  onPlacesSearchResults: (results: CampusLocation[]) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

function checkQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  if (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function serializeLatLng(pt: LatLng | null | undefined): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`;
}

/**
 * Resolves the verified KNUST Obuasi Campus anchor and optional Places searches
 * via the modern Places API (New) JS SDK wrapper (`Place.searchByText`).
 */
function PlacesBootstrap({
  onResolved,
  searchTrigger,
  onSearchResults,
  onNotify,
  anchorCoord,
}: {
  onResolved: (anchor: CampusLocation, extraPlaces: CampusLocation[]) => void;
  searchTrigger: { query: string; nonce: number } | null;
  onSearchResults: (results: CampusLocation[]) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  anchorCoord: LatLng;
}) {
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const resolvedOnceRef = useRef(false);
  const inFlightRef = useRef(false);
  const onResolvedRef = useRef(onResolved);
  const onSearchResultsRef = useRef(onSearchResults);
  const onNotifyRef = useRef(onNotify);
  const lastSearchNonceRef = useRef<number>(0);

  useEffect(() => {
    onResolvedRef.current = onResolved;
    onSearchResultsRef.current = onSearchResults;
    onNotifyRef.current = onNotify;
  });

  useEffect(() => {
    if (!placesLib || !map || resolvedOnceRef.current || inFlightRef.current) return;
    inFlightRef.current = true;
    let cancelled = false;

    const run = async () => {
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: 'KNUST Obuasi Campus, Obuasi, Ghana',
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'primaryType',
            'primaryTypeDisplayName',
            'types',
          ],
          language: 'en',
          region: 'GH',
          maxResultCount: 6,
        });

        if (cancelled) return;
        resolvedOnceRef.current = true;
        inFlightRef.current = false;

        if (!places || places.length === 0) {
          onNotifyRef.current(
            'Could not resolve KNUST Obuasi Campus via Google Places. Using regional Obuasi view.',
            'info'
          );
          return;
        }

        // Validate candidate name & proximity to Obuasi enclave instead of blindly taking places[0]
        const scored = places
          .map((p) => {
            const loc = p.location;
            if (!loc) return { p, score: -1 };
            const lat = loc.lat();
            const lng = loc.lng();
            const inObuasi = lat >= 5.95 && lat <= 6.45 && lng >= -1.95 && lng <= -1.40;
            const name = (p.displayName ?? '').toLowerCase();
            const addr = (p.formattedAddress ?? '').toLowerCase();
            const typeList = (p.types ?? []).map((t) => t.toLowerCase());
            let score = 0;
            if (inObuasi) score += 50;
            if (name.includes('knust') && name.includes('obuasi')) score += 40;
            else if (name.includes('knust')) score += 20;
            if (name.includes('campus')) score += 15;
            if (addr.includes('obuasi')) score += 10;
            if (typeList.includes('university') || typeList.includes('college')) score += 15;
            return { p, score };
          })
          .filter((entry) => entry.score >= 50)
          .sort((a, b) => b.score - a.score);

        if (scored.length === 0 || !scored[0].p.location) {
          onNotifyRef.current(
            'Google Places returned ambiguous matches outside Obuasi. Kept regional view until confirmed.',
            'info'
          );
          return;
        }

        const primary = scored[0].p;
        const loc = primary.location!;
        const coord: LatLng = { lat: loc.lat(), lng: loc.lng() };
        const anchor: CampusLocation = {
          id: `gplace-${primary.id || 'knust-obuasi'}`,
          name: primary.displayName || 'KNUST Obuasi Campus',
          category: 'landmark',
          coordinates: coord,
          provenance: 'verified_google',
          description:
            'Primary campus anchor candidate resolved live from Google Maps Places API. Verify exact campus boundaries with official GIS data or OpenStreetMap.',
          unitOrDepartment: 'Kwame Nkrumah University of Science and Technology',
          campusZone: 'Google Places Campus Anchor',
          facilities: [],
          address: primary.formattedAddress || 'Obuasi, Ashanti Region, Ghana',
          sourceRef: 'Google Maps Platform Places API',
          placeId: primary.id,
          updatedAt: new Date().toISOString(),
        };

        const extras: CampusLocation[] = scored.slice(1).flatMap(({ p }) => {
          if (!p.location || !p.displayName) return [];
          const lat = p.location.lat();
          const lng = p.location.lng();
          return [
            {
              id: `gplace-${p.id}`,
              name: p.displayName,
              category: mapGooglePlaceTypesToCategory(
                p.types,
                p.primaryType ?? undefined,
                p.displayName
              ),
              coordinates: { lat, lng },
              provenance: 'verified_google' as const,
              description: p.primaryTypeDisplayName
                ? `${p.primaryTypeDisplayName} listing returned by Google Maps Places API.`
                : 'Nearby listing returned by Google Maps Places API.',
              facilities: [],
              address: p.formattedAddress || undefined,
              sourceRef: 'Google Maps Platform Places API',
              placeId: p.id,
              updatedAt: new Date().toISOString(),
            },
          ];
        });

        map.panTo(coord);
        map.setZoom(16);
        onResolvedRef.current(anchor, extras);
      } catch (err) {
        if (cancelled) return;
        resolvedOnceRef.current = true;
        inFlightRef.current = false;
        checkQuotaError(err);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [placesLib, map]);

  // On-demand Google Places search around campus triggered by user
  const searchQuery = searchTrigger?.query.trim() ?? '';
  const searchNonce = searchTrigger?.nonce ?? 0;
  const anchorLat = anchorCoord.lat;
  const anchorLng = anchorCoord.lng;

  useEffect(() => {
    if (!placesLib || !searchQuery || searchNonce === 0 || lastSearchNonceRef.current === searchNonce) {
      return;
    }
    lastSearchNonceRef.current = searchNonce;
    let cancelled = false;

    placesLib.Place.searchByText({
      textQuery: `${searchQuery} near KNUST Obuasi Campus, Ghana`,
      fields: [
        'id',
        'displayName',
        'location',
        'formattedAddress',
        'primaryType',
        'primaryTypeDisplayName',
        'types',
      ],
      locationBias: {
        center: { lat: anchorLat, lng: anchorLng },
        radius: 2500,
      },
      language: 'en',
      region: 'GH',
      maxResultCount: 8,
    })
      .then(({ places }) => {
        if (cancelled) return;
        if (!places || places.length === 0) {
          onNotifyRef.current(`No Google Places matches found for "${searchQuery}" near campus.`, 'info');
          onSearchResultsRef.current([]);
          return;
        }
        const results: CampusLocation[] = places.flatMap((p) => {
          if (!p.location || !p.displayName) return [];
          return [
            {
              id: `gplace-${p.id}`,
              name: p.displayName,
              category: mapGooglePlaceTypesToCategory(
                p.types,
                p.primaryType ?? undefined,
                p.displayName
              ),
              coordinates: { lat: p.location.lat(), lng: p.location.lng() },
              provenance: 'verified_google' as const,
              description: p.primaryTypeDisplayName
                ? `${p.primaryTypeDisplayName} listing returned by Google Maps Places API.`
                : 'Listing returned by Google Maps Places API near campus.',
              facilities: [],
              address: p.formattedAddress || undefined,
              sourceRef: 'Google Maps Platform Places API',
              placeId: p.id,
              updatedAt: new Date().toISOString(),
            },
          ];
        });
        onSearchResultsRef.current(results);
        onNotifyRef.current(`Found ${results.length} live result${results.length === 1 ? '' : 's'} near campus.`, 'success');
      })
      .catch((err) => {
        if (cancelled) return;
        if (!checkQuotaError(err)) {
          onNotifyRef.current('Places search failed. Check your connection and try again.', 'error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, searchQuery, searchNonce, anchorLat, anchorLng]);

  return null;
}

/**
 * Modern Routes API renderer using `routesLib.Route.computeRoutes` + `createPolylines`.
 * Never uses legacy DirectionsService / DirectionsRenderer.
 */
function RouteLayer({
  routeState,
  onRouteSummary,
}: {
  routeState: RouteState;
  onRouteSummary: AtlasMapProps['onRouteSummary'];
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastKeyRef = useRef<string | null>(null);
  const onSummaryRef = useRef(onRouteSummary);
  const originRef = useRef(routeState.origin?.coordinates ?? null);
  const destRef = useRef(routeState.destination?.coordinates ?? null);

  useEffect(() => {
    onSummaryRef.current = onRouteSummary;
    originRef.current = routeState.origin?.coordinates ?? null;
    destRef.current = routeState.destination?.coordinates ?? null;
  });

  const originKey = serializeLatLng(routeState.origin?.coordinates);
  const destKey = serializeLatLng(routeState.destination?.coordinates);
  const mode = routeState.travelMode;
  const retryNonce = routeState.retryNonce;

  useEffect(() => {
    if (!originKey || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastKeyRef.current = null;
      return;
    }

    if (!map || !routesLib) return;

    const reqKey = `${originKey}->${destKey}:${mode}#${retryNonce}`;
    if (lastKeyRef.current === reqKey) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    onSummaryRef.current({
      distanceMeters: null,
      durationMillis: null,
      loading: true,
      error: null,
    });

    const originCoord = originRef.current;
    const destCoord = destRef.current;
    if (!originCoord || !destCoord) return;

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: originCoord,
      destination: destCoord,
      travelMode: mode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    routesLib.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        lastKeyRef.current = reqKey;
        if (!routes || routes.length === 0) {
          onSummaryRef.current({
            distanceMeters: null,
            durationMillis: null,
            loading: false,
            error: 'No campus route found between these two points.',
          });
          return;
        }
        const primary = routes[0];
        const newLines = primary.createPolylines();
        newLines.forEach((poly: google.maps.Polyline) => {
          poly.setOptions({
            strokeColor: mode === 'WALKING' ? '#0F766E' : '#14532D',
            strokeOpacity: 0.92,
            strokeWeight: 6,
            zIndex: 35,
          });
          poly.setMap(map);
        });
        polylinesRef.current = newLines;
        if (primary.viewport) {
          map.fitBounds(primary.viewport, 80);
        }
        onSummaryRef.current({
          distanceMeters: primary.distanceMeters ?? null,
          durationMillis: primary.durationMillis ?? null,
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastKeyRef.current = reqKey;
        const isQuota = checkQuotaError(err);
        onSummaryRef.current({
          distanceMeters: null,
          durationMillis: null,
          loading: false,
          error: isQuota
            ? 'Route service quota reached.'
            : 'Unable to compute route right now. Try switching travel mode or checking coordinates.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originKey, destKey, mode, retryNonce]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

/**
 * Imperative GeoJSON layer renderer using `google.maps.Data` stored inside useRef
 * for high-performance rendering of OSM footprints, roads, footpaths, and imported GIS datasets.
 */
function GeoJsonLayersOverlay({
  layers,
  onSelectFeatureName,
}: {
  layers: SpatialLayer[];
  onSelectFeatureName?: (name: string, coord: LatLng) => void;
}) {
  const map = useMap();
  const dataLayersRef = useRef<Record<string, google.maps.Data>>({});
  const onSelectRef = useRef(onSelectFeatureName);

  useEffect(() => {
    onSelectRef.current = onSelectFeatureName;
  });

  useEffect(() => {
    if (!map) return;

    const currentIds = new Set(layers.map((l) => l.id));

    // Remove stale layers
    for (const [id, dataLayer] of Object.entries(dataLayersRef.current)) {
      if (!currentIds.has(id)) {
        dataLayer.setMap(null);
        delete dataLayersRef.current[id];
      }
    }

    layers.forEach((layer) => {
      let dataLayer = dataLayersRef.current[layer.id];
      if (!dataLayer) {
        dataLayer = new google.maps.Data();
        dataLayersRef.current[layer.id] = dataLayer;

        // Populate GeoJSON features
        const collection = {
          type: 'FeatureCollection',
          features: layer.features.filter((f) => f.geometry.type !== 'Point'),
        };
        if (collection.features.length > 0) {
          try {
            dataLayer.addGeoJson(collection);
          } catch {
            // Skip malformed geometries gracefully
          }
        }

        dataLayer.addListener('click', (event: google.maps.Data.MouseEvent) => {
          const name = event.feature.getProperty('name');
          if (typeof name === 'string' && name.trim() && event.latLng && onSelectRef.current) {
            onSelectRef.current(name, { lat: event.latLng.lat(), lng: event.latLng.lng() });
          }
        });
      }

      // Style by layer kind
      dataLayer.setStyle((feature) => {
        const geomType = feature.getGeometry()?.getType();
        if (layer.kind === 'osm_boundary') {
          return {
            fillColor: '#14532D',
            fillOpacity: 0.06,
            strokeColor: '#14532D',
            strokeWeight: 2.5,
            strokeOpacity: 0.85,
            zIndex: 5,
          };
        }
        if (layer.kind === 'osm_buildings') {
          return {
            fillColor: '#D8D4CA',
            fillOpacity: 0.55,
            strokeColor: '#7A786F',
            strokeWeight: 1,
            strokeOpacity: 0.75,
            zIndex: 6,
          };
        }
        if (layer.kind === 'osm_greenspace') {
          return {
            fillColor: '#3B7A57',
            fillOpacity: 0.22,
            strokeColor: '#2E6546',
            strokeWeight: 1,
            strokeOpacity: 0.5,
            zIndex: 4,
          };
        }
        if (layer.kind === 'osm_roads') {
          return {
            strokeColor: '#8B877D',
            strokeWeight: 2.2,
            strokeOpacity: 0.75,
            zIndex: 7,
          };
        }
        if (layer.kind === 'osm_paths') {
          return {
            strokeColor: '#0F766E',
            strokeWeight: 1.6,
            strokeOpacity: 0.7,
            zIndex: 8,
          };
        }
        // Imported GeoJSON / KML / CSV
        if (geomType === 'Polygon') {
          return {
            fillColor: layer.color,
            fillOpacity: 0.18,
            strokeColor: layer.color,
            strokeWeight: 2,
            strokeOpacity: 0.9,
            zIndex: 10,
          };
        }
        return {
          strokeColor: layer.color,
          strokeWeight: 3,
          strokeOpacity: 0.9,
          zIndex: 11,
        };
      });

      dataLayer.setMap(layer.visible ? map : null);
    });
  }, [map, layers]);

  useEffect(() => {
    return () => {
      for (const dataLayer of Object.values(dataLayersRef.current)) {
        dataLayer.setMap(null);
      }
      dataLayersRef.current = {};
    };
  }, []);

  return null;
}

/**
 * Custom OverlayView for georeferenced campus plan/blueprint image alignment.
 */
function GeoreferencedImageLayer({
  overlay,
  calibrationActive,
  onUpdateBounds,
}: {
  overlay: GeoreferencedOverlay | null;
  calibrationActive: boolean;
  onUpdateBounds: (bounds: GeoreferencedOverlay['bounds']) => void;
}) {
  const map = useMap();
  const overlayViewRef = useRef<google.maps.OverlayView | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const overlayDataRef = useRef(overlay);

  useEffect(() => {
    overlayDataRef.current = overlay;
  });

  // Lifecycle effect: create/remove OverlayView only when map, overlay ID, or visibility changes
  useEffect(() => {
    if (!map || !overlay || !overlay.visible) {
      if (overlayViewRef.current) {
        overlayViewRef.current.setMap(null);
        overlayViewRef.current = null;
        imgRef.current = null;
      }
      return;
    }

    class CampusOverlay extends google.maps.OverlayView {
      private div: HTMLDivElement | null = null;

      onAdd() {
        const current = overlayDataRef.current;
        if (!current) return;
        const div = document.createElement('div');
        div.style.position = 'absolute';
        div.style.pointerEvents = 'none';
        div.style.overflow = 'visible';

        const img = document.createElement('img');
        img.src = current.imageDataUrl;
        img.alt = current.label;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'fill';
        img.style.opacity = String(current.opacity);
        img.style.transformOrigin = 'center center';
        img.style.transform = `rotate(${current.rotationDeg}deg)`;
        img.style.display = 'block';
        imgRef.current = img;

        div.appendChild(img);
        this.div = div;
        const panes = this.getPanes();
        panes?.overlayLayer.appendChild(div);
      }

      draw() {
        const current = overlayDataRef.current;
        if (!this.div || !current) return;
        const proj = this.getProjection();
        if (!proj) return;

        const sw = proj.fromLatLngToDivPixel(
          new google.maps.LatLng(current.bounds.south, current.bounds.west)
        );
        const ne = proj.fromLatLngToDivPixel(
          new google.maps.LatLng(current.bounds.north, current.bounds.east)
        );
        if (!sw || !ne) return;

        const left = Math.min(sw.x, ne.x);
        const top = Math.min(sw.y, ne.y);
        const width = Math.max(10, Math.abs(ne.x - sw.x));
        const height = Math.max(10, Math.abs(sw.y - ne.y));

        this.div.style.left = `${left}px`;
        this.div.style.top = `${top}px`;
        this.div.style.width = `${width}px`;
        this.div.style.height = `${height}px`;
        this.div.style.outline = calibrationActive ? '2px dashed #B48A3E' : 'none';
        if (imgRef.current) {
          imgRef.current.style.opacity = String(current.opacity);
          imgRef.current.style.transform = `rotate(${current.rotationDeg}deg)`;
        }
      }

      onRemove() {
        if (this.div?.parentNode) {
          this.div.parentNode.removeChild(this.div);
        }
        this.div = null;
        imgRef.current = null;
      }
    }

    const instance = new CampusOverlay();
    instance.setMap(map);
    overlayViewRef.current = instance;

    return () => {
      instance.setMap(null);
      overlayViewRef.current = null;
      imgRef.current = null;
    };
  }, [map, overlay?.id, overlay?.visible, calibrationActive]);

  // Smooth live updates for opacity, rotation, image replacement, and bounds without flickering
  useEffect(() => {
    if (!overlayViewRef.current || !overlay || !overlay.visible) return;
    if (imgRef.current) {
      if (imgRef.current.src !== overlay.imageDataUrl) {
        imgRef.current.src = overlay.imageDataUrl;
      }
      imgRef.current.style.opacity = String(overlay.opacity);
      imgRef.current.style.transform = `rotate(${overlay.rotationDeg}deg)`;
    }
    overlayViewRef.current.draw();
  }, [
    overlay?.imageDataUrl,
    overlay?.opacity,
    overlay?.rotationDeg,
    overlay?.bounds.north,
    overlay?.bounds.south,
    overlay?.bounds.east,
    overlay?.bounds.west,
    overlay?.visible,
  ]);

  if (!overlay || !overlay.visible || !calibrationActive) return null;

  return (
    <>
      <AdvancedMarker
        position={{ lat: overlay.bounds.south, lng: overlay.bounds.west }}
        draggable
        title="Drag to adjust South-West corner"
        onDragEnd={(e) => {
          if (e.latLng) {
            onUpdateBounds({
              ...overlay.bounds,
              south: e.latLng.lat(),
              west: e.latLng.lng(),
            });
          }
        }}
      >
        <div className="w-6 h-6 rounded-full bg-[#B48A3E] text-white border-2 border-white shadow-md flex items-center justify-center text-[9px] font-mono font-semibold cursor-move">
          SW
        </div>
      </AdvancedMarker>
      <AdvancedMarker
        position={{ lat: overlay.bounds.north, lng: overlay.bounds.east }}
        draggable
        title="Drag to adjust North-East corner"
        onDragEnd={(e) => {
          if (e.latLng) {
            onUpdateBounds({
              ...overlay.bounds,
              north: e.latLng.lat(),
              east: e.latLng.lng(),
            });
          }
        }}
      >
        <div className="w-6 h-6 rounded-full bg-[#14532D] text-white border-2 border-white shadow-md flex items-center justify-center text-[9px] font-mono font-semibold cursor-move">
          NE
        </div>
      </AdvancedMarker>
    </>
  );
}

/**
 * Measurement polyline and Nearby discovery circle rendered via useRef.
 */
function SpatialMeasurementOverlays({
  measurePoints,
  selectedCoord,
  nearbyRadiusMeters,
}: {
  measurePoints: LatLng[];
  selectedCoord: LatLng | null;
  nearbyRadiusMeters: number | null;
}) {
  const map = useMap();
  const polyRef = useRef<google.maps.Polyline | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;
    if (measurePoints.length < 2) {
      polyRef.current?.setMap(null);
      polyRef.current = null;
      return;
    }
    if (!polyRef.current) {
      polyRef.current = new google.maps.Polyline({
        strokeColor: '#B48A3E',
        strokeOpacity: 0.95,
        strokeWeight: 3,
        geodesic: true,
        zIndex: 30,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: 1,
              scale: 3,
            },
            offset: '0',
            repeat: '12px',
          },
        ],
      });
    }
    polyRef.current.setPath(measurePoints);
    polyRef.current.setMap(map);
  }, [map, measurePoints]);

  useEffect(() => {
    if (!map) return;
    if (!selectedCoord || !nearbyRadiusMeters) {
      circleRef.current?.setMap(null);
      circleRef.current = null;
      return;
    }
    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        fillColor: '#0F766E',
        fillOpacity: 0.1,
        strokeColor: '#0F766E',
        strokeOpacity: 0.7,
        strokeWeight: 1.5,
        clickable: false,
        zIndex: 12,
      });
    }
    circleRef.current.setCenter(selectedCoord);
    circleRef.current.setRadius(nearbyRadiusMeters);
    circleRef.current.setMap(map);
  }, [map, selectedCoord, nearbyRadiusMeters]);

  useEffect(() => {
    return () => {
      polyRef.current?.setMap(null);
      circleRef.current?.setMap(null);
    };
  }, []);

  return (
    <>
      {measurePoints.map((pt, idx) => (
        <AdvancedMarker key={`measure-${idx}`} position={pt} zIndex={50}>
          <div className="px-1.5 py-0.5 rounded bg-[#1C2421] text-white text-[10px] font-mono shadow-md border border-white/80 whitespace-nowrap">
            {idx === 0
              ? 'Start'
              : formatDistance(computeTotalPathDistance(measurePoints.slice(0, idx + 1)))}
          </div>
        </AdvancedMarker>
      ))}
    </>
  );
}

function CampusMarkerItem({
  loc,
  isSelected,
  isBookmarked,
  onSelectLocation,
  onMoveUserMarker,
  setMarkerRef,
}: {
  loc: CampusLocation & { coordinates: LatLng };
  isSelected: boolean;
  isBookmarked: boolean;
  onSelectLocation: (id: string) => void;
  onMoveUserMarker: (id: string, coord: LatLng) => void;
  setMarkerRef: (marker: ClusterMarker | null, id: string) => void;
}) {
  const meta = CATEGORY_META[loc.category];
  const canDrag = loc.provenance === 'user_added' || loc.provenance === 'provisional';
  const svg = useMemo(() => getCategoryGlyphSvg(loc.category), [loc.category]);

  const handleRef = useCallback(
    (marker: ClusterMarker | null) => {
      setMarkerRef(marker, loc.id);
    },
    [setMarkerRef, loc.id]
  );

  const handleClick = useCallback(() => {
    onSelectLocation(loc.id);
  }, [onSelectLocation, loc.id]);

  const handleDragEnd = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (e.latLng && canDrag) {
        onMoveUserMarker(loc.id, { lat: e.latLng.lat(), lng: e.latLng.lng() });
      }
    },
    [onMoveUserMarker, loc.id, canDrag]
  );

  return (
    <AdvancedMarker
      position={loc.coordinates}
      title={loc.name}
      draggable={canDrag}
      zIndex={isSelected ? 500 : isBookmarked ? 200 : 100}
      ref={handleRef}
      onClick={handleClick}
      onDragEnd={handleDragEnd}
    >
      <div
        className={`campus-pin flex items-center justify-center rounded-full border-2 shadow-md cursor-pointer relative ${
          isSelected ? 'campus-pin-selected' : ''
        }`}
        style={{
          width: isSelected ? 36 : 30,
          height: isSelected ? 36 : 30,
          backgroundColor: isSelected ? '#B48A3E' : meta.color,
          borderColor: '#FAF9F6',
          color: '#FAF9F6',
        }}
        aria-label={loc.name}
      >
        <span
          className="flex items-center justify-center"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        {isBookmarked && !isSelected && (
          <span
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#B48A3E] border border-[#FAF9F6]"
            title="Bookmarked"
          />
        )}
        {isSelected && (
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#1C2421] text-[#FAF9F6] text-[11px] font-semibold whitespace-nowrap max-w-[180px] truncate shadow-md pointer-events-none">
            {loc.name}
          </div>
        )}
      </div>
    </AdvancedMarker>
  );
}

/**
 * Clustered AdvancedMarker pins using `@googlemaps/markerclusterer`.
 */
function ClusteredCampusMarkers({
  locations,
  selectedLocationId,
  bookmarks,
  onSelectLocation,
  onMoveUserMarker,
}: {
  locations: CampusLocation[];
  selectedLocationId: string | null;
  bookmarks: string[];
  onSelectLocation: (id: string) => void;
  onMoveUserMarker: (id: string, coord: LatLng) => void;
}) {
  const map = useMap();
  const markersRef = useRef<Record<string, ClusterMarker>>({});
  const syncRafRef = useRef<number | null>(null);
  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const clusterer = useMemo(() => {
    if (!map) return null;
    return new MarkerClusterer({
      map,
      renderer: {
        render: ({ count, position }) => {
          const el = document.createElement('div');
          el.className =
            'flex items-center justify-center rounded-full bg-[#14532D] text-[#FAF9F6] border-2 border-[#FAF9F6] shadow-md font-mono text-xs font-semibold cursor-pointer transition-transform hover:scale-105';
          const size = count >= 20 ? 40 : count >= 10 ? 36 : 32;
          el.style.width = `${size}px`;
          el.style.height = `${size}px`;
          el.textContent = String(count);
          return new google.maps.marker.AdvancedMarkerElement({
            position,
            content: el,
            zIndex: 1000 + count,
          });
        },
      },
    });
  }, [map]);

  const clustererRef = useRef<MarkerClusterer | null>(null);
  clustererRef.current = clusterer;

  const scheduleSync = useCallback(() => {
    if (syncRafRef.current !== null) return;
    syncRafRef.current = window.requestAnimationFrame(() => {
      syncRafRef.current = null;
      const activeClusterer = clustererRef.current;
      if (!activeClusterer) return;
      activeClusterer.clearMarkers();
      const list = Object.values(markersRef.current);
      if (list.length > 0) {
        activeClusterer.addMarkers(list);
      }
    });
  }, []);

  useEffect(() => {
    scheduleSync();
    return () => {
      if (syncRafRef.current !== null) {
        window.cancelAnimationFrame(syncRafRef.current);
        syncRafRef.current = null;
      }
      clusterer?.clearMarkers();
    };
  }, [clusterer, scheduleSync]);

  const setMarkerRef = useCallback(
    (marker: ClusterMarker | null, id: string) => {
      const prev = markersRef.current[id];
      if ((marker && prev === marker) || (!marker && !prev)) return;
      if (marker) {
        markersRef.current[id] = marker;
      } else {
        delete markersRef.current[id];
      }
      scheduleSync();
    },
    [scheduleSync]
  );

  const mappedLocations = useMemo(
    () =>
      locations.filter(
        (l): l is CampusLocation & { coordinates: LatLng } => l.coordinates !== null
      ),
    [locations]
  );

  return (
    <>
      {mappedLocations.map((loc) => (
        <CampusMarkerItem
          key={loc.id}
          loc={loc}
          isSelected={loc.id === selectedLocationId}
          isBookmarked={bookmarkSet.has(loc.id)}
          onSelectLocation={onSelectLocation}
          onMoveUserMarker={onMoveUserMarker}
          setMarkerRef={setMarkerRef}
        />
      ))}
    </>
  );
}

function MapCameraController({
  flyToTarget,
}: {
  flyToTarget: { coord: LatLng; zoom?: number; nonce: number } | null;
}) {
  const map = useMap();
  const lastNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!map || !flyToTarget || flyToTarget.nonce === lastNonceRef.current) return;
    lastNonceRef.current = flyToTarget.nonce;
    map.panTo(flyToTarget.coord);
    if (typeof flyToTarget.zoom === 'number') {
      map.setZoom(flyToTarget.zoom);
    }
  }, [map, flyToTarget]);

  return null;
}

function CartographicControls({
  basemapMode,
  onChangeBasemap,
  visibleLayerGroups,
  onToggleLayerGroup,
  spatialLayers,
  onToggleSpatialLayer,
  campusAnchorCoord,
}: {
  basemapMode: BasemapMode;
  onChangeBasemap: (mode: BasemapMode) => void;
  visibleLayerGroups: Record<LayerGroup, boolean>;
  onToggleLayerGroup: (group: LayerGroup) => void;
  spatialLayers: SpatialLayer[];
  onToggleSpatialLayer: (layerId: string) => void;
  campusAnchorCoord: LatLng;
}) {
  const map = useMap();
  const [layersOpen, setLayersOpen] = useState(false);

  const handleZoomIn = () => {
    if (!map) return;
    map.setZoom((map.getZoom() ?? 16) + 1);
  };

  const handleZoomOut = () => {
    if (!map) return;
    map.setZoom(Math.max(3, (map.getZoom() ?? 16) - 1));
  };

  const handleRecenter = () => {
    if (!map) return;
    map.panTo(campusAnchorCoord);
    map.setZoom(16);
  };

  return (
    <div className="absolute right-4 bottom-6 z-20 flex flex-col items-end gap-2.5 pointer-events-none">
      {layersOpen && (
        <div className="pointer-events-auto w-64 bg-[#FAF9F6]/96 backdrop-blur-sm border border-[#E2DFD7] rounded-xl shadow-lg p-3.5 text-xs">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E2DFD7]">
            <span className="font-bold text-[#1C2421] text-[13px]">Map Layers</span>
            <button
              onClick={() => setLayersOpen(false)}
              className="text-[#56635E] hover:text-[#1C2421] text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="space-y-1.5 mb-3">
            <div className="text-[11px] font-semibold text-[#56635E] mb-1">Campus Categories</div>
            {(Object.keys(LAYER_GROUP_LABELS) as LayerGroup[]).map((group) => (
              <label
                key={group}
                className="flex items-center justify-between py-1 px-1.5 rounded hover:bg-[#F2F0EA] cursor-pointer"
              >
                <span className="text-[#1C2421]">{LAYER_GROUP_LABELS[group]}</span>
                <input
                  type="checkbox"
                  checked={visibleLayerGroups[group]}
                  onChange={() => onToggleLayerGroup(group)}
                  className="accent-[#14532D] w-3.5 h-3.5 cursor-pointer"
                />
              </label>
            ))}
          </div>

          {spatialLayers.length > 0 && (
            <div className="pt-2 border-t border-[#E2DFD7] space-y-1.5">
              <div className="text-[11px] font-semibold text-[#56635E] mb-1">Spatial Overlays</div>
              <div className="max-h-40 overflow-y-auto atlas-scroll space-y-1">
                {spatialLayers.map((layer) => (
                  <label
                    key={layer.id}
                    className="flex items-center justify-between gap-2 py-1 px-1.5 rounded hover:bg-[#F2F0EA] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate text-[#1C2421]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: layer.color }}
                      />
                      <span className="truncate">{layer.name}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={layer.visible}
                      onChange={() => onToggleSpatialLayer(layer.id)}
                      className="accent-[#0F766E] w-3.5 h-3.5 cursor-pointer shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Basemap segmented switcher */}
      <div className="pointer-events-auto flex items-center bg-[#FAF9F6]/96 backdrop-blur-sm border border-[#E2DFD7] rounded-lg p-0.5 shadow-md">
        {([
          ['atlas', 'Roadmap', 'Clean street map'],
          ['hybrid', 'Hybrid', 'Satellite imagery with road and place labels'],
          ['satellite', 'Satellite', 'Satellite imagery without labels'],
        ] as Array<[BasemapMode, string, string]>).map(([mode, label, title]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={basemapMode === mode}
            onClick={() => onChangeBasemap(mode)}
            title={title}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              basemapMode === mode
                ? 'bg-[#14532D] text-[#FAF9F6]'
                : 'text-[#56635E] hover:text-[#1C2421]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Layers + Navigation controls */}
      <div className="pointer-events-auto flex flex-col bg-[#FAF9F6]/96 backdrop-blur-sm border border-[#E2DFD7] rounded-lg shadow-md overflow-hidden">
        <button
          type="button"
          onClick={() => setLayersOpen((o) => !o)}
          title="Toggle map layers"
          aria-label="Toggle map layers"
          className={`w-9 h-9 flex items-center justify-center border-b border-[#E2DFD7] transition-colors cursor-pointer ${
            layersOpen
              ? 'bg-[#14532D] text-[#FAF9F6]'
              : 'text-[#1C2421] hover:bg-[#F2F0EA]'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-9 h-9 flex items-center justify-center border-b border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-9 h-9 flex items-center justify-center border-b border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          title="Re-center on KNUST Obuasi Campus"
          aria-label="Re-center on KNUST Obuasi Campus"
          className="w-9 h-9 flex items-center justify-center text-[#14532D] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function AtlasMap(props: AtlasMapProps) {
  const {
    locations,
    selectedLocationId,
    bookmarks,
    spatialLayers,
    visibleLayerGroups,
    onToggleLayerGroup,
    onToggleSpatialLayer,
    basemapMode,
    onChangeBasemap,
    campusAnchor,
    onCampusAnchorResolved,
    onSelectLocation,
    onMapClickCoord,
    onMoveUserMarker,
    clickMode,
    routeState,
    onRouteSummary,
    measurePoints,
    nearbyRadiusMeters,
    overlay,
    calibrationActive,
    onUpdateOverlayBounds,
    flyToTarget,
    placesSearchTrigger,
    onPlacesSearchResults,
    onNotify,
  } = props;

  const anchorCoord = campusAnchor?.coordinates ?? OBUASI_REGIONAL_CAMERA_SEED;

  const selectedCoord = useMemo(() => {
    if (!selectedLocationId) return null;
    return locations.find((l) => l.id === selectedLocationId)?.coordinates ?? null;
  }, [locations, selectedLocationId]);

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      if (clickMode === 'inspect') return;
      if (e.detail.latLng) {
        onMapClickCoord({ lat: e.detail.latLng.lat, lng: e.detail.latLng.lng });
      }
    },
    [clickMode, onMapClickCoord]
  );

  const cursorHint =
    clickMode === 'measure' ||
    clickMode === 'add_marker' ||
    clickMode === 'reposition_marker' ||
    clickMode === 'pick_route_start' ||
    clickMode === 'pick_route_end' ||
    clickMode === 'calibrate_sw' ||
    clickMode === 'calibrate_ne';

  const handleFeatureSelect = useCallback(
    (name: string) => {
      const match = locations.find(
        (l) => l.name.toLowerCase() === name.toLowerCase() && l.coordinates
      );
      if (match) {
        onSelectLocation(match.id);
      }
    },
    [locations, onSelectLocation]
  );

  return (
    <div className={`relative w-full h-full ${cursorHint ? 'cursor-crosshair' : ''}`}>
      <GoogleMap
        mapId={GOOGLE_MAPS_MAP_ID}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={OBUASI_REGIONAL_CAMERA_SEED}
        defaultZoom={OBUASI_REGIONAL_ZOOM}
        mapTypeId={
          basemapMode === 'satellite'
            ? 'satellite'
            : basemapMode === 'hybrid'
            ? 'hybrid'
            : 'roadmap'
        }
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        onClick={handleMapClick}
        className="w-full h-full"
      >
        <PlacesBootstrap
          onResolved={onCampusAnchorResolved}
          searchTrigger={placesSearchTrigger}
          onSearchResults={onPlacesSearchResults}
          onNotify={onNotify}
          anchorCoord={anchorCoord}
        />

        <MapCameraController flyToTarget={flyToTarget} />

        <GeoJsonLayersOverlay
          layers={spatialLayers}
          onSelectFeatureName={handleFeatureSelect}
        />

        <GeoreferencedImageLayer
          overlay={overlay}
          calibrationActive={calibrationActive}
          onUpdateBounds={onUpdateOverlayBounds}
        />

        <ClusteredCampusMarkers
          locations={locations}
          selectedLocationId={selectedLocationId}
          bookmarks={bookmarks}
          onSelectLocation={onSelectLocation}
          onMoveUserMarker={onMoveUserMarker}
        />

        <RouteLayer routeState={routeState} onRouteSummary={onRouteSummary} />

        {routeState.origin && (
          <AdvancedMarker position={routeState.origin.coordinates} zIndex={600}>
            <div className="px-2 py-0.5 rounded-full bg-[#14532D] text-[#FAF9F6] text-[10px] font-bold border-2 border-[#FAF9F6] shadow-md whitespace-nowrap">
              A · Start
            </div>
          </AdvancedMarker>
        )}
        {routeState.destination && (
          <AdvancedMarker position={routeState.destination.coordinates} zIndex={600}>
            <div className="px-2 py-0.5 rounded-full bg-[#0F766E] text-[#FAF9F6] text-[10px] font-bold border-2 border-[#FAF9F6] shadow-md whitespace-nowrap">
              B · End
            </div>
          </AdvancedMarker>
        )}

        <SpatialMeasurementOverlays
          measurePoints={measurePoints}
          selectedCoord={selectedCoord}
          nearbyRadiusMeters={nearbyRadiusMeters}
        />

        <CartographicControls
          basemapMode={basemapMode}
          onChangeBasemap={onChangeBasemap}
          visibleLayerGroups={visibleLayerGroups}
          onToggleLayerGroup={onToggleLayerGroup}
          spatialLayers={spatialLayers}
          onToggleSpatialLayer={onToggleSpatialLayer}
          campusAnchorCoord={anchorCoord}
        />
      </GoogleMap>

      {/* Subtle field-guide caption + required OpenStreetMap attribution in bottom-left */}
      <div className="hidden sm:flex items-center gap-2 absolute left-3 bottom-3 z-10 px-2.5 py-1 rounded bg-[#FAF9F6]/92 backdrop-blur-sm border border-[#E2DFD7]/80 text-[11px] text-[#56635E]">
        <span className="font-hand text-sm text-[#14532D] leading-none pointer-events-none">Field Atlas</span>
        <span aria-hidden="true" className="pointer-events-none">·</span>
        <span className="font-mono font-tabular text-[10px] pointer-events-none">
          {anchorCoord.lat.toFixed(4)}°N, {Math.abs(anchorCoord.lng).toFixed(4)}°W
        </span>
        {spatialLayers.some((l) => l.provenance === 'osm_live') && (
          <>
            <span aria-hidden="true" className="pointer-events-none">·</span>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] hover:underline hover:text-[#14532D]"
            >
              © OpenStreetMap contributors
            </a>
          </>
        )}
      </div>

      {/* Quick clear calibration hint */}
      {calibrationActive && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1C2421] text-[#FAF9F6] text-xs shadow-lg">
          <RotateCcw className="w-3.5 h-3.5 text-[#B48A3E]" />
          <span>Drag SW and NE corner pins to align the overlay image</span>
        </div>
      )}
    </div>
  );
}
