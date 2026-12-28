import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Image as ImageIcon,
  MapPin,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORY_LIST,
  CampusCategory,
  CampusLocation,
  DataStudioTab,
  GeoreferencedOverlay,
  HostelListing,
  LatLng,
  MapClickMode,
  ProvenanceType,
  SpatialLayer,
} from '../types/atlas';
import {
  ImportResult,
  parseCsvUpload,
  parseGeoJsonUpload,
  parseKmlUpload,
} from '../utils/importers';
import { StorageBackend, exportLayerAsGeoJson } from '../utils/storage';
import { HostelManagerPanel } from './HostelManagerPanel';

interface DataStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  activeTab: DataStudioTab;
  onChangeTab: (tab: DataStudioTab) => void;
  editingLocation: CampusLocation | null;
  pickedCoord: LatLng | null;
  onConsumePickedCoord: () => void;
  onStartPickMarkerCoord: () => void;
  onSaveLocation: (loc: CampusLocation, isEdit: boolean) => void;
  onClearEditing: () => void;
  importedLayers: SpatialLayer[];
  layerLocationCounts: Record<string, number>;
  onAddImportedLayer: (layer: SpatialLayer, locations: CampusLocation[], summary: string) => void;
  onToggleLayer: (layerId: string) => void;
  onRemoveLayer: (layerId: string) => void;
  overlay: GeoreferencedOverlay | null;
  onSetOverlay: (overlay: GeoreferencedOverlay | null) => void;
  calibrationActive: boolean;
  onToggleCalibrationActive: (active: boolean) => void;
  onStartPickCorner: (corner: 'sw' | 'ne') => void;
  campusAnchorCoord: LatLng;
  clickMode: MapClickMode;
  osmLoading: boolean;
  osmFeatureCount: number;
  osmLastSynced: string | null;
  osmStaleFallback?: boolean;
  onSyncOsm: () => void;
  storageBackend: StorageBackend;
  persistenceError: string | null;
  onRetryPersist: () => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onExportCsv: () => void;
  onResetWorkspace: () => void;
  hostels: HostelListing[];
  onSaveHostel: (hostel: HostelListing) => void;
  onDeleteHostel: (id: string) => void;
  onImportHostels: (hostels: HostelListing[]) => void;
}

const LAYER_COLORS = ['#0F766E', '#14532D', '#B48A3E', '#1E3A5F', '#9A5B25', '#5B4B8A'];

