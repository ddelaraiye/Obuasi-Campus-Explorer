import { useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Compass,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Pencil,
  Ruler,
  Send,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  CampusLocation,
  DossierTab,
  FollowUpEntry,
  GeminiProfile,
  PROVENANCE_META,
} from '../types/atlas';
import {
  bearingToCardinal,
  computeBearingDegrees,
  computeGeometryAreaSqMeters,
  formatArea,
  formatCoordinatesDD,
  formatCoordinatesDMS,
  formatDistance,
  haversineDistanceMeters,
} from '../utils/geo';
import { CategoryIcon } from './CategoryIcon';

interface LocationDossierProps {
  location: CampusLocation | null;
  allLocations: CampusLocation[];
  campusAnchor: CampusLocation | null;
  activeTab: DossierTab;
  onChangeTab: (tab: DossierTab) => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onClose: () => void;
  onSelectNearby: (id: string) => void;
  onRouteFrom: (loc: CampusLocation) => void;
  onRouteTo: (loc: CampusLocation) => void;
  onMeasureFrom: (loc: CampusLocation) => void;
  onSetNearbyRadius: (radius: number | null) => void;
  nearbyRadiusMeters: number | null;
  onEditLocation: (loc: CampusLocation) => void;
  onRepositionLocation: (loc: CampusLocation) => void;
  onDeleteLocation: (loc: CampusLocation) => void;
  profile: GeminiProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  onGenerateProfile: () => void;
  followUps: FollowUpEntry[];
  followUpLoading: boolean;
  onAskFollowUp: (question: string) => void;
  showMaintainerActions?: boolean;
  onShareLocation?: (loc: CampusLocation) => void;
  onReportLocation?: (loc: CampusLocation) => void;
}

