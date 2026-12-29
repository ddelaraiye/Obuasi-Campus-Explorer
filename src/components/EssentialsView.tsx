import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquarePlus,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  CampusLocation,
  PROVENANCE_META,
} from '../types/atlas';
import { formatDistance, haversineDistanceMeters } from '../utils/geo';

export type EssentialGroup =
  | 'all'
  | 'food'
  | 'printing'
  | 'shopping'
  | 'transport'
  | 'finance'
  | 'health'
  | 'digital';

const ESSENTIAL_GROUPS: Array<{ id: EssentialGroup; label: string; searchHint: string }> = [
  { id: 'all', label: 'All Services', searchHint: 'student services Obuasi' },
  { id: 'food', label: 'Food & Dining', searchHint: 'restaurants and food near KNUST Obuasi Campus' },
  { id: 'printing', label: 'Printing & Stationery', searchHint: 'printing photocopying stationery Obuasi' },
  { id: 'shopping', label: 'Shops & Groceries', searchHint: 'supermarket grocery shop Obuasi' },
  { id: 'transport', label: 'Transport', searchHint: 'bus station taxi transport Obuasi' },
  { id: 'finance', label: 'Banks & ATMs', searchHint: 'bank ATM Obuasi' },
  { id: 'health', label: 'Health & Pharmacy', searchHint: 'pharmacy clinic hospital Obuasi' },
  { id: 'digital', label: 'Internet & Digital', searchHint: 'internet cafe mobile shop Obuasi' },
];

function classifyEssential(loc: CampusLocation): EssentialGroup | null {
  const name = loc.name.toLowerCase();
  const fac = loc.facilities.join(' ').toLowerCase();
  const raw = loc.rawProperties ?? {};
  const amenity = String(raw.amenity ?? '').toLowerCase();
  const shop = String(raw.shop ?? '').toLowerCase();

  if (
    loc.category === 'dining' ||
    ['restaurant', 'fast_food', 'cafe'].includes(amenity) ||
    /restaurant|cafe|food|chop|eatery|waakye|bakery/.test(name)
  ) {
    return 'food';
  }
  if (
    ['copyshop', 'stationery', 'books'].includes(shop) ||
    /print|copy|stationery|bookshop/.test(name) ||
    /print|stationery/.test(fac)
  ) {
    return 'printing';
  }
  if (
    ['supermarket', 'convenience', 'marketplace'].includes(shop) ||
    amenity === 'marketplace' ||
    /market|grocery|supermarket|mart|shop|provision/.test(name)
  ) {
    return 'shopping';
  }
  if (
    loc.category === 'transport' ||
    ['bus_station', 'fuel'].includes(amenity) ||
    /station|lorry|taxi|bus|trotro|transport/.test(name)
  ) {
    return 'transport';
  }
  if (
    ['bank', 'atm'].includes(amenity) ||
    /bank|atm|momo|mobile money/.test(name)
  ) {
    return 'finance';
  }
  if (
    loc.category === 'health' ||
    ['pharmacy', 'clinic', 'hospital', 'doctors'].includes(amenity) ||
    shop === 'pharmacy' ||
    /pharmacy|clinic|hospital|chemist|drug/.test(name)
  ) {
    return 'health';
  }
  if (
    amenity === 'internet_cafe' ||
    ['electronics', 'mobile_phone'].includes(shop) ||
    /internet|cyber|phone|laptop|digital/.test(name)
  ) {
    return 'digital';
  }
  return null;
}

interface EssentialsViewProps {
  campusAnchor: CampusLocation | null;
  locations: CampusLocation[];
  osmEssentials: CampusLocation[];
  osmEssentialsLoading: boolean;
  osmEssentialsError: string | null;
  osmEssentialsStale?: boolean;
  bookmarks: string[];
  onRefreshEssentials: () => void;
  onToggleBookmark: (id: string) => void;
  onOpenOnMap: (loc: CampusLocation) => void;
  onSearchGooglePlaces: (query: string) => void;
  onSuggestMissing?: (context: string) => void;
  initialSearchQuery?: string;
}

