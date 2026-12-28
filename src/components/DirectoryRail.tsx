import { useMemo } from 'react';
import {
  Bookmark,
  Compass,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CATEGORY_LIST,
  CATEGORY_META,
  CampusCategory,
  CampusLocation,
  PROVENANCE_META,
} from '../types/atlas';
import { formatDistance, haversineDistanceMeters } from '../utils/geo';
import { CategoryIcon } from './CategoryIcon';

export type DirectoryScope = 'all' | 'mapped' | 'saved' | 'unplaced';

interface DirectoryRailProps {
  open: boolean;
  onClose: () => void;
  locations: CampusLocation[];
  allLocationsCount: number;
  selectedLocationId: string | null;
  referenceLocation: CampusLocation | null;
  bookmarks: string[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchGooglePlaces: (q: string) => void;
  selectedCategories: CampusCategory[];
  onToggleCategory: (cat: CampusCategory) => void;
  onClearCategories: () => void;
  scope: DirectoryScope;
  onChangeScope: (scope: DirectoryScope) => void;
  onSelectLocation: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onStartPlaceUnplaced: (id: string) => void;
  osmLoading: boolean;
  osmError: string | null;
  osmFeatureCount: number;
  osmStaleFallback?: boolean;
  onRetryOsm: () => void;
  showMaintainerActions?: boolean;
}

export function DirectoryRail({
  open,
  onClose,
  locations,
  allLocationsCount,
  selectedLocationId,
  referenceLocation,
  bookmarks,
  searchQuery,
  onSearchChange,
  onSearchGooglePlaces,
  selectedCategories,
  onToggleCategory,
  onClearCategories,
  scope,
  onChangeScope,
  onSelectLocation,
  onToggleBookmark,
  onStartPlaceUnplaced,
  osmLoading,
  osmError,
  osmFeatureCount,
  osmStaleFallback,
  onRetryOsm,
  showMaintainerActions = false,
}: DirectoryRailProps) {
  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);
  const selectedCatSet = useMemo(() => new Set(selectedCategories), [selectedCategories]);

  if (!open) return null;