export function LocationDossier({
  location,
  allLocations,
  campusAnchor,
  activeTab,
  onChangeTab,
  isBookmarked,
  onToggleBookmark,
  onClose,
  onSelectNearby,
  onRouteFrom,
  onRouteTo,
  onMeasureFrom,
  onSetNearbyRadius,
  nearbyRadiusMeters,
  onEditLocation,
  onRepositionLocation,
  onDeleteLocation,
  profile,
  profileLoading,
  profileError,
  onGenerateProfile,
  followUps,
  followUpLoading,
  onAskFollowUp,
  showMaintainerActions = false,
  onShareLocation,
  onReportLocation,
}: LocationDossierProps) {
  const [questionInput, setQuestionInput] = useState('');

  if (!location) return null;

  const meta = CATEGORY_META[location.category];
  const prov = PROVENANCE_META[location.provenance];

  // Nearest mapped locations sorted by haversine distance
  const nearbyLocations = location.coordinates
    ? allLocations
        .filter((other) => other.id !== location.id && other.coordinates !== null)
        .map((other) => ({
          loc: other,
          distance: haversineDistanceMeters(location.coordinates!, other.coordinates!),
          bearing: computeBearingDegrees(location.coordinates!, other.coordinates!),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 6)
    : [];

  const distanceToAnchor =
    location.coordinates &&
    campusAnchor?.coordinates &&
    location.id !== campusAnchor.id
      ? {
          meters: haversineDistanceMeters(campusAnchor.coordinates, location.coordinates),
          bearing: computeBearingDegrees(campusAnchor.coordinates, location.coordinates),
        }
      : null;

  const polygonAreaSqM = location.geometry ? computeGeometryAreaSqMeters(location.geometry) : 0;

  const rawEntries = location.rawProperties
    ? Object.entries(location.rawProperties).filter(
        ([, v]) => v !== null && v !== undefined && String(v).trim() !== '' && typeof v !== 'object'
      )
    : [];

  const canEdit = showMaintainerActions;
  const canDelete =
    showMaintainerActions &&
    (location.provenance === 'user_added' || location.provenance === 'provisional');

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = questionInput.trim();
    if (!q || followUpLoading) return;
    onAskFollowUp(q);
    setQuestionInput('');
  };

  return (
    <section
      aria-label={`Location dossier for ${location.name}`}
      className="fixed md:relative right-0 left-0 md:left-auto bottom-0 md:top-0 z-30 w-full md:w-[375px] lg:w-[400px] h-[68vh] md:h-full bg-[#FAF9F6] border-t md:border-t-0 md:border-l border-[#E2DFD7] flex flex-col shadow-xl md:shadow-none shrink-0"
    >
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-[#E2DFD7] shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#56635E] mb-1">
              <span style={{ color: meta.color }}>{meta.shortLabel}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: prov.color }}>{prov.shortLabel}</span>
            </div>
            <h2 className="text-[18px] font-bold text-[#1C2421] leading-snug text-balance">
              {location.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#56635E] hover:bg-[#F2F0EA] hover:text-[#1C2421] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick actions row */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={isBookmarked}
            onClick={onToggleBookmark}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              isBookmarked
                ? 'bg-[#F7F1E3] border-[#B48A3E]/50 text-[#7A5B21]'
                : 'bg-white border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
            <span>{isBookmarked ? 'Saved' : 'Save'}</span>
          </button>

          {location.coordinates ? (
            <>
              <button
                type="button"
                onClick={() => onRouteTo(location)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold bg-[#14532D] text-[#FAF9F6] hover:bg-[#0F4223] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Route Here</span>
              </button>
              <button
                type="button"
                onClick={() => onRouteFrom(location)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Start Here</span>
              </button>
              <button
                type="button"
                onClick={() => onMeasureFrom(location)}
                title="Measure distance from here"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
              >
                <Ruler className="w-3.5 h-3.5" />
              </button>
            </>
          ) : showMaintainerActions ? (
            <button
              type="button"
              onClick={() => onRepositionLocation(location)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold bg-[#14532D] text-[#FAF9F6] hover:bg-[#0F4223] transition-colors whitespace-nowrap cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Place on Map</span>
            </button>
          ) : (
            <span className="text-[11.5px] text-[#9A5B25]">
              Coordinates pending confirmation
            </span>
          )}

          {onShareLocation && (
            <button
              type="button"
              onClick={() => onShareLocation(location)}
              title="Share direct link"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          )}

          {onReportLocation && (
            <button
              type="button"
              onClick={() => onReportLocation(location)}
              title="Report incorrect or outdated info"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#56635E] hover:text-[#0F766E] hover:bg-[#E6F4F2] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => onEditLocation(location)}
              title="Edit details"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#1C2421] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              onClick={() => onDeleteLocation(location)}
              title="Remove location"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[12px] font-semibold bg-white border border-[#E2DFD7] text-[#9E2A2B] hover:bg-[#FAECEC] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 4 Dossier Tabs */}
        <div role="tablist" aria-label="Dossier sections" className="mt-3.5 grid grid-cols-4 gap-1 p-0.5 bg-[#F2F0EA] rounded-lg">
          {([
            ['overview', 'Overview'],
            ['facilities', 'Facilities'],
            ['access', 'Getting There'],
            ['metrics', 'More Info'],
          ] as Array<[DossierTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => onChangeTab(id)}
              className={`py-1.5 text-[12px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === id
                  ? 'bg-white text-[#14532D] shadow-sm'
                  : 'text-[#56635E] hover:text-[#1C2421]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto atlas-scroll px-5 py-4 space-y-5 text-[13.5px] leading-relaxed">
        {activeTab === 'overview' && (
          <>
            <div>
              <p className="text-[#1C2421]">{location.description}</p>
            </div>

            <dl className="divide-y divide-[#EAE7DF] border-t border-b border-[#EAE7DF] text-[12.5px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#56635E] shrink-0">Category</dt>
                <dd className="text-[#1C2421] font-semibold text-right">{meta.label}</dd>
              </div>
              {location.unitOrDepartment && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#56635E] shrink-0">Unit / Faculty</dt>
                  <dd className="text-[#1C2421] font-semibold text-right">
                    {location.unitOrDepartment}
                  </dd>
                </div>
              )}
              {location.campusZone && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#56635E] shrink-0">Campus Position</dt>
                  <dd className="text-[#1C2421] text-right">{location.campusZone}</dd>
                </div>
              )}
              {location.address && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#56635E] shrink-0">Address</dt>
                  <dd className="text-[#1C2421] text-right">{location.address}</dd>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#56635E] shrink-0">Data Source</dt>
                <dd className="text-right">
                  <span className="font-semibold" style={{ color: prov.color }}>
                    {prov.label}
                  </span>
                  {location.sourceRef && (
                    <span className="block text-[11px] text-[#56635E] mt-0.5">
                      {location.sourceRef}
                    </span>
                  )}
                  {location.modifiedFromSource && (
                    <span className="block text-[11px] text-[#7A5B21] mt-0.5">
                      Edited locally from source record
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Gemini Campus Profile Section */}
            <div className="pt-1">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-[13px] font-bold text-[#1C2421] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Campus Profile</span>
                </h3>
                {profile && (
                  <button
                    type="button"
                    onClick={onGenerateProfile}
                    disabled={profileLoading}
                    className="text-[11.5px] font-semibold text-[#0F766E] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Refresh
                  </button>
                )}
              </div>

              {!profile && !profileLoading && !profileError && (
                <div className="p-3.5 rounded-lg bg-[#F2F0EA] border border-[#E2DFD7]">
                  <p className="text-[12.5px] text-[#56635E] mb-3 leading-relaxed">
                    Generate a concise field-guide profile grounded in verified campus data and nearby mapped features.
                  </p>
                  <button
                    type="button"
                    onClick={onGenerateProfile}
                    className="w-full py-2 px-3 rounded-lg bg-[#0F766E] text-[#FAF9F6] text-[12.5px] font-semibold hover:bg-[#0B5D57] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Generate Campus Profile</span>
                  </button>
                </div>
              )}

              {profileLoading && (
                <div className="p-4 rounded-lg bg-[#F2F0EA] border border-[#E2DFD7] flex items-center gap-2.5 text-[12.5px] text-[#56635E]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                  <span>Composing grounded campus profile...</span>
                </div>
              )}

              {profileError && (
                <div className="p-3 rounded-lg bg-[#FAECEC] border border-[#E6C5C5] text-[12px] text-[#9E2A2B] space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{profileError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onGenerateProfile}
                    className="font-semibold underline cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              )}

              {profile && !profileLoading && (
                <div className="space-y-3.5 text-[12.5px]">
                  <p className="text-[#1C2421] leading-relaxed">{profile.summary}</p>

                  <div>
                    <h4 className="text-[11.5px] font-bold text-[#56635E] mb-1">
                      Significance on Campus
                    </h4>
                    <p className="text-[#1C2421] leading-relaxed">{profile.campusSignificance}</p>
                  </div>

                  <div>
                    <h4 className="text-[11.5px] font-bold text-[#56635E] mb-1">
                      Spatial Context & Nearby Relations
                    </h4>
                    <p className="text-[#1C2421] leading-relaxed">{profile.spatialRelationships}</p>
                  </div>

                  {profile.associatedFacilities.length > 0 && (
                    <div>
                      <h4 className="text-[11.5px] font-bold text-[#56635E] mb-1">
                        Referenced Facilities
                      </h4>
                      <ul className="list-disc pl-4 space-y-0.5 text-[#1C2421]">
                        {profile.associatedFacilities.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {profile.uncertaintyNotes.length > 0 && (
                    <div className="p-3 rounded-lg bg-[#F7F1E3] border border-[#E5D6B2] text-[#6E521C] text-[11.5px] space-y-1">
                      <div className="font-bold">Verification Notes</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {profile.uncertaintyNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Follow-up Q&A */}
                  <div className="pt-2 border-t border-[#E2DFD7] space-y-2.5">
                    <h4 className="text-[11.5px] font-bold text-[#56635E]">
                      Ask About This Location
                    </h4>
                    {followUps.map((entry, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="text-[12px] font-semibold text-[#14532D]">
                          {entry.question}
                        </div>
                        <div className="text-[12px] text-[#1C2421] bg-[#F2F0EA] rounded-md px-3 py-2 leading-relaxed">
                          {entry.answer}
                        </div>
                      </div>
                    ))}
                    <form onSubmit={handleAskSubmit} className="flex gap-1.5">
                      <input
                        type="text"
                        value={questionInput}
                        onChange={(e) => setQuestionInput(e.target.value)}
                        placeholder="e.g., What is nearby?"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-[12px] bg-white border border-[#E2DFD7] rounded-md focus:outline-none focus:border-[#0F766E]"
                      />
                      <button
                        type="submit"
                        disabled={!questionInput.trim() || followUpLoading}
                        aria-label="Ask follow-up question"
                        className="px-2.5 py-1.5 rounded-md bg-[#0F766E] text-white disabled:opacity-45 hover:bg-[#0B5D57] transition-colors cursor-pointer shrink-0"
                      >
                        {followUpLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'facilities' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-2">
                Recorded Services & Facilities
              </h3>
              {location.facilities.length > 0 ? (
                <ul className="divide-y divide-[#EAE7DF] border-t border-b border-[#EAE7DF]">
                  {location.facilities.map((fac, idx) => (
                    <li key={idx} className="py-2 flex items-center gap-2 text-[13px] text-[#1C2421]">
                      <CategoryIcon category={location.category} className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                      <span>{fac}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12.5px] text-[#56635E] p-3 rounded-lg bg-[#F2F0EA]">
                  No specific room or facility inventory has been verified for this location yet. Use Edit in the header above to add confirmed details.
                </p>
              )}
            </div>

            {location.unitOrDepartment && (
              <div>
                <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-1">
                  Associated Unit / Faculty
                </h3>
                <p className="text-[13px] text-[#56635E]">{location.unitOrDepartment}</p>
              </div>
            )}

            {location.openingHours && (
              <div>
                <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-1">
                  Recorded Hours
                </h3>
                <p className="text-[13px] text-[#56635E] font-mono">{location.openingHours}</p>
              </div>
            )}

            {rawEntries.length > 0 && (
              <details className="pt-2 border-t border-[#EAE7DF]">
                <summary className="text-[12px] font-semibold text-[#56635E] hover:text-[#1C2421] cursor-pointer select-none">
                  Original Source Attributes ({rawEntries.length})
                </summary>
                <dl className="mt-2 divide-y divide-[#EAE7DF] border border-[#E2DFD7] rounded-lg bg-white text-[11.5px] overflow-hidden">
                  {rawEntries.slice(0, 30).map(([key, value]) => (
                    <div key={key} className="px-3 py-1.5 flex justify-between gap-3">
                      <dt className="font-mono text-[#56635E] shrink-0">{key}</dt>
                      <dd className="text-[#1C2421] text-right break-all">{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        )}

        {activeTab === 'access' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-1">
                Paths, Entrances & Guidance
              </h3>
              <p className="text-[13px] text-[#56635E] leading-relaxed">
                {location.accessNotes ||
                  'Access notes have not yet been recorded. Toggle OSM Roads & Footpaths in Map Layers to inspect mapped approaches.'}
              </p>
            </div>

            {location.accessibility && (
              <div>
                <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-1">Accessibility</h3>
                <p className="text-[13px] text-[#56635E]">{location.accessibility}</p>
              </div>
            )}

            {location.coordinates && (
              <div className="p-3 rounded-lg bg-[#F2F0EA] border border-[#E2DFD7] space-y-2.5">
                <div className="text-[12px] font-bold text-[#1C2421]">
                  Nearby Discovery Ring
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[null, 100, 250, 500, 1000].map((rad) => (
                    <button
                      key={String(rad)}
                      type="button"
                      onClick={() => onSetNearbyRadius(rad)}
                      className={`py-1 rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                        nearbyRadiusMeters === rad
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-white text-[#56635E] border border-[#E2DFD7] hover:text-[#1C2421]'
                      }`}
                    >
                      {rad === null ? 'Off' : rad === 1000 ? '1km' : `${rad}m`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {nearbyLocations.length > 0 && (
              <div>
                <h3 className="text-[12.5px] font-bold text-[#1C2421] mb-2">
                  Closest Mapped Locations
                </h3>
                <ul className="divide-y divide-[#EAE7DF] border-t border-b border-[#EAE7DF]">
                  {nearbyLocations.map(({ loc: near, distance, bearing }) => (
                    <li key={near.id}>
                      <button
                        type="button"
                        onClick={() => onSelectNearby(near.id)}
                        className="w-full py-2 flex items-center justify-between gap-3 text-left hover:bg-[#F2F0EA]/70 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-[#1C2421] truncate">
                            {near.name}
                          </div>
                          <div className="text-[11px] text-[#56635E]">
                            {CATEGORY_META[near.category].shortLabel}
                          </div>
                        </div>
                        <span className="font-mono font-tabular text-[11.5px] text-[#0F766E] shrink-0">
                          {formatDistance(distance)} {bearingToCardinal(bearing)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'metrics' && (
          <div className="space-y-4">
            <dl className="divide-y divide-[#EAE7DF] border-t border-b border-[#EAE7DF] text-[12.5px]">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#56635E]">Decimal Degrees</dt>
                <dd className="font-mono font-tabular text-[#1C2421] font-medium text-right">
                  {location.coordinates ? formatCoordinatesDD(location.coordinates) : 'Unplaced'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#56635E]">DMS Format</dt>
                <dd className="font-mono font-tabular text-[#1C2421] text-[11.5px] text-right">
                  {location.coordinates ? formatCoordinatesDMS(location.coordinates) : 'Unplaced'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#56635E]">Location Category</dt>
                <dd className="text-[#1C2421] font-semibold text-right">{meta.shortLabel}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#56635E]">Provenance Status</dt>
                <dd className="font-semibold text-right" style={{ color: prov.color }}>
                  {prov.shortLabel}
                </dd>
              </div>
              {distanceToAnchor && (
                <>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-[#56635E]">Distance to Campus Anchor</dt>
                    <dd className="font-mono font-tabular text-[#1C2421] font-semibold text-right">
                      {formatDistance(distanceToAnchor.meters)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-[#56635E]">Bearing from Anchor</dt>
                    <dd className="font-mono font-tabular text-[#1C2421] text-right">
                      {Math.round(distanceToAnchor.bearing)}° ({bearingToCardinal(distanceToAnchor.bearing)})
                    </dd>
                  </div>
                </>
              )}
              {polygonAreaSqM > 0 && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-[#56635E]">Footprint Area</dt>
                  <dd className="font-mono font-tabular text-[#1C2421] font-semibold text-right">
                    {formatArea(polygonAreaSqM)}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-[#56635E]">Last Updated</dt>
                <dd className="font-mono font-tabular text-[#56635E] text-[11.5px] text-right">
                  {location.updatedAt.slice(0, 10)}
                </dd>
              </div>
            </dl>

            <div className="p-3 rounded-lg bg-[#F2F0EA] text-[11.5px] text-[#56635E] leading-relaxed">
              <strong className="text-[#1C2421]">Geodetic Note:</strong> Straight-line distances and bearings use spherical haversine formulas. Polygon areas are derived only from verified OpenStreetMap or imported GeoJSON/KML boundaries.
            </div>

            {showMaintainerActions && location.coordinates && (
              <button
                type="button"
                onClick={() => onRepositionLocation(location)}
                className="w-full py-2 px-3 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12px] font-semibold text-[#1C2421] transition-colors cursor-pointer"
              >
                Reposition pin on map
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