export function DataStudioDrawer({
  open,
  onClose,
  activeTab,
  onChangeTab,
  editingLocation,
  pickedCoord,
  onConsumePickedCoord,
  onStartPickMarkerCoord,
  onSaveLocation,
  onClearEditing,
  importedLayers,
  layerLocationCounts,
  onAddImportedLayer,
  onToggleLayer,
  onRemoveLayer,
  overlay,
  onSetOverlay,
  calibrationActive,
  onToggleCalibrationActive,
  onStartPickCorner,
  campusAnchorCoord,
  clickMode,
  osmLoading,
  osmFeatureCount,
  osmLastSynced,
  osmStaleFallback,
  onSyncOsm,
  storageBackend,
  persistenceError,
  onRetryPersist,
  onExportJson,
  onImportJsonFile,
  onExportCsv,
  onResetWorkspace,
  hostels,
  onSaveHostel,
  onDeleteHostel,
  onImportHostels,
}: DataStudioDrawerProps) {
  // Marker form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CampusCategory>('academic');
  const [provenance, setProvenance] = useState<ProvenanceType>('user_added');
  const [latStr, setLatStr] = useState('');
  const [lngStr, setLngStr] = useState('');
  const [unit, setUnit] = useState('');
  const [zone, setZone] = useState('');
  const [description, setDescription] = useState('');
  const [facilitiesStr, setFacilitiesStr] = useState('');
  const [accessNotes, setAccessNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Import GIS state
  const [layerColor, setLayerColor] = useState(LAYER_COLORS[0]);
  const [pendingImport, setPendingImport] = useState<ImportResult | null>(null);
  const [importStatus, setImportStatus] = useState<{
    tone: 'success' | 'error';
    message: string;
    warnings?: string[];
  } | null>(null);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Export/Reset state
  const [confirmReset, setConfirmReset] = useState(false);

  const gisInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  // Populate form when editing a location
  useEffect(() => {
    if (editingLocation) {
      setName(editingLocation.name);
      setCategory(editingLocation.category);
      setProvenance(editingLocation.provenance);
      setLatStr(editingLocation.coordinates ? editingLocation.coordinates.lat.toFixed(6) : '');
      setLngStr(editingLocation.coordinates ? editingLocation.coordinates.lng.toFixed(6) : '');
      setUnit(editingLocation.unitOrDepartment ?? '');
      setZone(editingLocation.campusZone ?? '');
      setDescription(editingLocation.description);
      setFacilitiesStr(editingLocation.facilities.join('; '));
      setAccessNotes(editingLocation.accessNotes ?? '');
      setFormError(null);
    }
  }, [editingLocation]);

  // Apply picked map coordinates
  useEffect(() => {
    if (pickedCoord) {
      setLatStr(pickedCoord.lat.toFixed(6));
      setLngStr(pickedCoord.lng.toFixed(6));
      setFormError(null);
      onConsumePickedCoord();
    }
  }, [pickedCoord, onConsumePickedCoord]);

  if (!open) return null;

  const resetMarkerForm = () => {
    setName('');
    setCategory('academic');
    setProvenance('user_added');
    setLatStr('');
    setLngStr('');
    setUnit('');
    setZone('');
    setDescription('');
    setFacilitiesStr('');
    setAccessNotes('');
    setFormError(null);
    onClearEditing();
  };

  const handleMarkerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please provide a location name.');
      return;
    }

    let coords: LatLng | null = null;
    if (latStr.trim() || lngStr.trim()) {
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        setFormError('Please enter valid decimal coordinates (lat -90..90, lng -180..180).');
        return;
      }
      coords = { lat, lng };
    }

    const facilities = facilitiesStr
      .split(/[;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const record: CampusLocation = {
      id: editingLocation?.id ?? `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      category,
      coordinates: coords,
      geometry: editingLocation?.geometry,
      provenance: editingLocation ? provenance : provenance === 'verified_google' ? 'user_added' : provenance,
      description: description.trim() || 'Added locally in the KNUST Obuasi Campus Explorer.',
      unitOrDepartment: unit.trim() || undefined,
      campusZone: zone.trim() || undefined,
      facilities,
      accessNotes: accessNotes.trim() || undefined,
      address: editingLocation?.address,
      placeId: editingLocation?.placeId,
      sourceRef: editingLocation?.sourceRef ?? 'Manual entry via Data Studio',
      sourceLayerId: editingLocation?.sourceLayerId,
      rawProperties: editingLocation?.rawProperties,
      modifiedFromSource: editingLocation
        ? Boolean(
            editingLocation.sourceLayerId ||
              editingLocation.provenance !== 'user_added' ||
              editingLocation.modifiedFromSource
          )
        : undefined,
      updatedAt: new Date().toISOString(),
    };

    onSaveLocation(record, Boolean(editingLocation));
    resetMarkerForm();
  };

  const handleGisFile = async (file: File) => {
    setImportStatus(null);
    setPendingImport(null);
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let result: ImportResult;
      if (lower.endsWith('.kml')) {
        result = parseKmlUpload(text, file.name, layerColor);
      } else if (lower.endsWith('.csv')) {
        result = parseCsvUpload(text, file.name, layerColor);
      } else {
        result = parseGeoJsonUpload(text, file.name, layerColor);
      }
      setPendingImport(result);
    } catch (err) {
      setImportStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to parse GIS file.',
      });
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const layerWithColor = { ...pendingImport.layer, color: layerColor };
    onAddImportedLayer(layerWithColor, pendingImport.locations, pendingImport.summary);
    setImportStatus({
      tone: 'success',
      message: pendingImport.summary,
      warnings: pendingImport.warnings.length > 0 ? pendingImport.warnings.slice(0, 6) : undefined,
    });
    setPendingImport(null);
  };

  const handleOverlayImageUpload = (file: File) => {
    setCalibrationError(null);
    if (file.size > 8 * 1024 * 1024) {
      setCalibrationError(
        'Image exceeds 8 MB. Resize or compress it slightly before loading into the local browser workspace.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const latPad = 0.0025;
      const lngPad = 0.003;
      onSetOverlay({
        id: `overlay-${Date.now()}`,
        label: file.name.replace(/\.[^.]+$/, ''),
        imageDataUrl: reader.result,
        bounds: {
          north: campusAnchorCoord.lat + latPad,
          south: campusAnchorCoord.lat - latPad,
          east: campusAnchorCoord.lng + lngPad,
          west: campusAnchorCoord.lng - lngPad,
        },
        rotationDeg: 0,
        opacity: 0.65,
        visible: true,
        calibratedAt: new Date().toISOString(),
      });
      onToggleCalibrationActive(true);
    };
    reader.onerror = () => {
      setCalibrationError('Unable to read image file.');
    };
    reader.readAsDataURL(file);
  };

  const duplicateLayerMatch = pendingImport
    ? importedLayers.find(
        (layer) =>
          layer.contentHash &&
          pendingImport.preview.contentHash &&
          layer.contentHash === pendingImport.preview.contentHash
      )
    : null;

  return (
    <aside
      role="dialog"
      aria-label="Data Studio"
      className="fixed md:relative right-0 left-0 md:left-auto bottom-0 md:top-0 z-40 w-full md:w-[390px] lg:w-[410px] h-[72vh] md:h-full bg-[#FAF9F6] border-t md:border-t-0 md:border-l border-[#E2DFD7] flex flex-col shadow-2xl md:shadow-none shrink-0"
    >
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-[#E2DFD7] shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-[#1C2421] leading-tight">Data Studio</h2>
            <p className="text-[12px] text-[#56635E]">
              Author markers, import GIS files & calibrate campus plans
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Data Studio"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#56635E] hover:bg-[#F2F0EA] hover:text-[#1C2421] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div role="tablist" aria-label="Data Studio tabs" className="mt-3 grid grid-cols-5 gap-1 p-0.5 bg-[#F2F0EA] rounded-lg">
          {([
            ['markers', 'Campus'],
            ['hostels', 'Hostels'],
            ['import', 'GIS'],
            ['calibrate', 'Calibrate'],
            ['export', 'Backup'],
          ] as Array<[DataStudioTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => onChangeTab(id)}
              className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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

      {/* Body */}
      <div className="flex-1 overflow-y-auto atlas-scroll px-5 py-4 text-[13px]">
        {activeTab === 'hostels' && (
          <HostelManagerPanel
            hostels={hostels}
            onSaveHostel={onSaveHostel}
            onDeleteHostel={onDeleteHostel}
            onImportHostels={onImportHostels}
          />
        )}

        {activeTab === 'markers' && (
          <form onSubmit={handleMarkerSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-bold text-[#1C2421]">
                {editingLocation ? 'Edit Location' : 'Add Campus Marker'}
              </h3>
              {editingLocation && (
                <button
                  type="button"
                  onClick={resetMarkerForm}
                  className="text-[11.5px] font-semibold text-[#56635E] hover:text-[#1C2421] cursor-pointer"
                >
                  New marker
                </button>
              )}
            </div>

            {formError && (
              <div className="p-2.5 rounded-md bg-[#FAECEC] border border-[#E6C5C5] text-[12px] text-[#9E2A2B] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                Location Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Main Administration Block"
                className="w-full px-3 py-2 text-[13px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CampusCategory)}
                  className="w-full px-2.5 py-2 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
                >
                  {CATEGORY_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Verification Status
                </label>
                <select
                  value={provenance}
                  onChange={(e) => setProvenance(e.target.value as ProvenanceType)}
                  className="w-full px-2.5 py-2 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
                >
                  <option value="user_added">User-Added</option>
                  <option value="provisional">Provisional</option>
                  <option value="verified_institutional">Institutional</option>
                </select>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#F2F0EA] border border-[#E2DFD7] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[#1C2421]">
                  Coordinates (WGS84)
                </span>
                <button
                  type="button"
                  onClick={onStartPickMarkerCoord}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    clickMode === 'add_marker'
                      ? 'bg-[#14532D] text-white'
                      : 'bg-white text-[#14532D] border border-[#E2DFD7] hover:bg-[#E9F2EC]'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{clickMode === 'add_marker' ? 'Click map...' : 'Pick on map'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={latStr}
                  onChange={(e) => setLatStr(e.target.value)}
                  placeholder="Latitude"
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono bg-white border border-[#E2DFD7] rounded-md focus:outline-none focus:border-[#14532D]"
                />
                <input
                  type="text"
                  value={lngStr}
                  onChange={(e) => setLngStr(e.target.value)}
                  placeholder="Longitude"
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono bg-white border border-[#E2DFD7] rounded-md focus:outline-none focus:border-[#14532D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Faculty / Unit
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-1.5 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                  Campus Zone
                </label>
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-1.5 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of purpose and verified context..."
                className="w-full px-3 py-2 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D] resize-none"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                Facilities / Rooms (separate with ;)
              </label>
              <input
                type="text"
                value={facilitiesStr}
                onChange={(e) => setFacilitiesStr(e.target.value)}
                placeholder="e.g., Seminar Room A; Computer Lab; Wi-Fi"
                className="w-full px-3 py-1.5 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-semibold text-[#56635E] mb-1">
                Access & Entrance Notes
              </label>
              <input
                type="text"
                value={accessNotes}
                onChange={(e) => setAccessNotes(e.target.value)}
                placeholder="Nearest path, gate, or accessibility info"
                className="w-full px-3 py-1.5 text-[12.5px] bg-white border border-[#E2DFD7] rounded-lg focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 px-4 rounded-lg bg-[#14532D] text-[#FAF9F6] text-[13px] font-semibold hover:bg-[#0F4223] transition-colors cursor-pointer"
              >
                {editingLocation ? 'Save Changes' : 'Add to Atlas'}
              </button>
              {editingLocation && (
                <button
                  type="button"
                  onClick={resetMarkerForm}
                  className="py-2 px-3 rounded-lg border border-[#E2DFD7] bg-white text-[#56635E] text-[12.5px] font-semibold hover:bg-[#F2F0EA] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}

        {activeTab === 'import' && (
          <div className="space-y-4">
            <p className="text-[12.5px] text-[#56635E] leading-relaxed">
              Import verified campus boundaries, buildings, footpaths, or location lists in{' '}
              <span className="font-mono text-[#1C2421]">GeoJSON</span>,{' '}
              <span className="font-mono text-[#1C2421]">KML</span>, or{' '}
              <span className="font-mono text-[#1C2421]">CSV</span> format.
            </p>

            <div>
              <span className="block text-[11.5px] font-semibold text-[#56635E] mb-1.5">
                Layer Accent Color
              </span>
              <div className="flex items-center gap-2">
                {LAYER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setLayerColor(hex)}
                    aria-label={`Color ${hex}`}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      layerColor === hex ? 'border-[#1C2421] scale-110' : 'border-white shadow-sm'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleGisFile(file);
              }}
              onClick={() => gisInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#0F766E] bg-[#E6F4F2]'
                  : 'border-[#D4CFC4] bg-white hover:border-[#14532D]'
              }`}
            >
              <FileUp className="w-6 h-6 text-[#0F766E] mx-auto mb-2" />
              <div className="text-[13px] font-bold text-[#1C2421]">
                Drop a GIS file here or click to browse
              </div>
              <div className="text-[11.5px] text-[#56635E] mt-1 font-mono">
                .geojson · .json · .kml · .csv
              </div>
              <input
                ref={gisInputRef}
                type="file"
                accept=".geojson,.json,.kml,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleGisFile(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="p-3 rounded-lg bg-[#F2F0EA] text-[11.5px] text-[#56635E] space-y-1">
              <div className="font-semibold text-[#1C2421]">CSV Column Format</div>
              <div className="font-mono text-[10.5px] text-[#1C2421]">
                name, lat, lng, category, department, description, facilities
              </div>
            </div>

            {pendingImport && (
              <div className="p-3.5 rounded-xl bg-white border border-[#0F766E]/40 space-y-2.5 text-[12px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#0F766E] uppercase tracking-wide">
                      Import Preview · {pendingImport.preview.format}
                    </div>
                    <div className="font-bold text-[#1C2421] break-all">
                      {pendingImport.preview.fileName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    aria-label="Cancel import preview"
                    className="p-1 text-[#56635E] hover:text-[#1C2421] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px] border-t border-b border-[#EAE7DF] py-2">
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Features</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingImport.preview.featureCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Directory entries</dt>
                    <dd className="font-mono font-semibold text-[#1C2421]">
                      {pendingImport.preview.locationCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Skipped</dt>
                    <dd className="font-mono text-[#1C2421]">
                      {pendingImport.preview.skippedCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#56635E]">Duplicates</dt>
                    <dd className="font-mono text-[#1C2421]">
                      {pendingImport.preview.duplicateCount}
                    </dd>
                  </div>
                </dl>

                {pendingImport.preview.geometryTypes.length > 0 && (
                  <div className="text-[11px] text-[#56635E]">
                    <span className="font-semibold text-[#1C2421]">Geometries: </span>
                    <span className="font-mono">
                      {pendingImport.preview.geometryTypes.join(', ')}
                    </span>
                  </div>
                )}

                {pendingImport.preview.detectedAttributes.length > 0 && (
                  <div className="text-[11px] text-[#56635E]">
                    <span className="font-semibold text-[#1C2421]">Attributes: </span>
                    <span className="font-mono">
                      {pendingImport.preview.detectedAttributes.slice(0, 12).join(', ')}
                      {pendingImport.preview.detectedAttributes.length > 12 ? '…' : ''}
                    </span>
                  </div>
                )}

                {duplicateLayerMatch && (
                  <div className="p-2 rounded-md bg-[#F7F1E3] border border-[#E5D6B2] text-[#6E521C] text-[11px]">
                    This file matches the content of existing layer{' '}
                    <strong>{duplicateLayerMatch.name}</strong>. Confirming will add a duplicate layer.
                  </div>
                )}

                {pendingImport.preview.warnings.length > 0 && (
                  <ul className="list-disc pl-5 text-[11px] text-[#7A5B21] space-y-0.5 max-h-24 overflow-y-auto atlas-scroll">
                    {pendingImport.preview.warnings.slice(0, 8).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleConfirmImport}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#14532D] text-[#FAF9F6] text-[12px] font-semibold hover:bg-[#0F4223] cursor-pointer"
                  >
                    Confirm Import
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    className="py-2 px-3 rounded-lg border border-[#E2DFD7] bg-white text-[#56635E] text-[12px] font-semibold hover:bg-[#F2F0EA] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {importStatus && (
              <div
                className={`p-3 rounded-lg text-[12px] border space-y-1 ${
                  importStatus.tone === 'success'
                    ? 'bg-[#E9F2EC] border-[#BBD6C3] text-[#14532D]'
                    : 'bg-[#FAECEC] border-[#E6C5C5] text-[#9E2A2B]'
                }`}
              >
                <div className="flex items-start gap-2 font-semibold">
                  {importStatus.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{importStatus.message}</span>
                </div>
                {importStatus.warnings && (
                  <ul className="list-disc pl-6 text-[11px] opacity-90 space-y-0.5">
                    {importStatus.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {importedLayers.length > 0 && (
              <div className="pt-2 border-t border-[#E2DFD7] space-y-2">
                <h4 className="text-[12px] font-bold text-[#1C2421]">
                  Imported Layers ({importedLayers.length})
                </h4>
                <ul className="divide-y divide-[#EAE7DF] border border-[#E2DFD7] rounded-lg bg-white overflow-hidden">
                  {importedLayers.map((layer) => {
                    const markerCount = layerLocationCounts[layer.id] ?? 0;
                    return (
                      <li
                        key={layer.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: layer.color }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#1C2421] truncate">{layer.name}</div>
                            <div className="text-[11px] text-[#56635E] font-mono">
                              {layer.features.length} features · {markerCount} pins
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => exportLayerAsGeoJson(layer)}
                            aria-label={`Export ${layer.name} as GeoJSON`}
                            title="Export GeoJSON"
                            className="p-1.5 rounded hover:bg-[#F2F0EA] text-[#56635E] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleLayer(layer.id)}
                            aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                            aria-pressed={layer.visible}
                            className="p-1.5 rounded hover:bg-[#F2F0EA] text-[#56635E] cursor-pointer"
                          >
                            {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveLayer(layer.id)}
                            aria-label={`Remove layer ${layer.name}`}
                            title={
                              markerCount > 0
                                ? `Removes layer and its ${markerCount} linked marker(s)`
                                : 'Remove layer'
                            }
                            className="p-1.5 rounded hover:bg-[#FAECEC] text-[#9E2A2B] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'calibrate' && (
          <div className="space-y-4">
            <p className="text-[12.5px] text-[#56635E] leading-relaxed">
              Upload an official campus map or site plan image and align its South-West and North-East corners over satellite imagery.
            </p>

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="w-full py-3 px-4 border-2 border-dashed border-[#D4CFC4] hover:border-[#14532D] rounded-xl bg-white flex items-center justify-center gap-2 text-[13px] font-semibold text-[#1C2421] cursor-pointer transition-colors"
            >
              <ImageIcon className="w-4 h-4 text-[#0F766E]" />
              <span>{overlay ? 'Replace Campus Map Image' : 'Upload Campus Map Image'}</span>
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleOverlayImageUpload(file);
                e.target.value = '';
              }}
            />

            {calibrationError && (
              <div className="p-2.5 rounded-md bg-[#FAECEC] border border-[#E6C5C5] text-[12px] text-[#9E2A2B] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{calibrationError}</span>
              </div>
            )}

            <div className="p-2.5 rounded-lg bg-[#F2F0EA] text-[11px] text-[#56635E] leading-relaxed">
              <strong className="text-[#1C2421]">Alignment note:</strong> Two-corner placement with rotation is intended for visual overlay alignment, not survey-grade affine or polynomial georeferencing.
            </div>

            {overlay && (
              <div className="space-y-3.5 p-3.5 rounded-xl bg-white border border-[#E2DFD7]">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#1C2421] text-[13px] truncate">
                    {overlay.label}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSetOverlay({ ...overlay, visible: !overlay.visible })
                      }
                      className="p-1.5 rounded hover:bg-[#F2F0EA] text-[#56635E] cursor-pointer"
                      title={overlay.visible ? 'Hide overlay' : 'Show overlay'}
                    >
                      {overlay.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleCalibrationActive(false);
                        onSetOverlay(null);
                      }}
                      className="p-1.5 rounded hover:bg-[#FAECEC] text-[#9E2A2B] cursor-pointer"
                      title="Remove overlay"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Calibration handles toggle */}
                <button
                  type="button"
                  onClick={() => onToggleCalibrationActive(!calibrationActive)}
                  className={`w-full py-2 px-3 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                    calibrationActive
                      ? 'bg-[#B48A3E] text-white'
                      : 'bg-[#F2F0EA] text-[#1C2421] hover:bg-[#E7E3D9]'
                  }`}
                >
                  {calibrationActive ? 'Finish Drag Calibration' : 'Show Corner Drag Handles'}
                </button>

                {/* Opacity slider */}
                <div>
                  <div className="flex justify-between text-[11.5px] mb-1">
                    <span className="font-semibold text-[#56635E]">Overlay Opacity</span>
                    <span className="font-mono font-tabular text-[#1C2421]">
                      {Math.round(overlay.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={overlay.opacity}
                    onChange={(e) =>
                      onSetOverlay({ ...overlay, opacity: Number(e.target.value) })
                    }
                    className="w-full accent-[#14532D] cursor-pointer"
                  />
                </div>

                {/* Rotation slider */}
                <div>
                  <div className="flex justify-between text-[11.5px] mb-1">
                    <span className="font-semibold text-[#56635E]">Rotation</span>
                    <span className="font-mono font-tabular text-[#1C2421]">
                      {overlay.rotationDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={overlay.rotationDeg}
                    onChange={(e) =>
                      onSetOverlay({ ...overlay, rotationDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[#0F766E] cursor-pointer"
                  />
                </div>

                {/* Corner picking buttons */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartPickCorner('sw')}
                    className={`py-1.5 px-2.5 rounded-md text-[11.5px] font-semibold border cursor-pointer ${
                      clickMode === 'calibrate_sw'
                        ? 'bg-[#B48A3E] text-white border-[#B48A3E]'
                        : 'bg-[#FAF9F6] text-[#1C2421] border-[#E2DFD7] hover:bg-[#F2F0EA]'
                    }`}
                  >
                    Pick SW Corner
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartPickCorner('ne')}
                    className={`py-1.5 px-2.5 rounded-md text-[11.5px] font-semibold border cursor-pointer ${
                      clickMode === 'calibrate_ne'
                        ? 'bg-[#14532D] text-white border-[#14532D]'
                        : 'bg-[#FAF9F6] text-[#1C2421] border-[#E2DFD7] hover:bg-[#F2F0EA]'
                    }`}
                  >
                    Pick NE Corner
                  </button>
                </div>

                {/* Exact bounds readout */}
                <div className="pt-2 border-t border-[#EAE7DF] space-y-1 text-[11px] font-mono font-tabular text-[#56635E]">
                  <div className="flex justify-between">
                    <span>SW</span>
                    <span>
                      {overlay.bounds.south.toFixed(6)}, {overlay.bounds.west.toFixed(6)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>NE</span>
                    <span>
                      {overlay.bounds.north.toFixed(6)}, {overlay.bounds.east.toFixed(6)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-4">
            {/* OpenStreetMap Live Sync */}
            <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] space-y-2.5">
              <div>
                <h3 className="text-[13px] font-bold text-[#1C2421]">OpenStreetMap Live Data</h3>
                <p className="text-[12px] text-[#56635E] mt-0.5">
                  {osmFeatureCount > 0
                    ? `${osmFeatureCount} ${osmStaleFallback ? 'cached' : 'live'} features loaded${osmLastSynced ? ` · synced ${osmLastSynced.slice(11, 16)}` : ''}`
                    : 'Fetch real building footprints, roads, footpaths, and campus boundaries around KNUST Obuasi Campus.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onSyncOsm}
                disabled={osmLoading}
                className="w-full py-2 px-3 rounded-lg bg-[#0F766E] text-white text-[12.5px] font-semibold hover:bg-[#0B5D57] disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${osmLoading ? 'animate-spin' : ''}`} />
                <span>{osmLoading ? 'Syncing OSM...' : 'Re-sync OpenStreetMap Features'}</span>
              </button>
            </div>

            {/* Backup & Restore */}
            <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] space-y-2.5">
              <div>
                <h3 className="text-[13px] font-bold text-[#1C2421]">Local Atlas Backup</h3>
                <p className="text-[12px] text-[#56635E] mt-0.5">
                  Saved locally using{' '}
                  <span className="font-mono text-[#1C2421]">
                    {storageBackend === 'indexeddb'
                      ? 'IndexedDB'
                      : storageBackend === 'localstorage'
                      ? 'localStorage (fallback)'
                      : 'in-memory only'}
                  </span>
                  . Export JSON backups regularly to move workspaces across browsers.
                </p>
                {persistenceError && (
                  <div className="mt-2 p-2 rounded-md bg-[#FAECEC] border border-[#E6C5C5] text-[11.5px] text-[#9E2A2B] space-y-1">
                    <div>{persistenceError}</div>
                    <button
                      type="button"
                      onClick={onRetryPersist}
                      className="font-semibold underline cursor-pointer"
                    >
                      Retry save
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onExportJson}
                className="w-full py-2 px-3 rounded-lg bg-[#14532D] text-white text-[12.5px] font-semibold hover:bg-[#0F4223] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Atlas Workspace (JSON)</span>
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="w-full py-2 px-3 rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] text-[#1C2421] text-[12.5px] font-semibold hover:bg-[#F2F0EA] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Atlas Backup (JSON)</span>
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportJsonFile(file);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={onExportCsv}
                className="w-full py-2 px-3 rounded-lg border border-[#E2DFD7] bg-white text-[#1C2421] text-[12.5px] font-semibold hover:bg-[#F2F0EA] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Directory Locations (CSV)</span>
              </button>
            </div>

            {/* Reset workspace */}
            <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-2">
              <div className="text-[12px] font-semibold text-[#56635E]">Reset Local Workspace</div>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#9E2A2B] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear custom markers, layers & bookmarks</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetWorkspace();
                      setConfirmReset(false);
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#9E2A2B] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-md border border-[#E2DFD7] bg-white text-[12px] font-semibold text-[#56635E] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