  return (
    <aside
      aria-label="Campus directory"
      className="fixed md:relative left-0 right-0 md:right-auto bottom-0 md:bottom-auto md:top-0 z-30 w-full md:w-[330px] lg:w-[350px] h-[62vh] md:h-full bg-[#FAF9F6] border-t md:border-t-0 md:border-r border-[#E2DFD7] flex flex-col shadow-xl md:shadow-none shrink-0"
    >
      {/* Rail Header */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[#E2DFD7] shrink-0">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h2 className="text-[15px] font-bold text-[#1C2421] leading-tight">
              Campus Directory
            </h2>
            <p className="text-[12px] text-[#56635E] font-tabular">
              {locations.length} shown · {allLocationsCount} records
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close directory"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#56635E] hover:bg-[#F2F0EA] hover:text-[#1C2421] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#56635E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search buildings, departments, hostels..."
            className="w-full pl-9 pr-8 py-2 text-[13px] bg-white border border-[#E2DFD7] rounded-lg text-[#1C2421] placeholder:text-[#7B8782] focus:outline-none focus:border-[#14532D] transition-colors"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim().length >= 2 && locations.length === 0) {
                onSearchGooglePlaces(searchQuery.trim());
              }
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#56635E] hover:text-[#1C2421] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {searchQuery.trim().length >= 2 && (
          <button
            type="button"
            onClick={() => onSearchGooglePlaces(searchQuery.trim())}
            className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-[12px] font-semibold text-[#0F766E] bg-[#E6F4F2] hover:bg-[#D5ECE9] rounded-md transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="truncate">Search Google Places for "{searchQuery.trim()}"</span>
          </button>
        )}

        {/* Scope segmented tabs */}
        <div className="mt-2.5 grid grid-cols-4 gap-1 p-0.5 bg-[#F2F0EA] rounded-lg">
          {([
            ['all', 'All'],
            ['mapped', 'Mapped'],
            ['saved', 'Saved'],
            ['unplaced', 'Unplaced'],
          ] as Array<[DirectoryScope, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeScope(id)}
              className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scope === id
                  ? 'bg-white text-[#14532D] shadow-sm'
                  : 'text-[#56635E] hover:text-[#1C2421]'
              }`}
            >
              {label}
              {id === 'saved' && bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="px-4 py-2.5 border-b border-[#E2DFD7] shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-[#56635E]">Filter by category</span>
          {selectedCategories.length > 0 && (
            <button
              type="button"
              onClick={onClearCategories}
              className="text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              Clear ({selectedCategories.length})
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-[86px] overflow-y-auto atlas-scroll pr-0.5">
          {CATEGORY_LIST.map((cat) => {
            const active = selectedCatSet.has(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onToggleCategory(cat.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-[#14532D] text-[#FAF9F6] border-[#14532D]'
                    : 'bg-white text-[#1C2421] border-[#E2DFD7] hover:bg-[#F2F0EA]'
                }`}
                title={cat.label}
              >
                <CategoryIcon category={cat.id} className="w-3 h-3" />
                <span>{cat.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live OSM Sync Status Line (quiet, functional) */}
      {(osmLoading || osmError || osmFeatureCount > 0) && (
        <div className="px-4 py-2 border-b border-[#E2DFD7] bg-[#F2F0EA]/60 flex items-center justify-between text-[11px] text-[#56635E] shrink-0">
          {osmLoading ? (
            <span>Loading OpenStreetMap footprints...</span>
          ) : osmError ? (
            <>
              <span className="text-[#9E2A2B] truncate pr-2">OSM offline</span>
              <button
                type="button"
                onClick={onRetryOsm}
                className="font-semibold text-[#0F766E] hover:underline shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </>
          ) : (
            <>
              <span className="font-tabular">
                {osmFeatureCount}{' '}
                {osmStaleFallback ? 'cached OSM features (Overpass busy)' : 'OSM features loaded'}
              </span>
              <button
                type="button"
                onClick={onRetryOsm}
                className="font-semibold text-[#14532D] hover:underline shrink-0 cursor-pointer"
              >
                Sync
              </button>
            </>
          )}
        </div>
      )}

      {/* Directory List */}
      <div className="flex-1 overflow-y-auto atlas-scroll divide-y divide-[#EAE7DF]">
        {locations.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <Compass className="w-7 h-7 text-[#9CA7A2] mx-auto mb-2" strokeWidth={1.5} />
            <p className="text-[13px] font-semibold text-[#1C2421] mb-1">
              No matching campus locations
            </p>
            <p className="text-[12px] text-[#56635E] leading-relaxed">
              {scope === 'saved'
                ? 'Bookmark a location from its dossier to keep it here for quick navigation.'
                : 'Try clearing a category filter, switching scope, or searching Google Places near campus.'}
            </p>
          </div>
        ) : (
          locations.map((loc) => {
            const meta = CATEGORY_META[loc.category];
            const prov = PROVENANCE_META[loc.provenance];
            const selected = loc.id === selectedLocationId;
            const saved = bookmarkSet.has(loc.id);
            const dist =
              referenceLocation?.coordinates && loc.coordinates && referenceLocation.id !== loc.id
                ? haversineDistanceMeters(referenceLocation.coordinates, loc.coordinates)
                : null;

            return (
              <div
                key={loc.id}
                onClick={() => onSelectLocation(loc.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectLocation(loc.id);
                  }
                }}
                className={`group px-4 py-3 cursor-pointer transition-colors ${
                  selected ? 'bg-[#F7F1E3]' : 'hover:bg-[#F2F0EA]/70'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: selected ? '#B48A3E' : meta.bgTint,
                      color: selected ? '#FAF9F6' : meta.color,
                    }}
                  >
                    <CategoryIcon category={loc.category} className="w-3.5 h-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13.5px] font-bold text-[#1C2421] leading-snug line-clamp-1">
                        {loc.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(loc.id);
                        }}
                        aria-label={saved ? 'Remove bookmark' : 'Bookmark location'}
                        className={`p-1 -mr-1 rounded transition-colors cursor-pointer shrink-0 ${
                          saved
                            ? 'text-[#B48A3E]'
                            : 'text-[#A0ACA7] hover:text-[#1C2421] opacity-70 group-hover:opacity-100'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" fill={saved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    {/* Clean unboxed metadata row */}
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-[#56635E]">
                      <span>{meta.shortLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: prov.color }}>{prov.shortLabel}</span>
                      {dist !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-tabular text-[11px]">
                            {formatDistance(dist)}
                          </span>
                        </>
                      )}
                    </div>

                    {loc.unitOrDepartment && (
                      <p className="mt-0.5 text-[11.5px] text-[#64716C] truncate">
                        {loc.unitOrDepartment}
                      </p>
                    )}

                    {!loc.coordinates && (
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="text-[#9A5B25]">Coordinates pending verification</span>
                        {showMaintainerActions && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onStartPlaceUnplaced(loc.id);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline cursor-pointer"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Place pin</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
