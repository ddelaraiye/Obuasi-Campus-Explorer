import { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Bookmark,
  ExternalLink,
  Footprints,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Navigation,
  Phone,
  RefreshCw,
  Scale,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BasemapMode,
  CampusLocation,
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
  LatLng,
  PROVENANCE_META,
  RouteState,
  SpatialLayer,
} from '../types/atlas';
import { formatDistance, haversineDistanceMeters } from '../utils/geo';
import { trackEvent } from '../utils/analytics';
import { buildShareableUrl, buildWhatsAppShareUrl, shareStudentLink } from '../utils/share';
import { AtlasMap } from './AtlasMap';

type SortOption = 'distance' | 'rent' | 'name' | 'verified';

interface HostelFinderViewProps {
  campusAnchor: CampusLocation | null;
  hostels: HostelListing[];
  osmHostelLeads: CampusLocation[];
  osmHostelLeadsLoading: boolean;
  osmHostelLeadsError: string | null;
  osmHostelLeadsStale?: boolean;
  onLoadOsmHostelLeads: () => void;
  shortlistIds: string[];
  compareIds: string[];
  onToggleShortlist: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onClearCompare: () => void;
  viewMode: 'list' | 'map';
  onChangeViewMode: (mode: 'list' | 'map') => void;
  initialSearchQuery?: string;
  initialSelectedHostelId?: string | null;
  onClearInitialSelection?: () => void;
  onRequestRouteToHostel: (hostel: HostelListing, mode: 'WALKING' | 'DRIVING') => void;
  onOpenLeadOnMap: (lead: CampusLocation) => void;
  basemapMode: BasemapMode;
  onChangeBasemap: (mode: BasemapMode) => void;
  routeState: RouteState;
  onRouteSummary: (update: {
    distanceMeters: number | null;
    durationMillis: number | null;
    loading: boolean;
    error: string | null;
  }) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onReportHostel?: (hostel: HostelListing) => void;
}

function cleanPhoneHref(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, '');
  return cleaned.length >= 7 ? `tel:${cleaned}` : null;
}

