import { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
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
} from '../types/atlas';
import { exportHostelsAsJson, parseHostelsJsonImport } from '../utils/storage';

interface HostelManagerPanelProps {
  hostels: HostelListing[];
  onSaveHostel: (hostel: HostelListing) => void;
  onDeleteHostel: (id: string) => void;
  onImportHostels: (hostels: HostelListing[]) => void;
}

export function HostelManagerPanel({
  hostels,
  onSaveHostel,
  onDeleteHostel,
  onImportHostels,
}: HostelManagerPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [neighbourhood, setNeighbourhood] = useState('');
  const [address, setAddress] = useState('');
  const [latStr, setLatStr] = useState('');
  const [lngStr, setLngStr] = useState('');
  const [rentStr, setRentStr] = useState('');
  const [rentPeriod, setRentPeriod] = useState<HostelRentPeriod | ''>('');
  const [additionalCharges, setAdditionalCharges] = useState('');
  const [furnishing, setFurnishing] = useState('');
  const [roomTypes, setRoomTypes] = useState<HostelRoomType[]>([]);
  const [facilities, setFacilities] = useState<HostelFacility[]>([]);
  const [availability, setAvailability] = useState<HostelAvailability>('unconfirmed');
  const [verificationStatus, setVerificationStatus] = useState<HostelVerificationStatus>('provisional');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setNeighbourhood('');
    setAddress('');
    setLatStr('');
    setLngStr('');
    setRentStr('');
    setRentPeriod('');
    setAdditionalCharges('');
    setFurnishing('');
    setRoomTypes([]);
    setFacilities([]);
    setAvailability('unconfirmed');
    setVerificationStatus('provisional');
    setPhone('');
    setWhatsapp('');
    setSourceRef('');
    setInternalNotes('');
    setImages([]);
    setError(null);
  };

  const startEdit = (h: HostelListing) => {
    setEditingId(h.id);
    setName(h.name);
    setDescription(h.description ?? '');
    setNeighbourhood(h.neighbourhood ?? '');
    setAddress(h.address ?? '');
    setLatStr(h.coordinates ? h.coordinates.lat.toFixed(6) : '');
    setLngStr(h.coordinates ? h.coordinates.lng.toFixed(6) : '');
    setRentStr(h.rentAmount !== null ? String(h.rentAmount) : '');
    setRentPeriod(h.rentPeriod ?? '');
    setAdditionalCharges(h.additionalCharges ?? '');
    setFurnishing(h.furnishing ?? '');
    setRoomTypes(h.roomTypes);
    setFacilities(h.facilities);
    setAvailability(h.availability);
    setVerificationStatus(h.verificationStatus);
    setPhone(h.contactDetails.phone ?? '');
    setWhatsapp(h.contactDetails.whatsapp ?? '');
    setSourceRef(h.sourceReference ?? '');
    setInternalNotes(h.internalNotes ?? '');
    setImages(h.images);
    setError(null);
  };

  const handlePhotoUpload = (file: File) => {
    if (file.size > 3 * 1024 * 1024) {
      setError('Photo exceeds 3 MB. Resize before uploading.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImages((prev) => [...prev.slice(0, 5), reader.result as string]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Hostel name is required.');
      return;
    }

    let coords: { lat: number; lng: number } | null = null;
    if (latStr.trim() || lngStr.trim()) {
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        setError('Enter valid decimal WGS84 coordinates.');
        return;
      }
      coords = { lat, lng };
    }

    let rentAmount: number | null = null;
    if (rentStr.trim()) {
      const n = Number(rentStr);
      if (!Number.isFinite(n) || n < 0) {
        setError('Rent must be a valid non-negative GHS amount.');
        return;
      }
      rentAmount = n;
    }

    const now = new Date().toISOString();
    const record: HostelListing = {
      id: editingId ?? `hostel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      description: description.trim() || null,
      coordinates: coords,
      neighbourhood: neighbourhood.trim() || null,
      community: 'Obuasi',
      address: address.trim() || null,
      images,
      rentAmount,
      currency: 'GHS',
      rentPeriod: rentPeriod || null,
      additionalCharges: additionalCharges.trim() || null,
      lastPriceVerifiedAt: rentAmount !== null ? now : null,
      roomTypes,
      occupancy: null,
      facilities,
      otherAmenities: [],
      furnishing: furnishing.trim() || null,
      availability,
      availabilityConfirmedAt: availability !== 'unconfirmed' ? now : null,
      contactDetails: {
        phone: phone.trim() || null,
        whatsapp: whatsapp.trim() || null,
        notes: null,
      },
      provenance:
        verificationStatus === 'verified' ? 'verified_property' : 'provisional',
      verificationStatus,
      sourceReference: sourceRef.trim() || 'Maintainer workspace entry',
      internalNotes: internalNotes.trim() || null,
      lastVerifiedAt: verificationStatus === 'verified' ? now : null,
      updatedAt: now,
    };

    onSaveHostel(record);
    resetForm();
  };

  const handleImportFile = async (file: File) => {
    setError(null);
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const { hostels: imported, warnings } = parseHostelsJsonImport(parsed);
      onImportHostels(imported);
      if (warnings.length > 0) {
        setError(`Imported ${imported.length} listing(s) with ${warnings.length} warning(s).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse hostel JSON file.');
    }
  };

  return (
    <div className="space-y-4 text-[12.5px]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#1C2421]">
          {editingId ? 'Edit Hostel Listing' : 'Manage Hostel Listings'}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportHostelsAsJson(hostels)}
            title="Export hostels JSON"
            className="p-1.5 rounded border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            title="Import hostels JSON"
            className="p-1.5 rounded border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-md bg-[#FAECEC] border border-[#E6C5C5] text-[#9E2A2B] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Hostel name *"
          className="w-full px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
        />
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Public student-facing description (leave blank if unverified)"
          className="w-full px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-lg resize-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={neighbourhood}
            onChange={(e) => setNeighbourhood(e.target.value)}
            placeholder="Neighbourhood"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street / landmark"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={latStr}
            onChange={(e) => setLatStr(e.target.value)}
            placeholder="Latitude (optional)"
            className="w-full px-2.5 py-1.5 font-mono bg-white border border-[#E2DFD7] rounded-lg"
          />
          <input
            type="text"
            value={lngStr}
            onChange={(e) => setLngStr(e.target.value)}
            placeholder="Longitude (optional)"
            className="w-full px-2.5 py-1.5 font-mono bg-white border border-[#E2DFD7] rounded-lg"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={rentStr}
            onChange={(e) => setRentStr(e.target.value)}
            placeholder="Rent (GHS)"
            className="w-full px-2.5 py-1.5 font-mono bg-white border border-[#E2DFD7] rounded-lg"
          />
          <select
            value={rentPeriod}
            onChange={(e) => setRentPeriod(e.target.value as HostelRentPeriod | '')}
            className="w-full px-2 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          >
            <option value="">Period (unconfirmed)</option>
            {(Object.keys(HOSTEL_RENT_PERIOD_LABELS) as HostelRentPeriod[]).map((p) => (
              <option key={p} value={p}>{HOSTEL_RENT_PERIOD_LABELS[p]}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={availability}
            onChange={(e) => setAvailability(e.target.value as HostelAvailability)}
            className="w-full px-2 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          >
            {(Object.keys(HOSTEL_AVAILABILITY_META) as HostelAvailability[]).map((a) => (
              <option key={a} value={a}>{HOSTEL_AVAILABILITY_META[a].label}</option>
            ))}
          </select>
          <select
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value as HostelVerificationStatus)}
            className="w-full px-2 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          >
            {(Object.keys(HOSTEL_VERIFICATION_META) as HostelVerificationStatus[]).map((v) => (
              <option key={v} value={v}>{HOSTEL_VERIFICATION_META[v].shortLabel}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Public phone"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
          <input
            type="text"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="WhatsApp number"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={furnishing}
            onChange={(e) => setFurnishing(e.target.value)}
            placeholder="Furnishing"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
          <input
            type="text"
            value={additionalCharges}
            onChange={(e) => setAdditionalCharges(e.target.value)}
            placeholder="Extra charges"
            className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
          />
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-[#56635E]">Room Types</span>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(HOSTEL_ROOM_TYPE_LABELS) as HostelRoomType[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() =>
                  setRoomTypes((prev) =>
                    prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                  )
                }
                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                  roomTypes.includes(r)
                    ? 'bg-[#14532D] text-white border-[#14532D]'
                    : 'bg-white text-[#56635E] border-[#E2DFD7]'
                }`}
              >
                {HOSTEL_ROOM_TYPE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-[#56635E]">Facilities</span>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(HOSTEL_FACILITY_LABELS) as HostelFacility[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() =>
                  setFacilities((prev) =>
                    prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
                  )
                }
                className={`px-2 py-0.5 rounded border text-[11px] cursor-pointer ${
                  facilities.includes(f)
                    ? 'bg-[#0F766E] text-white border-[#0F766E]'
                    : 'bg-white text-[#56635E] border-[#E2DFD7]'
                }`}
              >
                {HOSTEL_FACILITY_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[11.5px] font-semibold cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Add Photo ({images.length}/6)</span>
          </button>
          <input
            ref={imgInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handlePhotoUpload(f);
              e.target.value = '';
            }}
          />
          {images.length > 0 && (
            <button
              type="button"
              onClick={() => setImages([])}
              className="text-[11px] text-[#9E2A2B] hover:underline cursor-pointer"
            >
              Clear photos
            </button>
          )}
        </div>

        <input
          type="text"
          value={sourceRef}
          onChange={(e) => setSourceRef(e.target.value)}
          placeholder="Source reference"
          className="w-full px-2.5 py-1.5 bg-white border border-[#E2DFD7] rounded-lg"
        />
        <textarea
          rows={2}
          value={internalNotes}
          onChange={(e) => setInternalNotes(e.target.value)}
          placeholder="Internal verification notes (hidden from student view)"
          className="w-full px-2.5 py-1.5 bg-[#F2F0EA] border border-[#E2DFD7] rounded-lg resize-none"
        />

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 py-2 rounded-lg bg-[#14532D] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingId ? 'Save Hostel' : 'Add Hostel'}</span>
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2 rounded-lg border border-[#E2DFD7] bg-white font-semibold text-[#56635E] cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Current Hostels List */}
      <div className="pt-3 border-t border-[#E2DFD7] space-y-2">
        <h4 className="font-bold text-[#1C2421]">Current Listings ({hostels.length})</h4>
        <ul className="divide-y divide-[#EAE7DF] border border-[#E2DFD7] rounded-lg bg-white overflow-hidden">
          {hostels.map((h) => (
            <li key={h.id} className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-[#1C2421] truncate">{h.name}</div>
                <div className="text-[11px] text-[#56635E]">
                  {HOSTEL_VERIFICATION_META[h.verificationStatus].shortLabel}
                  {h.rentAmount !== null ? ` · GHS ${h.rentAmount.toLocaleString()}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(h)}
                  aria-label={`Edit ${h.name}`}
                  className="p-1.5 rounded hover:bg-[#F2F0EA] text-[#56635E] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteHostel(h.id)}
                  aria-label={`Delete ${h.name}`}
                  className="p-1.5 rounded hover:bg-[#FAECEC] text-[#9E2A2B] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
