import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  BookOpen,
  Bookmark,
  Compass,
  ExternalLink,
  MapPin,
  MessageSquarePlus,
  Search,
  ShoppingBag,
  Wrench,
} from 'lucide-react';
import heroImage from '../assets/images/hero_obuasi_companion_1798424365204.jpg';
import {
  CATEGORY_META,
  CampusLocation,
  HOSTEL_VERIFICATION_META,
  HostelListing,
  PROVENANCE_META,
  StudentRoute,
} from '../types/atlas';
import { formatDistance, haversineDistanceMeters } from '../utils/geo';

interface HomeViewProps {
  campusAnchor: CampusLocation | null;
  locations: CampusLocation[];
  hostels: HostelListing[];
  bookmarks: string[];
  hostelShortlist: string[];
  onNavigate: (
    route: StudentRoute,
    options?: {
      searchQuery?: string;
      locationId?: string;
      hostelId?: string;
      feedbackContext?: string;
    }
  ) => void;
  onSearchGooglePlaces: (query: string) => void;
}

export function HomeView({
  campusAnchor,
  locations,
  hostels,
  bookmarks,
  hostelShortlist,
  onNavigate,
  onSearchGooglePlaces,
}: HomeViewProps) {
  const [query, setQuery] = useState('');

  // Unified search across campus records, hostels, OSM POIs, and Google Places listings
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hostelMatches = hostels
      .filter((h) =>
        [h.name, h.description ?? '', h.neighbourhood ?? '', h.community ?? '', h.address ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 5)
      .map((h) => ({
        kind: 'hostel' as const,
        id: h.id,
        title: h.name,
        subtitle: `${HOSTEL_VERIFICATION_META[h.verificationStatus].shortLabel}${h.neighbourhood ? ` · ${h.neighbourhood}` : ''}`,
        description: h.description ?? 'Student accommodation listing in Obuasi.',
        hasCoords: Boolean(h.coordinates),
        distance:
          campusAnchor?.coordinates && h.coordinates
            ? haversineDistanceMeters(campusAnchor.coordinates, h.coordinates)
            : null,
      }));

    const placeMatches = locations
      .filter((loc) =>
        [
          loc.name,
          loc.description,
          loc.unitOrDepartment ?? '',
          loc.campusZone ?? '',
          CATEGORY_META[loc.category].label,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 6)
      .map((loc) => ({
        kind: 'location' as const,
        id: loc.id,
        title: loc.name,
        subtitle: `${CATEGORY_META[loc.category].shortLabel} · ${PROVENANCE_META[loc.provenance].shortLabel}`,
        description: loc.description,
        hasCoords: Boolean(loc.coordinates),
        distance:
          campusAnchor?.coordinates && loc.coordinates && campusAnchor.id !== loc.id
            ? haversineDistanceMeters(campusAnchor.coordinates, loc.coordinates)
            : null,
      }));

    return [...hostelMatches, ...placeMatches].slice(0, 8);
  }, [query, hostels, locations, campusAnchor]);

  // Real highlights only: verified institutional records & verified hostels (never fake popular badges)
  const verifiedHostels = useMemo(
    () => hostels.filter((h) => h.verificationStatus === 'verified').slice(0, 3),
    [hostels]
  );

  const institutionalHighlights = useMemo(
    () => locations.filter((l) => l.provenance === 'verified_institutional').slice(0, 4),
    [locations]
  );

  const totalSaved = bookmarks.length + hostelShortlist.length;

  const entryActions: Array<{
    route: StudentRoute;
    title: string;
    description: string;
    icon: React.ReactNode;
    meta?: string;
  }> = [
    {
      route: 'hostels',
      title: 'Find a Hostel',
      description: 'Search, compare, and inspect accommodation across Obuasi.',
      icon: <BedDouble className="w-5 h-5 text-[#14532D]" />,
      meta: `${hostels.length} listing${hostels.length === 1 ? '' : 's'} tracked`,
    },
    {
      route: 'explore',
      title: 'Explore Campus',
      description: 'Navigate buildings, paths, satellite imagery, and walking routes.',
      icon: <Compass className="w-5 h-5 text-[#0F766E]" />,
      meta: `${locations.filter((l) => l.coordinates).length} mapped pins`,
    },
    {
      route: 'essentials',
      title: 'Student Essentials',
      description: 'Food, printing, pharmacies, shops, banks, and transport nearby.',
      icon: <ShoppingBag className="w-5 h-5 text-[#9A5B25]" />,
      meta: 'Up to 5 km around campus',
    },
    {
      route: 'guide',
      title: 'Campus Guide',
      description: 'Orientation tips and practical advice for freshers in Obuasi.',
      icon: <BookOpen className="w-5 h-5 text-[#1E3A5F]" />,
      meta: '8 practical chapters',
    },
    {
      route: 'saved',
      title: 'Saved Places',
      description: 'Your bookmarked locations, shortlisted hostels, and comparisons.',
      icon: <Bookmark className="w-5 h-5 text-[#B48A3E]" />,
      meta: totalSaved > 0 ? `${totalSaved} saved` : 'Nothing saved yet',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-20 md:pb-12">
      {/* Hero Banner */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8">
        <div className="relative rounded-2xl overflow-hidden border border-[#E2DFD7] bg-[#14532D] min-h-[280px] sm:min-h-[340px] flex items-end">
          <img
            src={heroImage}
            alt="Illustrative golden-hour walkway and lush trees representing the Obuasi university environment"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#102619]/90 via-[#102619]/50 to-[#102619]/20" />

          <div className="relative z-10 w-full p-6 sm:p-10 space-y-5">
            <div className="max-w-2xl space-y-2">
              <p className="text-[12.5px] font-semibold text-[#F7F1E3]/90 tracking-wide">
                KNUST Obuasi Campus · Obuasi, Ghana
              </p>
              <h1 className="text-[28px] sm:text-[40px] font-extrabold text-[#FAF9F6] leading-[1.12] tracking-tight text-balance">
                Your campus. Your community. Your guide to Obuasi.
              </h1>
              <p className="text-[14.5px] sm:text-[16px] text-[#FAF9F6]/90 leading-relaxed max-w-xl">
                Find lecture spaces, discover student hostels across Obuasi, locate everyday essentials, and navigate university life with confidence.
              </p>
            </div>

            {/* Global Student Search */}
            <div className="max-w-xl relative">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = query.trim();
                  if (!trimmed) return;
                  if (searchResults.length === 0) {
                    onSearchGooglePlaces(trimmed);
                    onNavigate('explore', { searchQuery: trimmed });
                  }
                }}
                className="relative"
              >
                <Search className="w-4 h-4 text-[#56635E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search buildings, hostels, food, clinics, transport..."
                  className="w-full h-12 pl-10 pr-24 rounded-xl bg-[#FAF9F6] text-[#1C2421] placeholder:text-[#7B8782] text-[14px] shadow-lg focus:outline-none focus:ring-2 focus:ring-[#B48A3E]"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 top-1.5 h-9 px-4 rounded-lg bg-[#14532D] hover:bg-[#0F4223] text-[#FAF9F6] text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {query.trim().length > 0 && (
                <div className="mt-2 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl shadow-xl overflow-hidden text-[#1C2421] divide-y divide-[#EAE7DF] max-h-[320px] overflow-y-auto atlas-scroll">
                  {searchResults.length > 0 ? (
                    searchResults.map((item) => (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => {
                          if (item.kind === 'hostel') {
                            onNavigate('hostels', { hostelId: item.id });
                          } else {
                            onNavigate('explore', { locationId: item.id });
                          }
                          setQuery('');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#F2F0EA] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[13.5px] truncate">{item.title}</div>
                          <div className="text-[11.5px] text-[#56635E]">{item.subtitle}</div>
                          <div className="text-[12px] text-[#56635E] line-clamp-1 mt-0.5">
                            {item.description}
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-[11.5px] font-mono text-[#0F766E]">
                          {item.distance !== null ? formatDistance(item.distance) : item.hasCoords ? 'Map' : 'Pending'}
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="p-4 text-[13px] text-[#56635E] flex items-center justify-between gap-3">
                      <span>No local matches for “{query.trim()}”.</span>
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = query.trim();
                          onSearchGooglePlaces(trimmed);
                          onNavigate('explore', { searchQuery: trimmed });
                          setQuery('');
                        }}
                        className="font-semibold text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Search Google Places
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#FAF9F6]/70">
              Illustrative Obuasi campus scene. Individual listings clearly distinguish verified facts from provisional leads.
            </p>
          </div>
        </div>
      </section>

      {/* Main Discovery Entry Points */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 mt-8 sm:mt-10">
        <div className="flex items-end justify-between gap-4 mb-4">
          <h2 className="text-[20px] sm:text-[22px] font-bold text-[#1C2421]">
            Start exploring
          </h2>
          <span className="text-[12.5px] text-[#56635E] hidden sm:inline">
            No account needed · Saved on this device
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {entryActions.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              className="group text-left p-4 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#14532D]/40 transition-colors flex flex-col justify-between gap-4 min-h-[144px] cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#F2F0EA] flex items-center justify-center">
                  {item.icon}
                </div>
                <ArrowRight className="w-4 h-4 text-[#8B9792] group-hover:text-[#14532D] transition-colors" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[15px] font-bold text-[#1C2421] leading-snug">
                  {item.title}
                </h3>
                <p className="text-[12.5px] text-[#56635E] leading-relaxed">
                  {item.description}
                </p>
                {item.meta && (
                  <p className="text-[11.5px] text-[#56635E] font-tabular pt-0.5">{item.meta}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Truthful Highlights (Verified Institutional Records + Hostels) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 mt-10 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Verified Institutional Information */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] font-bold text-[#1C2421]">
              Academic & Campus Records
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="text-[12.5px] font-semibold text-[#14532D] hover:underline cursor-pointer"
            >
              Open map
            </button>
          </div>

          <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
            {institutionalHighlights.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => onNavigate('explore', { locationId: loc.id })}
                className="w-full py-3.5 text-left flex items-start justify-between gap-4 hover:bg-[#F2F0EA]/60 transition-colors px-1 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-[#1C2421]">{loc.name}</div>
                  <div className="text-[12px] text-[#56635E] mt-0.5">
                    {CATEGORY_META[loc.category].shortLabel} · Verified Institutional Record
                  </div>
                </div>
                <MapPin className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-1" />
              </button>
            ))}
          </div>
        </div>

        {/* Verified Hostel Status (Honest Empty State when unverified) */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[18px] font-bold text-[#1C2421]">
              Accommodation Updates
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('hostels')}
              className="text-[12.5px] font-semibold text-[#14532D] hover:underline cursor-pointer"
            >
              Browse hostels
            </button>
          </div>

          {verifiedHostels.length > 0 ? (
            <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
              {verifiedHostels.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onNavigate('hostels', { hostelId: h.id })}
                  className="w-full py-3.5 text-left flex items-start justify-between gap-4 hover:bg-[#F2F0EA]/60 transition-colors px-1 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#1C2421]">{h.name}</div>
                    <div className="text-[12px] text-[#56635E] mt-0.5">
                      Verified listing
                      {h.neighbourhood ? ` · ${h.neighbourhood}` : ''}
                      {h.rentAmount !== null ? ` · GHS ${h.rentAmount.toLocaleString()}` : ''}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#14532D] shrink-0 mt-1" />
                </button>
              ))}
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-[#F2F0EA] border border-[#E2DFD7] space-y-2.5">
              <p className="text-[14px] font-bold text-[#1C2421]">
                Verified hostel details are still being gathered
              </p>
              <p className="text-[13px] text-[#56635E] leading-relaxed">
                {hostels.length > 0
                  ? `${hostels.length} provisional hostel lead${hostels.length === 1 ? ' is' : 's are'} currently listed without confirmed prices or availability. Explore Hostel Finder to inspect leads and discover mapped accommodation around Obuasi.`
                  : 'No verified hostels have been added yet. Open Hostel Finder to browse OpenStreetMap accommodation leads across Obuasi.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('hostels')}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#14532D] hover:underline cursor-pointer"
              >
                <span>Inspect Hostel Finder</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Student Desk & Feedback Strip */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('desk')}
          className="text-left p-5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#1E3A5F]/40 transition-colors flex items-start justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <div className="text-[12px] font-semibold text-[#1E3A5F] flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Student Desk</span>
            </div>
            <h2 className="text-[16px] font-bold text-[#1C2421]">
              Official KNUST Portals & First-Week Checklist
            </h2>
            <p className="text-[13px] text-[#56635E] leading-relaxed">
              Quick links to KOSASS Obuasi hostels, Student Portal, UITS IT support, DoSA welfare guidance, and Admissions.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-1" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('feedback', { feedbackContext: 'Home page' })}
          className="text-left p-5 rounded-xl bg-[#F2F0EA] border border-[#E2DFD7] hover:border-[#0F766E]/40 transition-colors flex items-start justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <div className="text-[12px] font-semibold text-[#0F766E] flex items-center gap-1.5">
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Feedback & Ideas</span>
            </div>
            <h2 className="text-[16px] font-bold text-[#1C2421]">
              Help us make the Student Map more useful
            </h2>
            <p className="text-[13px] text-[#56635E] leading-relaxed">
              Report bugs, correct outdated hostel or building info, request missing services, or share feature ideas — anonymously if you prefer.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#0F766E] shrink-0 mt-1" />
        </button>
      </section>

      {/* Quiet Footer with Distinct Feedback & Maintainer Workspace Links */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 mt-10 pt-6 border-t border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px] text-[#56635E]">
        <div>
          KNUST Obuasi Student Map · Local-first student companion · Map data © Google Maps & OpenStreetMap contributors
        </div>
        <div className="flex flex-wrap items-center gap-4 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:underline cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Feedback</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('manage')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#56635E] hover:text-[#14532D] cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Maintainer Workspace</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