function cleanWhatsAppHref(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return null;
  // Normalize Ghana local format 0XXXXXXXXX -> 233XXXXXXXXX
  const normalized = digits.startsWith('0') && digits.length === 10 ? `233${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export function HostelFinderView({
  campusAnchor,
  hostels,
  osmHostelLeads,
  osmHostelLeadsLoading,
  osmHostelLeadsError,
  osmHostelLeadsStale,
  onLoadOsmHostelLeads,
  shortlistIds,
  compareIds,
  onToggleShortlist,
  onToggleCompare,
  onClearCompare,
  viewMode,
  onChangeViewMode,
  initialSearchQuery,
  initialSelectedHostelId,
  onClearInitialSelection,
  onRequestRouteToHostel,
  onOpenLeadOnMap,
  basemapMode,
  onChangeBasemap,
  routeState,
  onRouteSummary,
  onNotify,
  onReportHostel,
}: HostelFinderViewProps) {
  const [search, setSearch] = useState(initialSearchQuery ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minRent, setMinRent] = useState('');
  const [maxRent, setMaxRent] = useState('');
  const [rentPeriod, setRentPeriod] = useState<HostelRentPeriod | ''>('');
  const [selectedRooms, setSelectedRooms] = useState<HostelRoomType[]>([]);
  const [selectedFacilities, setSelectedFacilities] = useState<HostelFacility[]>([]);
  const [neighbourhood, setNeighbourhood] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | null>(null);
  const [availabilityFilter, setAvailabilityFilter] = useState<HostelAvailability | ''>('');
  const [verificationFilter, setVerificationFilter] = useState<HostelVerificationStatus | ''>('');
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [selectedHostelId, setSelectedHostelId] = useState<string | null>(initialSelectedHostelId ?? null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<{ coord: LatLng; zoom?: number; nonce: number } | null>(null);

  // On-demand Gemini hostel summaries cached locally in component
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [summaryLoadingId, setSummaryLoadingId] = useState<string | null>(null);
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialSearchQuery !== undefined && initialSearchQuery) {
      setSearch(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    if (initialSelectedHostelId) {
      setSelectedHostelId(initialSelectedHostelId);
      onClearInitialSelection?.();
    }
  }, [initialSelectedHostelId, onClearInitialSelection]);

  const shortlistSet = useMemo(() => new Set(shortlistIds), [shortlistIds]);
  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const neighbourhoods = useMemo(() => {
    const vals = new Set<string>();
    hostels.forEach((h) => {
      if (h.neighbourhood) vals.add(h.neighbourhood);
    });
    return Array.from(vals).sort();
  }, [hostels]);

  const activeFilterCount =
    (minRent ? 1 : 0) +
    (maxRent ? 1 : 0) +
    (rentPeriod ? 1 : 0) +
    selectedRooms.length +
    selectedFacilities.length +
    (neighbourhood ? 1 : 0) +
    (maxDistanceKm !== null ? 1 : 0) +
    (availabilityFilter ? 1 : 0) +
    (verificationFilter ? 1 : 0);

  const enrichedHostels = useMemo(() => {
    return hostels.map((h) => ({
      hostel: h,
      distanceMeters:
        campusAnchor?.coordinates && h.coordinates
          ? haversineDistanceMeters(campusAnchor.coordinates, h.coordinates)
          : null,
    }));
  }, [hostels, campusAnchor]);

  const filteredHostels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minR = minRent.trim() ? Number(minRent) : null;
    const maxR = maxRent.trim() ? Number(maxRent) : null;

    const list = enrichedHostels.filter(({ hostel: h, distanceMeters }) => {
      if (q) {
        const hay = [
          h.name,
          h.description ?? '',
          h.neighbourhood ?? '',
          h.community ?? '',
          h.address ?? '',
          h.facilities.map((f) => HOSTEL_FACILITY_LABELS[f]).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (minR !== null && Number.isFinite(minR)) {
        if (h.rentAmount === null || h.rentAmount < minR) return false;
      }
      if (maxR !== null && Number.isFinite(maxR)) {
        if (h.rentAmount === null || h.rentAmount > maxR) return false;
      }
      if (rentPeriod && h.rentPeriod !== rentPeriod) return false;
      if (selectedRooms.length > 0 && !selectedRooms.every((r) => h.roomTypes.includes(r))) {
        return false;
      }
      if (selectedFacilities.length > 0 && !selectedFacilities.every((f) => h.facilities.includes(f))) {
        return false;
      }
      if (neighbourhood && h.neighbourhood !== neighbourhood) return false;
      if (maxDistanceKm !== null) {
        if (distanceMeters === null || distanceMeters > maxDistanceKm * 1000) return false;
      }
      if (availabilityFilter && h.availability !== availabilityFilter) return false;
      if (verificationFilter && h.verificationStatus !== verificationFilter) return false;
      return true;
    });

    // Missing price / distance / verification date ALWAYS sort last (never treated as 0!)
    return list.sort((a, b) => {
      if (sortBy === 'name') {
        return a.hostel.name.localeCompare(b.hostel.name);
      }
      if (sortBy === 'rent') {
        const ar = a.hostel.rentAmount;
        const br = b.hostel.rentAmount;
        if (ar === null && br === null) return a.hostel.name.localeCompare(b.hostel.name);
        if (ar === null) return 1;
        if (br === null) return -1;
        return ar - br;
      }
      if (sortBy === 'verified') {
        const av = a.hostel.lastVerifiedAt ? Date.parse(a.hostel.lastVerifiedAt) : null;
        const bv = b.hostel.lastVerifiedAt ? Date.parse(b.hostel.lastVerifiedAt) : null;
        if (av === null && bv === null) return a.hostel.name.localeCompare(b.hostel.name);
        if (av === null) return 1;
        if (bv === null) return -1;
        return bv - av;
      }
      // distance
      const ad = a.distanceMeters;
      const bd = b.distanceMeters;
      if (ad === null && bd === null) return a.hostel.name.localeCompare(b.hostel.name);
      if (ad === null) return 1;
      if (bd === null) return -1;
      return ad - bd;
    });
  }, [
    enrichedHostels,
    search,
    minRent,
    maxRent,
    rentPeriod,
    selectedRooms,
    selectedFacilities,
    neighbourhood,
    maxDistanceKm,
    availabilityFilter,
    verificationFilter,
    sortBy,
  ]);

  const selectedHostelEntry = useMemo(
    () => enrichedHostels.find((e) => e.hostel.id === selectedHostelId) ?? null,
    [enrichedHostels, selectedHostelId]
  );

  const comparedEntries = useMemo(
    () => enrichedHostels.filter((e) => compareSet.has(e.hostel.id)).slice(0, 3),
    [enrichedHostels, compareSet]
  );

  // Convert mapped hostels + OSM accommodation leads into CampusLocation markers for AtlasMap
  const mapLocations = useMemo<CampusLocation[]>(() => {
    const mappedHostels: CampusLocation[] = filteredHostels
      .filter((e) => e.hostel.coordinates !== null)
      .map(({ hostel: h }) => ({
        id: h.id,
        name: h.name,
        category: 'accommodation' as const,
        coordinates: h.coordinates,
        provenance: h.provenance,
        description: h.description ?? 'Student hostel listing.',
        campusZone: h.neighbourhood ?? undefined,
        facilities: h.facilities.map((f) => HOSTEL_FACILITY_LABELS[f]),
        address: h.address ?? undefined,
        sourceRef: h.sourceReference ?? undefined,
        updatedAt: h.updatedAt,
      }));
    return [...mappedHostels, ...osmHostelLeads];
  }, [filteredHostels, osmHostelLeads]);

  const emptyLayers = useMemo<SpatialLayer[]>(() => [], []);

  const clearAllFilters = () => {
    setMinRent('');
    setMaxRent('');
    setRentPeriod('');
    setSelectedRooms([]);
    setSelectedFacilities([]);
    setNeighbourhood('');
    setMaxDistanceKm(null);
    setAvailabilityFilter('');
    setVerificationFilter('');
  };

  const handleGenerateHostelSummary = async (h: HostelListing, distanceMeters: number | null) => {
    setSummaryLoadingId(h.id);
    setSummaryErrors((prev) => {
      const next = { ...prev };
      delete next[h.id];
      return next;
    });
    try {
      const res = await fetch('/api/gemini/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'hostel_summary',
          location: {
            name: h.name,
            categoryLabel: 'Student Accommodation',
            provenanceLabel: PROVENANCE_META[h.provenance].label,
            verificationStatus: h.verificationStatus,
            description: h.description ?? '',
            neighbourhood: h.neighbourhood ?? h.community ?? '',
            facilities: h.facilities.map((f) => HOSTEL_FACILITY_LABELS[f]),
            rentAmount: h.rentAmount,
            rentPeriod: h.rentPeriod ? HOSTEL_RENT_PERIOD_LABELS[h.rentPeriod] : null,
            availability: HOSTEL_AVAILABILITY_META[h.availability].label,
            lastVerifiedAt: h.lastVerifiedAt,
            coordinates: h.coordinates,
          },
          nearby:
            distanceMeters !== null && campusAnchor
              ? [{ name: campusAnchor.name, category: 'Campus', distanceMeters }]
              : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate hostel summary.');
      setSummaries((prev) => ({ ...prev, [h.id]: String(data.answer ?? '') }));
    } catch (err) {
      setSummaryErrors((prev) => ({
        ...prev,
        [h.id]: err instanceof Error ? err.message : 'Unable to generate summary.',
      }));
    } finally {
      setSummaryLoadingId(null);
    }
  };

  const selectHostel = (entry: { hostel: HostelListing }) => {
    setSelectedHostelId(entry.hostel.id);
    trackEvent('hostel_detail_viewed', {
      hostelId: entry.hostel.id,
      verificationStatus: entry.hostel.verificationStatus,
      hasCoords: Boolean(entry.hostel.coordinates),
    });
    if (entry.hostel.coordinates) {
      setFlyToTarget({ coord: entry.hostel.coordinates, zoom: 16, nonce: Date.now() });
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
      {/* Top Toolbar */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] shrink-0 space-y-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#1C2421] leading-tight">
              Hostel Finder
            </h1>
            <p className="text-[12.5px] text-[#56635E] font-tabular">
              {filteredHostels.length} listing{filteredHostels.length === 1 ? '' : 's'} · Obuasi accommodation up to 5 km from campus
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* List / Map segmented switcher */}
            <div className="flex items-center p-0.5 bg-[#F2F0EA] rounded-lg border border-[#E2DFD7]">
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => onChangeViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-semibold cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-[#14532D] shadow-sm' : 'text-[#56635E]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'map'}
                onClick={() => onChangeViewMode('map')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12.5px] font-semibold cursor-pointer ${
                  viewMode === 'map' ? 'bg-white text-[#14532D] shadow-sm' : 'text-[#56635E]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Map</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onLoadOsmHostelLeads}
              disabled={osmHostelLeadsLoading}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#1C2421] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${osmHostelLeadsLoading ? 'animate-spin' : ''}`} />
              <span>{osmHostelLeadsLoading ? 'Scanning...' : 'Scan 5 km OSM Leads'}</span>
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#56635E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hostel name, neighbourhood, facility..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-white border border-[#E2DFD7] text-[13px] focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort hostels"
            className="h-10 px-3 rounded-lg bg-white border border-[#E2DFD7] text-[12.5px] font-semibold text-[#1C2421] cursor-pointer"
          >
            <option value="distance">Sort: Distance</option>
            <option value="rent">Sort: Rent (low to high)</option>
            <option value="name">Sort: Name</option>
            <option value="verified">Sort: Last verified</option>
          </select>

          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}
            className={`h-10 px-3.5 rounded-lg border text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-[#E9F2EC] border-[#BBD6C3] text-[#14532D]'
                : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="h-10 px-3.5 rounded-lg bg-[#14532D] text-[#FAF9F6] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Compare ({compareIds.length}/3)</span>
            </button>
          )}
        </div>

        {/* Collapsible Filters Panel */}
        {filtersOpen && (
          <div className="max-w-7xl mx-auto p-4 rounded-xl bg-white border border-[#E2DFD7] space-y-4 text-[12.5px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Min Rent (GHS)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minRent}
                  onChange={(e) => setMinRent(e.target.value)}
                  placeholder="Any"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Max Rent (GHS)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxRent}
                  onChange={(e) => setMaxRent(e.target.value)}
                  placeholder="Any"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Rent Period
                </label>
                <select
                  value={rentPeriod}
                  onChange={(e) => setRentPeriod(e.target.value as HostelRentPeriod | '')}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white"
                >
                  <option value="">Any period</option>
                  {(Object.keys(HOSTEL_RENT_PERIOD_LABELS) as HostelRentPeriod[]).map((p) => (
                    <option key={p} value={p}>
                      {HOSTEL_RENT_PERIOD_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Availability
                </label>
                <select
                  value={availabilityFilter}
                  onChange={(e) => setAvailabilityFilter(e.target.value as HostelAvailability | '')}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white"
                >
                  <option value="">Any status</option>
                  {(Object.keys(HOSTEL_AVAILABILITY_META) as HostelAvailability[]).map((a) => (
                    <option key={a} value={a}>
                      {HOSTEL_AVAILABILITY_META[a].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Max Distance
                </label>
                <select
                  value={maxDistanceKm ?? ''}
                  onChange={(e) => setMaxDistanceKm(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white"
                >
                  <option value="">Any distance</option>
                  <option value="1">Within 1 km</option>
                  <option value="2">Within 2 km</option>
                  <option value="3">Within 3 km</option>
                  <option value="5">Within 5 km</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Verification Status
                </label>
                <select
                  value={verificationFilter}
                  onChange={(e) => setVerificationFilter(e.target.value as HostelVerificationStatus | '')}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white"
                >
                  <option value="">All statuses</option>
                  {(Object.keys(HOSTEL_VERIFICATION_META) as HostelVerificationStatus[]).map((v) => (
                    <option key={v} value={v}>
                      {HOSTEL_VERIFICATION_META[v].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Neighbourhood
                </label>
                <select
                  value={neighbourhood}
                  onChange={(e) => setNeighbourhood(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white"
                >
                  <option value="">All neighbourhoods</option>
                  {neighbourhoods.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11.5px] font-semibold text-[#56635E]">Room Configuration</div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(HOSTEL_ROOM_TYPE_LABELS) as HostelRoomType[]).map((room) => {
                  const active = selectedRooms.includes(room);
                  return (
                    <button
                      key={room}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedRooms((prev) =>
                          prev.includes(room) ? prev.filter((r) => r !== room) : [...prev, room]
                        )
                      }
                      className={`px-2.5 py-1 rounded-md border text-[11.5px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-[#FAF9F6] text-[#56635E] border-[#E2DFD7]'
                      }`}
                    >
                      {HOSTEL_ROOM_TYPE_LABELS[room]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11.5px] font-semibold text-[#56635E]">Facilities</div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(HOSTEL_FACILITY_LABELS) as HostelFacility[]).map((fac) => {
                  const active = selectedFacilities.includes(fac);
                  return (
                    <button
                      key={fac}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedFacilities((prev) =>
                          prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]
                        )
                      }
                      className={`px-2.5 py-1 rounded-md border text-[11.5px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-[#FAF9F6] text-[#56635E] border-[#E2DFD7]'
                      }`}
                    >
                      {HOSTEL_FACILITY_LABELS[fac]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#EAE7DF]">
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[12px] font-semibold text-[#9E2A2B] hover:underline cursor-pointer"
              >
                Clear all filters
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[#14532D] text-white text-[12px] font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area: List View OR Map View + Profile Panel */}
      <div className="relative flex-1 flex overflow-hidden min-h-0">
        {viewMode === 'list' ? (
          <div className="flex-1 overflow-y-auto atlas-scroll pb-24 md:pb-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-8">
              {/* Structured Hostel Listings */}
              {filteredHostels.length === 0 ? (
                <div className="p-8 rounded-xl bg-[#F2F0EA] border border-[#E2DFD7] text-center space-y-2.5">
                  <BedDouble className="w-7 h-7 text-[#8B9792] mx-auto" />
                  <h2 className="text-[16px] font-bold text-[#1C2421]">
                    No hostel listings match your filters
                  </h2>
                  <p className="text-[13px] text-[#56635E] max-w-md mx-auto">
                    Try clearing a filter or scan Obuasi within 5 km to view unverified OpenStreetMap accommodation leads.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="px-4 py-2 rounded-lg bg-white border border-[#E2DFD7] text-[12.5px] font-semibold cursor-pointer"
                      >
                        Clear filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLoadOsmHostelLeads}
                      className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-[12.5px] font-semibold cursor-pointer"
                    >
                      Scan 5 km OSM Leads
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredHostels.map((entry) => {
                    const { hostel: h, distanceMeters } = entry;
                    const verif = HOSTEL_VERIFICATION_META[h.verificationStatus];
                    const avail = HOSTEL_AVAILABILITY_META[h.availability];
                    const saved = shortlistSet.has(h.id);
                    const comparing = compareSet.has(h.id);
                    const selected = selectedHostelId === h.id;

                    return (
                      <article
                        key={h.id}
                        className={`rounded-xl bg-white border transition-colors overflow-hidden flex flex-col ${
                          selected ? 'border-[#B48A3E] ring-1 ring-[#B48A3E]/40' : 'border-[#E2DFD7]'
                        }`}
                      >
                        {/* Genuine image only when uploaded — otherwise clean typographic frame */}
                        <button
                          type="button"
                          onClick={() => selectHostel(entry)}
                          className="relative h-36 w-full text-left overflow-hidden cursor-pointer bg-[#F2F0EA]"
                        >
                          {h.images[0] ? (
                            <img
                              src={h.images[0]}
                              alt={h.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#56635E] px-4 text-center">
                              <BedDouble className="w-6 h-6 text-[#8B9792]" strokeWidth={1.5} />
                              <span className="text-[11.5px]">No verified photo supplied</span>
                            </div>
                          )}
                        </button>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="text-[11.5px] font-semibold flex flex-wrap items-center gap-x-1.5">
                              <span style={{ color: verif.color }}>{verif.shortLabel}</span>
                              <span aria-hidden="true" className="text-[#9CA7A2]">·</span>
                              <span style={{ color: avail.color }}>{avail.label}</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => selectHostel(entry)}
                              className="text-left block w-full cursor-pointer"
                            >
                              <h2 className="text-[16px] font-bold text-[#1C2421] leading-snug hover:text-[#14532D]">
                                {h.name}
                              </h2>
                            </button>

                            <p className="text-[12.5px] text-[#56635E]">
                              {h.neighbourhood ?? h.community ?? 'Obuasi area'}
                              {distanceMeters !== null ? (
                                <span className="font-mono font-tabular">
                                  {' · '}
                                  {formatDistance(distanceMeters)} from campus
                                </span>
                              ) : (
                                ' · Location pending confirmation'
                              )}
                            </p>

                            <div className="text-[13.5px] font-bold text-[#1C2421] font-mono font-tabular pt-0.5">
                              {h.rentAmount !== null ? (
                                <>
                                  GHS {h.rentAmount.toLocaleString()}
                                  {h.rentPeriod && (
                                    <span className="font-sans font-normal text-[12px] text-[#56635E]">
                                      {' '}
                                      {HOSTEL_RENT_PERIOD_LABELS[h.rentPeriod]}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="font-sans font-normal text-[12.5px] text-[#56635E]">
                                  Rent not confirmed
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-[#EAE7DF] flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => selectHostel(entry)}
                              className="text-[12.5px] font-semibold text-[#14532D] hover:underline cursor-pointer"
                            >
                              View details
                            </button>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-pressed={comparing}
                                onClick={() => onToggleCompare(h.id)}
                                className={`px-2.5 py-1 rounded-md border text-[11.5px] font-semibold cursor-pointer ${
                                  comparing
                                    ? 'bg-[#14532D] text-white border-[#14532D]'
                                    : 'bg-white text-[#56635E] border-[#E2DFD7] hover:text-[#1C2421]'
                                }`}
                              >
                                {comparing ? 'Added' : 'Compare'}
                              </button>
                              <button
                                type="button"
                                aria-pressed={saved}
                                aria-label={saved ? 'Remove from shortlist' : 'Shortlist hostel'}
                                onClick={() => onToggleShortlist(h.id)}
                                className={`p-1.5 rounded-md border cursor-pointer ${
                                  saved
                                    ? 'bg-[#F7F1E3] border-[#B48A3E]/50 text-[#7A5B21]'
                                    : 'bg-white border-[#E2DFD7] text-[#56635E]'
                                }`}
                              >
                                <Bookmark className="w-3.5 h-3.5" fill={saved ? 'currentColor' : 'none'} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Official KOSASS Companion Notice */}
              <div className="p-4 rounded-xl bg-[#EAF0F6] border border-[#CBD6E2] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12.5px]">
                <div className="space-y-0.5 text-[#1C2421]">
                  <div className="font-bold">Official KNUST accommodation portal (KOSASS)</div>
                  <p className="text-[#455A64]">
                    Always cross-check recognized Obuasi hostels and official payment guidance on KOSASS before making any deposit.
                  </p>
                </div>
                <a
                  href="https://kosass.knust.edu.gh/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#CBD6E2] font-semibold text-[#1E3A5F] hover:bg-[#F4F7FA] whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <span>Open KOSASS</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* OSM Accommodation Leads (5 km Obuasi discovery — clearly separated as unverified!) */}
              <section className="space-y-3 pt-4 border-t border-[#E2DFD7]">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-bold text-[#1C2421]">
                      Unverified Accommodation Leads in Obuasi (OpenStreetMap)
                    </h2>
                    <p className="text-[12.5px] text-[#56635E]">
                      Mapped hostels, guesthouses, and residential landmarks within 5 km. An OSM tag does not confirm student hostel suitability, price, or availability.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onLoadOsmHostelLeads}
                    disabled={osmHostelLeadsLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#1C2421] disabled:opacity-60 cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${osmHostelLeadsLoading ? 'animate-spin' : ''}`} />
                    <span>{osmHostelLeadsLoading ? 'Scanning...' : osmHostelLeads.length > 0 ? 'Refresh 5 km Scan' : 'Scan 5 km Obuasi'}</span>
                  </button>
                </div>

                {(osmHostelLeadsError || osmHostelLeadsStale) && (
                  <p className="p-3 rounded-lg bg-[#F7F1E3] border border-[#E5D6B2] text-[12px] text-[#6E521C]">
                    {osmHostelLeadsError ?? 'Showing cached OSM leads while Overpass is busy.'}
                  </p>
                )}

                {osmHostelLeads.length > 0 && (
                  <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
                    {osmHostelLeads.map((lead) => {
                      const dist =
                        campusAnchor?.coordinates && lead.coordinates
                          ? haversineDistanceMeters(campusAnchor.coordinates, lead.coordinates)
                          : null;
                      return (
                        <div
                          key={lead.id}
                          className="py-3 px-1 flex items-center justify-between gap-4 hover:bg-[#F2F0EA]/60"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[13.5px] text-[#1C2421] truncate">
                              {lead.name}
                            </div>
                            <div className="text-[11.5px] text-[#56635E]">
                              OpenStreetMap lead (unverified)
                              {dist !== null && (
                                <span className="font-mono font-tabular">
                                  {' · '}
                                  {formatDistance(dist)} from campus
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenLeadOnMap(lead)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12px] font-semibold text-[#0F766E] cursor-pointer shrink-0"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Locate</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div className="relative flex-1 h-full min-w-0">
            <AtlasMap
              locations={mapLocations}
              selectedLocationId={selectedHostelId}
              bookmarks={shortlistIds}
              spatialLayers={emptyLayers}
              visibleLayerGroups={{
                academic: true,
                facilities: true,
                accommodation: true,
                transport: true,
                amenities: true,
                outdoor: true,
              }}
              onToggleLayerGroup={() => {}}
              onToggleSpatialLayer={() => {}}
              basemapMode={basemapMode}
              onChangeBasemap={onChangeBasemap}
              campusAnchor={campusAnchor}
              onCampusAnchorResolved={() => {}}
              onSelectLocation={(id) => {
                const found = hostels.find((h) => h.id === id);
                if (found) {
                  setSelectedHostelId(found.id);
                } else {
                  const lead = osmHostelLeads.find((l) => l.id === id);
                  if (lead) onOpenLeadOnMap(lead);
                }
              }}
              onMapClickCoord={() => {}}
              onMoveUserMarker={() => {}}
              clickMode="inspect"
              routeState={routeState}
              onRouteSummary={onRouteSummary}
              measurePoints={[]}
              nearbyRadiusMeters={null}
              overlay={null}
              calibrationActive={false}
              onUpdateOverlayBounds={() => {}}
              flyToTarget={flyToTarget}
              placesSearchTrigger={null}
              onPlacesSearchResults={() => {}}
              onNotify={onNotify}
            />
          </div>
        )}

        {/* Hostel Profile Side Drawer / Mobile Sheet */}
        {selectedHostelEntry && (
          <aside
            aria-label={`Hostel details for ${selectedHostelEntry.hostel.name}`}
            className="fixed md:relative inset-x-0 md:inset-x-auto bottom-14 md:bottom-auto md:top-0 z-30 w-full md:w-[390px] lg:w-[420px] max-h-[70vh] md:max-h-none md:h-full bg-[#FAF9F6] border-t md:border-t-0 md:border-l border-[#E2DFD7] shadow-2xl md:shadow-none flex flex-col shrink-0"
          >
            {(() => {
              const { hostel: h, distanceMeters } = selectedHostelEntry;
              const verif = HOSTEL_VERIFICATION_META[h.verificationStatus];
              const avail = HOSTEL_AVAILABILITY_META[h.availability];
              const phoneHref = cleanPhoneHref(h.contactDetails.phone);
              const waHref = cleanWhatsAppHref(h.contactDetails.whatsapp);
              const saved = shortlistSet.has(h.id);
              const comparing = compareSet.has(h.id);

              return (
                <>
                  <div className="px-5 pt-4 pb-3 border-b border-[#E2DFD7] shrink-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold flex flex-wrap gap-x-1.5 mb-0.5">
                          <span style={{ color: verif.color }}>{verif.label}</span>
                          <span aria-hidden="true" className="text-[#9CA7A2]">·</span>
                          <span style={{ color: avail.color }}>{avail.label}</span>
                        </div>
                        <h2 className="text-[19px] font-bold text-[#1C2421] leading-snug">
                          {h.name}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedHostelId(null)}
                        aria-label="Close hostel profile"
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-[#56635E] hover:bg-[#F2F0EA] cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={saved}
                        onClick={() => onToggleShortlist(h.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold border cursor-pointer ${
                          saved
                            ? 'bg-[#F7F1E3] border-[#B48A3E]/50 text-[#7A5B21]'
                            : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" fill={saved ? 'currentColor' : 'none'} />
                        <span>{saved ? 'Shortlisted' : 'Shortlist'}</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={comparing}
                        onClick={() => onToggleCompare(h.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold border cursor-pointer ${
                          comparing
                            ? 'bg-[#14532D] border-[#14532D] text-white'
                            : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
                        }`}
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>{comparing ? 'In comparison' : 'Compare'}</span>
                      </button>
                      {h.coordinates && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              trackEvent('hostel_directions_clicked', { hostelId: h.id, mode: 'WALKING' });
                              onRequestRouteToHostel(h, 'WALKING');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0F766E] text-white text-[12px] font-semibold cursor-pointer"
                          >
                            <Footprints className="w-3.5 h-3.5" />
                            <span>Walk</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              trackEvent('hostel_directions_clicked', { hostelId: h.id, mode: 'DRIVING' });
                              onRequestRouteToHostel(h, 'DRIVING');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2DFD7] text-[#1C2421] text-[12px] font-semibold cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>Drive</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const shareUrl = buildShareableUrl('hostels', { hostelId: h.id });
                          const res = await shareStudentLink({
                            title: h.name,
                            text: `${h.name} on KNUST Obuasi Student Map`,
                            url: shareUrl,
                          });
                          trackEvent('place_shared', { kind: 'hostel', method: res });
                          if (res === 'clipboard') onNotify('Copied hostel link to clipboard.', 'success');
                          else if (res === 'failed') onNotify('Could not copy link automatically.', 'error');
                        }}
                        title="Share hostel link"
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-white border border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] text-[12px] font-semibold cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={buildWhatsAppShareUrl(
                          h.name,
                          buildShareableUrl('hostels', { hostelId: h.id }),
                          'Viewed on KNUST Obuasi Student Map'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackEvent('place_shared', { kind: 'hostel', method: 'whatsapp' })}
                        title="Share via WhatsApp"
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-white border border-[#E2DFD7] text-[#0F766E] hover:bg-[#E6F4F2] text-[12px] font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                      {onReportHostel && (
                        <button
                          type="button"
                          onClick={() => onReportHostel(h)}
                          title="Report incorrect or outdated hostel info"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-white border border-[#E2DFD7] text-[#56635E] hover:text-[#0F766E] text-[12px] font-semibold cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto atlas-scroll px-5 py-4 space-y-5 text-[13.5px]">
                    {/* Photos (only when real assets exist) */}
                    {h.images.length > 0 && (
                      <div className="grid grid-cols-1 gap-2">
                        <img
                          src={h.images[0]}
                          alt={h.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-44 object-cover rounded-xl border border-[#E2DFD7]"
                        />
                        {h.images.length > 1 && (
                          <div className="grid grid-cols-3 gap-2">
                            {h.images.slice(1, 4).map((img, i) => (
                              <img
                                key={i}
                                src={img}
                                alt={`${h.name} photo ${i + 2}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-20 object-cover rounded-lg border border-[#E2DFD7]"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-[#1C2421] leading-relaxed">
                      {h.description ?? 'No public description recorded yet.'}
                    </p>

                    {/* Rent Section */}
                    <section className="space-y-1.5 pt-3 border-t border-[#EAE7DF]">
                      <h3 className="text-[12.5px] font-bold text-[#1C2421]">Rent & Charges</h3>
                      <div className="text-[16px] font-bold font-mono font-tabular text-[#14532D]">
                        {h.rentAmount !== null ? (
                          <>
                            GHS {h.rentAmount.toLocaleString()}
                            {h.rentPeriod && (
                              <span className="font-sans font-normal text-[12.5px] text-[#56635E]">
                                {' '}
                                {HOSTEL_RENT_PERIOD_LABELS[h.rentPeriod]}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="font-sans font-normal text-[13px] text-[#56635E]">
                            Not yet confirmed
                          </span>
                        )}
                      </div>
                      {h.additionalCharges && (
                        <p className="text-[12.5px] text-[#56635E]">
                          Additional charges: {h.additionalCharges}
                        </p>
                      )}
                      <p className="text-[11.5px] text-[#56635E]">
                        Price last verified: {h.lastPriceVerifiedAt ? h.lastPriceVerifiedAt.slice(0, 10) : 'Unconfirmed'}
                      </p>
                    </section>

                    {/* Key Details */}
                    <dl className="divide-y divide-[#EAE7DF] border-t border-b border-[#EAE7DF] text-[12.5px]">
                      <div className="py-2 flex justify-between gap-4">
                        <dt className="text-[#56635E]">Neighbourhood</dt>
                        <dd className="text-[#1C2421] font-semibold text-right">
                          {h.neighbourhood ?? h.community ?? 'Unconfirmed'}
                        </dd>
                      </div>
                      <div className="py-2 flex justify-between gap-4">
                        <dt className="text-[#56635E]">Distance to campus</dt>
                        <dd className="font-mono font-tabular text-[#1C2421] text-right">
                          {distanceMeters !== null ? formatDistance(distanceMeters) : 'Coordinates pending'}
                        </dd>
                      </div>
                      <div className="py-2 flex justify-between gap-4">
                        <dt className="text-[#56635E]">Availability confirmed</dt>
                        <dd className="text-[#1C2421] text-right">
                          {h.availabilityConfirmedAt ? h.availabilityConfirmedAt.slice(0, 10) : 'Unconfirmed'}
                        </dd>
                      </div>
                      <div className="py-2 flex justify-between gap-4">
                        <dt className="text-[#56635E]">Room types</dt>
                        <dd className="text-[#1C2421] text-right">
                          {h.roomTypes.length > 0
                            ? h.roomTypes.map((r) => HOSTEL_ROOM_TYPE_LABELS[r]).join(', ')
                            : 'Not recorded'}
                        </dd>
                      </div>
                      {h.furnishing && (
                        <div className="py-2 flex justify-between gap-4">
                          <dt className="text-[#56635E]">Furnishing</dt>
                          <dd className="text-[#1C2421] text-right">{h.furnishing}</dd>
                        </div>
                      )}
                      {h.address && (
                        <div className="py-2 flex justify-between gap-4">
                          <dt className="text-[#56635E]">Address</dt>
                          <dd className="text-[#1C2421] text-right">{h.address}</dd>
                        </div>
                      )}
                      <div className="py-2 flex justify-between gap-4">
                        <dt className="text-[#56635E]">Last verified</dt>
                        <dd className="text-[#1C2421] text-right">
                          {h.lastVerifiedAt ? h.lastVerifiedAt.slice(0, 10) : 'Awaiting verification'}
                        </dd>
                      </div>
                    </dl>

                    {/* Facilities */}
                    <section className="space-y-1.5">
                      <h3 className="text-[12.5px] font-bold text-[#1C2421]">Recorded Facilities</h3>
                      {h.facilities.length > 0 || h.otherAmenities.length > 0 ? (
                        <ul className="list-disc pl-5 text-[12.5px] text-[#1C2421] space-y-0.5">
                          {h.facilities.map((f) => (
                            <li key={f}>{HOSTEL_FACILITY_LABELS[f]}</li>
                          ))}
                          {h.otherAmenities.map((a, idx) => (
                            <li key={`other-${idx}`}>{a}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[12.5px] text-[#56635E]">
                          Facilities have not yet been verified for this listing.
                        </p>
                      )}
                    </section>

                    {/* Contact */}
                    <section className="space-y-2 pt-3 border-t border-[#EAE7DF]">
                      <h3 className="text-[12.5px] font-bold text-[#1C2421]">Public Contact Details</h3>
                      {phoneHref || waHref ? (
                        <div className="flex flex-wrap gap-2">
                          {phoneHref && (
                            <a
                              href={phoneHref}
                              onClick={() => trackEvent('hostel_contact_clicked', { hostelId: h.id, channel: 'phone' })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532D] text-white text-[12px] font-semibold"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{h.contactDetails.phone}</span>
                            </a>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackEvent('hostel_contact_clicked', { hostelId: h.id, channel: 'whatsapp' })}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-[12px] font-semibold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <p className="text-[12.5px] text-[#56635E]">
                          No verified public telephone or WhatsApp number recorded yet.
                        </p>
                      )}
                      {h.contactDetails.notes && (
                        <p className="text-[12px] text-[#56635E]">{h.contactDetails.notes}</p>
                      )}
                    </section>

                    {/* On-demand Gemini Hostel Summary */}
                    <section className="pt-3 border-t border-[#EAE7DF] space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[12.5px] font-bold text-[#1C2421] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                          <span>Listing Summary</span>
                        </h3>
                        <button
                          type="button"
                          disabled={summaryLoadingId === h.id}
                          onClick={() => void handleGenerateHostelSummary(h, distanceMeters)}
                          className="text-[12px] font-semibold text-[#0F766E] hover:underline disabled:opacity-50 cursor-pointer"
                        >
                          {summaryLoadingId === h.id ? 'Checking...' : summaries[h.id] ? 'Refresh' : 'Summarise'}
                        </button>
                      </div>
                      {summaryLoadingId === h.id && (
                        <div className="flex items-center gap-2 text-[12px] text-[#56635E]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                          <span>Reviewing known record details...</span>
                        </div>
                      )}
                      {summaryErrors[h.id] && (
                        <p className="text-[12px] text-[#9E2A2B]">{summaryErrors[h.id]}</p>
                      )}
                      {summaries[h.id] && (
                        <p className="text-[12.5px] text-[#1C2421] bg-[#F2F0EA] p-3 rounded-lg leading-relaxed">
                          {summaries[h.id]}
                        </p>
                      )}
                    </section>
                  </div>
                </>
              );
            })()}
          </aside>
        )}
      </div>

      {/* Side-by-Side Comparison Modal (up to 3 hostels) */}
      {compareOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1C2421]/45 flex items-center justify-center p-4"
          onClick={() => setCompareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Compare shortlisted hostels"
            className="w-full max-w-4xl max-h-[85vh] bg-[#FAF9F6] border border-[#E2DFD7] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[#1C2421]">Compare Hostels</h2>
                <p className="text-[12px] text-[#56635E]">
                  Factual comparison only — no ratings or invented rankings
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClearCompare}
                  className="text-[12px] font-semibold text-[#9E2A2B] hover:underline cursor-pointer"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label="Close comparison"
                  className="p-1.5 rounded-lg hover:bg-[#F2F0EA] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto atlas-scroll p-5">
              {comparedEntries.length === 0 ? (
                <p className="text-[13px] text-[#56635E] text-center py-8">
                  Select up to three hostels to compare side by side.
                </p>
              ) : (
                <table className="w-full border-collapse text-[12.5px] min-w-[520px]">
                  <thead>
                    <tr className="border-b border-[#E2DFD7]">
                      <th className="text-left py-2.5 pr-4 text-[#56635E] font-semibold w-40">
                        Feature
                      </th>
                      {comparedEntries.map(({ hostel: h }) => (
                        <th key={h.id} className="text-left py-2.5 px-3 font-bold text-[#1C2421]">
                          <div className="flex items-center justify-between gap-2">
                            <span>{h.name}</span>
                            <button
                              type="button"
                              onClick={() => onToggleCompare(h.id)}
                              aria-label={`Remove ${h.name} from comparison`}
                              className="text-[#8B9792] hover:text-[#9E2A2B] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE7DF]">
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Rent (GHS)</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3 font-mono font-tabular">
                          {h.rentAmount !== null ? `GHS ${h.rentAmount.toLocaleString()}` : 'Unconfirmed'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Payment Period</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">
                          {h.rentPeriod ? HOSTEL_RENT_PERIOD_LABELS[h.rentPeriod] : 'Unconfirmed'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Distance to Campus</td>
                      {comparedEntries.map(({ hostel: h, distanceMeters }) => (
                        <td key={h.id} className="py-2.5 px-3 font-mono font-tabular">
                          {distanceMeters !== null ? formatDistance(distanceMeters) : 'Unplaced'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Room Types</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">
                          {h.roomTypes.length > 0
                            ? h.roomTypes.map((r) => HOSTEL_ROOM_TYPE_LABELS[r]).join(', ')
                            : 'Not recorded'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Facilities</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">
                          {h.facilities.length > 0
                            ? h.facilities.map((f) => HOSTEL_FACILITY_LABELS[f]).join(', ')
                            : 'Not verified'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Furnishing</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">{h.furnishing ?? 'Not recorded'}</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Availability</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">
                          <span style={{ color: HOSTEL_AVAILABILITY_META[h.availability].color }}>
                            {HOSTEL_AVAILABILITY_META[h.availability].label}
                          </span>
                          {h.availabilityConfirmedAt && (
                            <span className="block text-[11px] text-[#56635E]">
                              {h.availabilityConfirmedAt.slice(0, 10)}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-4 text-[#56635E] font-semibold">Verification</td>
                      {comparedEntries.map(({ hostel: h }) => (
                        <td key={h.id} className="py-2.5 px-3">
                          <span style={{ color: HOSTEL_VERIFICATION_META[h.verificationStatus].color }}>
                            {HOSTEL_VERIFICATION_META[h.verificationStatus].label}
                          </span>
                          <span className="block text-[11px] text-[#56635E]">
                            {h.lastVerifiedAt ? h.lastVerifiedAt.slice(0, 10) : 'No verification date'}
                          </span>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
