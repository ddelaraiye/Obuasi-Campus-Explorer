import { HostelListing } from '../types/atlas';

/**
 * Verified-integrity baseline hostel leads for KNUST Obuasi Student Map.
 *
 * IMPORTANT:
 * - Zero fabricated coordinates, rents, facilities, contact numbers, ratings, or photos.
 * - Jabora Hostel and Lemez Hostel are preserved from the existing baseline as
 *   provisional leads awaiting direct verification in Obuasi.
 */
export const BASELINE_HOSTEL_LEADS: HostelListing[] = [
  {
    id: 'hostel-jabora',
    name: 'Jabora Hostel',
    description:
      'Private student hostel name referenced in public Obuasi housing discussions. Rent, room configurations, amenities, contact details, availability, and exact building coordinates have not yet been verified.',
    coordinates: null,
    neighbourhood: null,
    community: 'Obuasi',
    address: null,
    images: [],
    rentAmount: null,
    currency: 'GHS',
    rentPeriod: null,
    additionalCharges: null,
    lastPriceVerifiedAt: null,
    roomTypes: [],
    occupancy: null,
    facilities: [],
    otherAmenities: [],
    furnishing: null,
    availability: 'unconfirmed',
    availabilityConfirmedAt: null,
    contactDetails: {
      phone: null,
      whatsapp: null,
      notes: null,
    },
    provenance: 'provisional',
    verificationStatus: 'provisional',
    sourceReference: 'Public KNUST Obuasi student housing references',
    internalNotes:
      'Preserved from original campus explorer baseline (inst-jabora-hostel). Confirm location pin, current academic year rent, utilities, and contact details directly with management before marking verified.',
    lastVerifiedAt: null,
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'hostel-lemez',
    name: 'Lemez Hostel',
    description:
      'Student hostel name referenced in public KNUST housing listings for Obuasi. Affiliation status, rent, room options, utilities, contact details, availability, and exact coordinates remain unconfirmed.',
    coordinates: null,
    neighbourhood: null,
    community: 'Obuasi',
    address: null,
    images: [],
    rentAmount: null,
    currency: 'GHS',
    rentPeriod: null,
    additionalCharges: null,
    lastPriceVerifiedAt: null,
    roomTypes: [],
    occupancy: null,
    facilities: [],
    otherAmenities: [],
    furnishing: null,
    availability: 'unconfirmed',
    availabilityConfirmedAt: null,
    contactDetails: {
      phone: null,
      whatsapp: null,
      notes: null,
    },
    provenance: 'provisional',
    verificationStatus: 'provisional',
    sourceReference: 'Public KNUST housing portal references',
    internalNotes:
      'Preserved from original campus explorer baseline (inst-lemez-hostel). Verify coordinates, pricing, room availability, and public contact info before changing verification status.',
    lastVerifiedAt: null,
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
];