export function EssentialsView({
  campusAnchor,
  locations,
  osmEssentials,
  osmEssentialsLoading,
  osmEssentialsError,
  osmEssentialsStale,
  bookmarks,
  onRefreshEssentials,
  onToggleBookmark,
  onOpenOnMap,
  onSearchGooglePlaces,
  onSuggestMissing,
  initialSearchQuery = '',
}: EssentialsViewProps) {
  const [group, setGroup] = useState<EssentialGroup>('all');
  const [search, setSearch] = useState(initialSearchQuery);

  useEffect(() => {
    if (initialSearchQuery) {
      setSearch(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const combinedItems = useMemo(() => {
    const byId = new Map<string, CampusLocation>();
    for (const loc of locations) byId.set(loc.id, loc);
    for (const loc of osmEssentials) {
      if (!byId.has(loc.id)) byId.set(loc.id, loc);
    }

    const q = search.trim().toLowerCase();
    return Array.from(byId.values())
      .map((loc) => {
        const essentialGroup = classifyEssential(loc);
        const distance =
          campusAnchor?.coordinates && loc.coordinates
            ? haversineDistanceMeters(campusAnchor.coordinates, loc.coordinates)
            : null;
        return { loc, essentialGroup, distance };
      })
      .filter((item) => {
        if (!item.essentialGroup) return false;
        if (group !== 'all' && item.essentialGroup !== group) return false;
        if (q) {
          const hay = [
            item.loc.name,
            item.loc.description,
            item.loc.address ?? '',
            item.loc.facilities.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
        if (a.distance !== null) return -1;
        if (b.distance !== null) return 1;
        return a.loc.name.localeCompare(b.loc.name);
      });
  }, [locations, osmEssentials, group, search, campusAnchor]);

  const activeGroupMeta = ESSENTIAL_GROUPS.find((g) => g.id === group) ?? ESSENTIAL_GROUPS[0];

  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-20 md:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-[26px] sm:text-[30px] font-extrabold text-[#1C2421] leading-tight">
              Student Essentials
            </h1>
            <p className="text-[14px] text-[#56635E] max-w-2xl">
              Everyday services around KNUST Obuasi Campus and the wider Obuasi area (up to 5 km). Confirm opening hours before travelling.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefreshEssentials}
              disabled={osmEssentialsLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#1C2421] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${osmEssentialsLoading ? 'animate-spin' : ''}`} />
              <span>{osmEssentialsLoading ? 'Loading...' : 'Load Obuasi OSM'}</span>
            </button>
          </div>
        </div>

        {/* Search & Group Filter Row */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#56635E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search restaurants, pharmacies, ATMs, printing..."
                className="w-full h-11 pl-10 pr-3 rounded-lg bg-white border border-[#E2DFD7] text-[13.5px] text-[#1C2421] placeholder:text-[#7B8782] focus:outline-none focus:border-[#14532D]"
              />
            </div>
            <button
              type="button"
              onClick={() => onSearchGooglePlaces(search.trim() || activeGroupMeta.searchHint)}
              className="h-11 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0B5D57] text-[#FAF9F6] text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Search Google Places</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto atlas-scroll pb-1">
            {ESSENTIAL_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={group === g.id}
                onClick={() => setGroup(g.id)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  group === g.id
                    ? 'bg-[#14532D] text-[#FAF9F6] border-[#14532D]'
                    : 'bg-white text-[#56635E] border-[#E2DFD7] hover:bg-[#F2F0EA] hover:text-[#1C2421]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Status notice */}
        {(osmEssentialsError || osmEssentialsStale) && (
          <div className="p-3 rounded-lg bg-[#F7F1E3] border border-[#E5D6B2] text-[12.5px] text-[#6E521C]">
            {osmEssentialsError
              ? `OpenStreetMap discovery could not load right now (${osmEssentialsError}). Try Search Google Places above.`
              : 'Showing cached OpenStreetMap essentials while Overpass is busy.'}
          </div>
        )}

        {/* Results Grid */}
        {osmEssentialsLoading && combinedItems.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[#56635E] text-[14px]">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
            <span>Loading mapped services around Obuasi...</span>
          </div>
        ) : combinedItems.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#F2F0EA] border border-[#E2DFD7] text-center space-y-2.5">
            <h2 className="text-[16px] font-bold text-[#1C2421]">
              No matching mapped services yet
            </h2>
            <p className="text-[13px] text-[#56635E] max-w-md mx-auto">
              Load OpenStreetMap amenities across Obuasi or run a live Google Places search for “{search.trim() || activeGroupMeta.searchHint}”.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onRefreshEssentials}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-[13px] font-semibold cursor-pointer"
              >
                Load Obuasi OSM
              </button>
              <button
                type="button"
                onClick={() => onSearchGooglePlaces(search.trim() || activeGroupMeta.searchHint)}
                className="px-4 py-2 rounded-lg border border-[#E2DFD7] bg-white text-[#1C2421] text-[13px] font-semibold cursor-pointer"
              >
                Search Google Places
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
            {combinedItems.map(({ loc, essentialGroup, distance }) => {
              const prov = PROVENANCE_META[loc.provenance];
              const saved = bookmarkSet.has(loc.id);
              const groupLabel =
                ESSENTIAL_GROUPS.find((g) => g.id === essentialGroup)?.label ?? 'Service';
              return (
                <div
                  key={loc.id}
                  className="py-3.5 px-1 flex items-start justify-between gap-4 hover:bg-[#F2F0EA]/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenOnMap(loc)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="font-bold text-[14.5px] text-[#1C2421] truncate">
                      {loc.name}
                    </div>
                    <div className="text-[12px] text-[#56635E] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                      <span>{groupLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: prov.color }}>{prov.shortLabel}</span>
                      {distance !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-tabular">
                            {formatDistance(distance)} from campus
                          </span>
                        </>
                      )}
                    </div>
                    {loc.address && (
                      <div className="text-[12px] text-[#64716C] mt-0.5 truncate">{loc.address}</div>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-pressed={saved}
                      aria-label={saved ? `Remove ${loc.name} from saved` : `Save ${loc.name}`}
                      onClick={() => onToggleBookmark(loc.id)}
                      className={`p-2 rounded-lg transition-colors cursor-pointer ${
                        saved
                          ? 'text-[#B48A3E] bg-[#F7F1E3]'
                          : 'text-[#56635E] hover:bg-[#F2F0EA] hover:text-[#1C2421]'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOnMap(loc)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12px] font-semibold text-[#1C2421] cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span className="hidden sm:inline">View</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11.5px] text-[#56635E]">
          <p>
            External discoveries from OpenStreetMap and Google Places are candidates rather than officially endorsed campus services. Verify hours and availability directly.
          </p>
          {onSuggestMissing && (
            <button
              type="button"
              onClick={() => onSuggestMissing(`Student Essentials: ${activeGroupMeta.label}`)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Suggest missing place</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
