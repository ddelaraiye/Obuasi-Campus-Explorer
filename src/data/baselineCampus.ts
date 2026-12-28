import { CampusLocation, LatLng } from '../types/atlas';

/**
 * Regional map seed for Obuasi, Ashanti Region, Ghana (approximate municipal zone).
 * Immediately upon load, the app queries Google Places API (New) `Place.searchByText`
 * for "KNUST Obuasi Campus, Obuasi, Ghana", validates candidates, and snaps the camera
 * and OpenStreetMap Overpass query to the resolved campus anchor.
 */
export const OBUASI_REGIONAL_CAMERA_SEED: LatLng = {
  lat: 6.2022,
  lng: -1.6675,
};

export const OBUASI_REGIONAL_ZOOM = 15;

export const VERIFIED_CAMPUS_FACTS = {
  officialName: 'KNUST Obuasi Campus',
  parentInstitution: 'Kwame Nkrumah University of Science and Technology (KNUST)',
  location: 'Obuasi, Ashanti Region, Ghana',
  established: '2019 / 2020',
  siteHistory:
    'Established through a partnership among KNUST, AngloGold Ashanti Ghana, the Obuasi Municipal Assembly, and traditional leaders, repurposing former AngloGold Ashanti Northern Mines enclave infrastructure ("Old AGC").',
  programmeClusters: [
    'Engineering Programmes (e.g., Geological, Metallurgical, Civil, Electrical & Electronic, Mechanical, Materials, Geomatic)',
    'Allied Health Sciences (Nursing, Midwifery, Medical Laboratory Science)',
    'Business Administration Programmes',
    'Applied & Environmental Sciences',
  ],
};

/**
 * Baseline directory entries grounded strictly in public institutional records.
 * Zero fabricated coordinates: `coordinates: null` ensures unlocated units remain
 * clearly listed under "Unplaced" until located via verified GIS data or field mapping.
 */
export const BASELINE_INSTITUTIONAL_RECORDS: CampusLocation[] = [
  {
    id: 'inst-engineering-cluster',
    name: 'Engineering Programmes Cluster',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Public KNUST Obuasi programme group covering undergraduate engineering disciplines aligned with mining, geology, and industrial sectors. Individual building locations are unconfirmed on this map.',
    unitOrDepartment: 'KNUST College of Engineering (Obuasi Campus)',
    campusZone: 'Unplaced — building coordinates pending verification',
    facilities: [
      'Geological Engineering',
      'Metallurgical Engineering',
      'Civil Engineering',
      'Electrical & Electronic Engineering',
      'Mechanical & Materials Engineering',
      'Geomatic Engineering',
    ],
    accessNotes: 'Exact block entrance coordinates are unconfirmed. Assign a verified pin via Data Studio or import campus GIS data.',
    sourceRef: 'Public KNUST / AngloGold Ashanti partnership records',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-allied-health',
    name: 'Allied Health Sciences Programmes',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Undergraduate health sciences programmes documented for KNUST Obuasi Campus. Specific teaching rooms and clinical facility coordinates remain unconfirmed.',
    unitOrDepartment: 'KNUST College of Health Sciences (Obuasi Campus)',
    campusZone: 'Unplaced — building coordinates pending verification',
    facilities: ['Nursing', 'Midwifery', 'Medical Laboratory Science'],
    accessNotes: 'Exact teaching block coordinates are pending field verification.',
    sourceRef: 'Public KNUST Obuasi Campus programme references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-business-admin',
    name: 'Business Administration Programmes',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Undergraduate business administration and management programmes offered at KNUST Obuasi Campus. Classroom block locations are unconfirmed.',
    unitOrDepartment: 'KNUST School of Business (Obuasi Campus)',
    campusZone: 'Unplaced — building coordinates pending verification',
    facilities: ['Business Administration'],
    accessNotes: 'Exact classroom block coordinates pending field verification.',
    sourceRef: 'Public KNUST Obuasi Campus programme references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-environmental-science',
    name: 'Environmental & Applied Sciences',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Applied and environmental science programmes referenced in public KNUST Obuasi documentation. Specific lab locations remain unconfirmed.',
    unitOrDepartment: 'KNUST College of Science (Obuasi Campus)',
    campusZone: 'Unplaced — building coordinates pending verification',
    facilities: ['Environmental Science'],
    accessNotes: 'Exact laboratory coordinates pending field verification.',
    sourceRef: 'Public KNUST Obuasi Campus programme references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-administration-registry',
    name: 'Campus Administration & Registry',
    category: 'administration',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Administrative coordination and student registry function for the campus within repurposed former AngloGold Ashanti infrastructure. Exact block coordinates are unconfirmed.',
    unitOrDepartment: 'Campus Management & Registry',
    campusZone: 'Unplaced — pending pin verification',
    facilities: [],
    accessNotes: 'Specific office locations and hours are not yet verified. Place a confirmed pin using satellite view or GeoJSON import.',
    sourceRef: 'Public KNUST / AngloGold Ashanti partnership overview',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-ict-elearning',
    name: 'ICT & E-Learning Facilities',
    category: 'laboratory',
    coordinates: null,
    provenance: 'provisional',
    description:
      'Public reports reference computer laboratory and virtual learning infrastructure on campus. Exact room inventories and coordinates are unconfirmed.',
    unitOrDepartment: 'IT Support Unit (unconfirmed room allocation)',
    campusZone: 'Unplaced — pending coordinate verification',
    facilities: [],
    sourceRef: 'Public campus infrastructure press reports (unverified field inventory)',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-library-resources',
    name: 'Library & Learning Resources',
    category: 'library',
    coordinates: null,
    provenance: 'provisional',
    description:
      'Library and reading support referenced as a satellite campus extension service. Exact wing location, capacity, and hours remain unconfirmed.',
    unitOrDepartment: 'Library Services (Obuasi Campus)',
    campusZone: 'Unplaced — pending coordinate verification',
    facilities: [],
    sourceRef: 'Public institutional overview (details pending verification)',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-lecture-halls',
    name: 'Lecture Halls & Classrooms',
    category: 'lecture_hall',
    coordinates: null,
    provenance: 'provisional',
    description:
      'General entry representing teaching spaces across retrofitted campus blocks. Individual hall names, capacities, and coordinates are not yet recorded.',
    unitOrDepartment: 'Teaching Facilities (unmapped)',
    campusZone: 'Unplaced — pending individual hall coordinates',
    facilities: [],
    sourceRef: 'Public campus infrastructure reports',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-jabora-hostel',
    name: 'Jabora Hostel',
    category: 'accommodation',
    coordinates: null,
    provenance: 'provisional',
    description:
      'Private student hostel name referenced in public Obuasi housing listings. Affiliation status, capacity, and exact building coordinates remain unconfirmed.',
    unitOrDepartment: 'Student Accommodation (unverified listing)',
    campusZone: 'Obuasi area — unplaced',
    facilities: [],
    sourceRef: 'Public KNUST Obuasi student housing references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-lemez-hostel',
    name: 'Lemez Hostel',
    category: 'accommodation',
    coordinates: null,
    provenance: 'provisional',
    description:
      'Student hostel name referenced in public KNUST housing listings for Obuasi. Affiliation status and exact coordinates remain unconfirmed.',
    unitOrDepartment: 'Student Accommodation (unverified listing)',
    campusZone: 'Obuasi area — unplaced',
    facilities: [],
    sourceRef: 'Public KNUST housing portal references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
];
