import {
  Car,
  Footprints,
  Loader2,
  MapPinPlus,
  Navigation,
  Ruler,
  Trash2,
  X,
} from 'lucide-react';
import { LatLng, MapClickMode, RouteState } from '../types/atlas';
import { computeTotalPathDistance, formatDistance, formatDuration } from '../utils/geo';

interface SpatialToolsBarProps {
  clickMode: MapClickMode;
  onSetClickMode: (mode: MapClickMode) => void;
  routeState: RouteState;
  onToggleTravelMode: (mode: 'WALKING' | 'DRIVING') => void;
  onClearRoute: () => void;
  onSwapRouteEndpoints: () => void;
  onRetryRoute: () => void;
  measurePoints: LatLng[];
  onUndoMeasurePoint: () => void;
  onClearMeasure: () => void;
}

export function SpatialToolsBar({
  clickMode,
  onSetClickMode,
  routeState,
  onToggleTravelMode,
  onClearRoute,
  onSwapRouteEndpoints,
  onRetryRoute,
  measurePoints,
  onUndoMeasurePoint,
  onClearMeasure,
}: SpatialToolsBarProps) {
  const showRouteCard = Boolean(
    routeState.origin ||
      routeState.destination ||
      clickMode === 'pick_route_start' ||
      clickMode === 'pick_route_end'
  );
  const showMeasureCard = clickMode === 'measure' || measurePoints.length > 0;
  const showMarkerPrompt =
    clickMode === 'add_marker' ||
    clickMode === 'reposition_marker' ||
    clickMode === 'calibrate_sw' ||
    clickMode === 'calibrate_ne';

  if (!showRouteCard && !showMeasureCard && !showMarkerPrompt) return null;

  const totalMeasure = computeTotalPathDistance(measurePoints);

  return (
    <div className="absolute top-3 left-3 right-3 sm:left-4 sm:right-auto z-20 flex flex-col gap-2 max-w-[380px] pointer-events-none">
      {showMarkerPrompt && (
        <div className="pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-[#14532D] text-[#FAF9F6] shadow-lg text-[12.5px]">
          <div className="flex items-center gap-2">
            <MapPinPlus className="w-4 h-4 text-[#B48A3E] shrink-0" />
            <span className="font-semibold">
              {clickMode === 'add_marker' && 'Click anywhere on the map to place a new marker'}
              {clickMode === 'reposition_marker' && 'Click the map to place this location pin'}
              {clickMode === 'calibrate_sw' && 'Click the map to set the South-West corner'}
              {clickMode === 'calibrate_ne' && 'Click the map to set the North-East corner'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSetClickMode('inspect')}
            className="text-xs font-semibold underline opacity-90 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {showRouteCard && (
        <div className="pointer-events-auto bg-[#FAF9F6]/96 backdrop-blur-sm border border-[#E2DFD7] rounded-xl shadow-lg p-3.5 space-y-2.5 text-[12px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-[#1C2421]">
              <Navigation className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Campus Route Planner</span>
            </div>
            <button
              type="button"
              onClick={onClearRoute}
              aria-label="Clear route"
              className="text-[#56635E] hover:text-[#1C2421] p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => onSetClickMode('pick_route_start')}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                clickMode === 'pick_route_start'
                  ? 'border-[#14532D] bg-[#E9F2EC] text-[#14532D]'
                  : 'border-[#E2DFD7] bg-white text-[#1C2421] hover:bg-[#F2F0EA]'
              }`}
            >
              <span className="truncate">
                <strong className="font-mono text-[10px] mr-1.5">A</strong>
                {routeState.origin?.label ?? 'Click map or dossier to pick start'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSetClickMode('pick_route_end')}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                clickMode === 'pick_route_end'
                  ? 'border-[#0F766E] bg-[#E6F4F2] text-[#0F766E]'
                  : 'border-[#E2DFD7] bg-white text-[#1C2421] hover:bg-[#F2F0EA]'
              }`}
            >
              <span className="truncate">
                <strong className="font-mono text-[10px] mr-1.5">B</strong>
                {routeState.destination?.label ?? 'Click map or dossier to pick destination'}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#F2F0EA] rounded-md">
              <button
                type="button"
                aria-pressed={routeState.travelMode === 'WALKING'}
                onClick={() => onToggleTravelMode('WALKING')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  routeState.travelMode === 'WALKING'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#56635E] hover:text-[#1C2421]'
                }`}
              >
                <Footprints className="w-3 h-3" />
                <span>Walk</span>
              </button>
              <button
                type="button"
                aria-pressed={routeState.travelMode === 'DRIVING'}
                onClick={() => onToggleTravelMode('DRIVING')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  routeState.travelMode === 'DRIVING'
                    ? 'bg-white text-[#14532D] shadow-sm'
                    : 'text-[#56635E] hover:text-[#1C2421]'
                }`}
              >
                <Car className="w-3 h-3" />
                <span>Drive</span>
              </button>
            </div>
            {routeState.origin && routeState.destination && (
              <button
                type="button"
                onClick={onSwapRouteEndpoints}
                className="text-[11px] font-semibold text-[#56635E] hover:text-[#1C2421] cursor-pointer"
              >
                Swap A/B
              </button>
            )}
          </div>

          {routeState.loading && (
            <div className="flex items-center gap-2 text-[#56635E] pt-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
              <span>Calculating route...</span>
            </div>
          )}
          {routeState.error && (
            <div className="flex items-start justify-between gap-2 text-[11.5px] text-[#9E2A2B] pt-1">
              <span>{routeState.error}</span>
              {routeState.origin && routeState.destination && (
                <button
                  type="button"
                  onClick={onRetryRoute}
                  className="font-semibold underline hover:opacity-80 shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}
          {routeState.distanceMeters !== null && !routeState.loading && (
            <div className="flex items-center justify-between pt-1.5 border-t border-[#E2DFD7] font-mono font-tabular">
              <span className="font-bold text-[#14532D]">
                {formatDistance(routeState.distanceMeters)}
              </span>
              {routeState.durationMillis !== null && (
                <span className="text-[#56635E]">
                  {formatDuration(routeState.durationMillis)}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {showMeasureCard && (
        <div className="pointer-events-auto bg-[#FAF9F6]/96 backdrop-blur-sm border border-[#E2DFD7] rounded-xl shadow-lg p-3 space-y-2 text-[12px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-[#1C2421]">
              <Ruler className="w-3.5 h-3.5 text-[#B48A3E]" />
              <span>Distance Measure</span>
            </div>
            <div className="flex items-center gap-1">
              {measurePoints.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onUndoMeasurePoint}
                    className="text-[11px] font-semibold text-[#56635E] hover:text-[#1C2421] px-1.5 py-0.5 cursor-pointer"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={onClearMeasure}
                    aria-label="Clear measurement"
                    className="text-[#9E2A2B] p-1 hover:bg-[#FAECEC] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  onClearMeasure();
                  onSetClickMode('inspect');
                }}
                aria-label="Close measure tool"
                className="text-[#56635E] hover:text-[#1C2421] p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[#56635E]">
            <span>
              {measurePoints.length === 0
                ? 'Click map points to measure'
                : `${measurePoints.length} point${measurePoints.length === 1 ? '' : 's'} placed`}
            </span>
            {measurePoints.length >= 2 && (
              <span className="font-mono font-tabular font-bold text-[#1C2421]">
                {formatDistance(totalMeasure)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
