import { useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  Bookmark,
  Download,
  MapPin,
  MessageSquarePlus,
  Scale,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_META,
  CampusLocation,
  HOSTEL_VERIFICATION_META,
  HostelListing,
  PROVENANCE_META,
  StudentRoute,
} from '../types/atlas';
import { formatDistance, haversineDistanceMeters } from '../utils/geo';

type SavedFilterTab = 'all' | 'hostels' | 'campus' | 'essentials';

interface SavedViewProps {
  campusAnchor: CampusLocation | null;
  allLocations: CampusLocation[];
  bookmarks: string[];
  hostels: HostelListing[];
  hostelShortlist: string[];
  hostelCompareIds: string[];
  onToggleBookmark: (id: string) => void;
  onToggleHostelShortlist: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onOpenLocation: (id: string) => void;
  onOpenHostel: (id: string) => void;
  onNavigate: (route: StudentRoute) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export function SavedView({
  campusAnchor,
  allLocations,
  bookmarks,
  hostels,
  hostelShortlist,
  hostelCompareIds,
  onToggleBookmark,
  onToggleHostelShortlist,
  onToggleCompare,
  onOpenLocation,
  onOpenHostel,
  onNavigate,
  onExportBackup,
  onImportBackup,
}: SavedViewProps) {
  const [tab, setTab] = useState<SavedFilterTab>('all');
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const savedLocations = useMemo(() => {
    const bSet = new Set(bookmarks);
    return allLocations.filter((l) => bSet.has(l.id));
  }, [allLocations, bookmarks]);

  const savedCampus = useMemo(
    () =>
      savedLocations.filter(
        (l) => !['dining', 'health', 'transport'].includes(l.category)
      ),
    [savedLocations]
  );

  const savedEssentials = useMemo(
    () =>
      savedLocations.filter((l) =>
        ['dining', 'health', 'transport'].includes(l.category)
      ),
    [savedLocations]
  );

  const savedHostels = useMemo(() => {
    const hSet = new Set(hostelShortlist);
    return hostels.filter((h) => hSet.has(h.id));
  }, [hostels, hostelShortlist]);

  const showHostels = tab === 'all' || tab === 'hostels';
  const showCampus = tab === 'all' || tab === 'campus';
  const showEssentials = tab === 'all' || tab === 'essentials';

  const displayedLocations =
    tab === 'campus'
      ? savedCampus
      : tab === 'essentials'
      ? savedEssentials
      : tab === 'all'
      ? savedLocations
      : [];

  const totalCount = savedLocations.length + savedHostels.length;

  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-20 md:pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] sm:text-[30px] font-extrabold text-[#1C2421] leading-tight">
              Saved Places
            </h1>
            <p className="text-[14px] text-[#56635E]">
              {totalCount} saved item{totalCount === 1 ? '' : 's'} stored locally in this browser · No account required
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#1C2421] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export backup</span>
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#1C2421] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Organized Tabs */}
        <div role="tablist" aria-label="Saved lists" className="inline-flex flex-wrap gap-1 p-1 bg-[#F2F0EA] rounded-lg">
          {([
            ['all', `All (${totalCount})`],
            ['hostels', `Hostels (${savedHostels.length})`],
            ['campus', `Campus (${savedCampus.length})`],
            ['essentials', `Essentials (${savedEssentials.length})`],
          ] as Array<[SavedFilterTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-white text-[#14532D] shadow-sm'
                  : 'text-[#56635E] hover:text-[#1C2421]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Comparison shortlist launcher */}
        {hostelCompareIds.length > 0 && (
          <div className="p-4 rounded-xl bg-[#F7F1E3] border border-[#E5D6B2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[13.5px] text-[#6E521C]">
              <Scale className="w-4 h-4 shrink-0" />
              <span>
                <strong>{hostelCompareIds.length}</strong> of 3 hostels selected for side-by-side comparison.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('hostels')}
              className="px-3.5 py-2 rounded-lg bg-[#14532D] text-[#FAF9F6] text-[12.5px] font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Open Hostel Comparison
            </button>
          </div>
        )}

        {totalCount === 0 ? (
          <div className="p-10 rounded-2xl bg-[#F2F0EA] border border-[#E2DFD7] text-center space-y-3">
            <Bookmark className="w-7 h-7 text-[#8B9792] mx-auto" />
            <h2 className="text-[17px] font-bold text-[#1C2421]">No saved places yet</h2>
            <p className="text-[13.5px] text-[#56635E] max-w-md mx-auto">
              Bookmark academic buildings, hostels, pharmacies, or food outlets as you explore. They will stay saved right here on your device.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-[13px] font-semibold cursor-pointer"
              >
                Explore Campus
              </button>
              <button
                type="button"
                onClick={() => onNavigate('hostels')}
                className="px-4 py-2 rounded-lg border border-[#E2DFD7] bg-white text-[#1C2421] text-[13px] font-semibold cursor-pointer"
              >
                Browse Hostels
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {showHostels && savedHostels.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-[16px] font-bold text-[#1C2421] flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-[#14532D]" />
                  <span>Shortlisted Hostels</span>
                </h2>
                <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
                  {savedHostels.map((h) => {
                    const comparing = hostelCompareIds.includes(h.id);
                    const verif = HOSTEL_VERIFICATION_META[h.verificationStatus];
                    return (
                      <div
                        key={h.id}
                        className="py-3.5 px-1 flex items-start justify-between gap-4 hover:bg-[#F2F0EA]/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenHostel(h.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="font-bold text-[14.5px] text-[#1C2421]">{h.name}</div>
                          <div className="text-[12px] text-[#56635E] mt-0.5 flex flex-wrap gap-x-1.5">
                            <span style={{ color: verif.color }}>{verif.shortLabel}</span>
                            {h.neighbourhood && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{h.neighbourhood}</span>
                              </>
                            )}
                            {h.rentAmount !== null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-tabular">
                                  GHS {h.rentAmount.toLocaleString()}
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleCompare(h.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                              comparing
                                ? 'bg-[#14532D] text-white border-[#14532D]'
                                : 'bg-white text-[#1C2421] border-[#E2DFD7] hover:bg-[#F2F0EA]'
                            }`}
                          >
                            {comparing ? 'Comparing' : 'Compare'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleHostelShortlist(h.id)}
                            aria-label={`Remove ${h.name} from shortlist`}
                            className="p-2 rounded-lg text-[#9E2A2B] hover:bg-[#FAECEC] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {(showCampus || showEssentials) && displayedLocations.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-[16px] font-bold text-[#1C2421] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0F766E]" />
                  <span>
                    {tab === 'campus'
                      ? 'Bookmarked Campus Places'
                      : tab === 'essentials'
                      ? 'Bookmarked Student Essentials'
                      : 'Bookmarked Locations'}
                  </span>
                </h2>
                <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
                  {displayedLocations.map((loc) => {
                    const meta = CATEGORY_META[loc.category];
                    const prov = PROVENANCE_META[loc.provenance];
                    const dist =
                      campusAnchor?.coordinates && loc.coordinates && campusAnchor.id !== loc.id
                        ? haversineDistanceMeters(campusAnchor.coordinates, loc.coordinates)
                        : null;
                    return (
                      <div
                        key={loc.id}
                        className="py-3.5 px-1 flex items-start justify-between gap-4 hover:bg-[#F2F0EA]/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenLocation(loc.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="font-bold text-[14.5px] text-[#1C2421]">{loc.name}</div>
                          <div className="text-[12px] text-[#56635E] mt-0.5 flex flex-wrap gap-x-1.5">
                            <span>{meta.shortLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: prov.color }}>{prov.shortLabel}</span>
                            {dist !== null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-tabular">
                                  {formatDistance(dist)}
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenLocation(loc.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12px] font-semibold text-[#1C2421] cursor-pointer"
                          >
                            Open map
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleBookmark(loc.id)}
                            aria-label={`Remove ${loc.name} bookmark`}
                            className="p-2 rounded-lg text-[#9E2A2B] hover:bg-[#FAECEC] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[#E2DFD7] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#56635E]">
          <span>Found outdated information on one of your saved places or hostels?</span>
          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:underline cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Report via Feedback & Ideas</span>
          </button>
        </div>
      </div>
    </div>
  );
}
