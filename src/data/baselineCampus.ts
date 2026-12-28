import { CampusLocation, LatLng } from '../types/atlas';

/**
 * Regional map seed for Obuasi, Ashanti Region, Ghana (approximate municipal zone).
 * Immediately upon load, the app queries Google Places API (New) `Place.searchByText`
 * for "KNUST Obuasi Campus, Obuasi, Ghana" and snaps the map camera and OpenStreetMap
 * Overpass query to the live verified campus anchor.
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
    'Established through a partnership among KNUST, AngloGold Ashanti Ghana, the Obuasi Municipal Assembly, and traditional leaders on the repurposed former AngloGold Ashanti Northern Mines enclave (Old AGC).',
  programmeClusters: [
    'Engineering Programmes (Geological, Metallurgical, Civil, Electrical & Electronic, Mechanical, Materials, Geomatic)',
    'Allied Health Sciences (Nursing, Midwifery, Medical Laboratory Science)',
    'Business Administration Programmes',
    'Applied & Environmental Sciences',
  ],
};

/**
 * Baseline directory entries grounded strictly in verified institutional records.
 * None of these entries carry fabricated coordinates: `coordinates: null` means
 * they appear in the Directory under "Unplaced" until located via Google Places,
 * OpenStreetMap, GIS import, or manual placement in Data Studio.
 */
export const BASELINE_INSTITUTIONAL_RECORDS: CampusLocation[] = [
  {
    id: 'inst-engineering-cluster',
    name: 'Engineering Programmes Cluster',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Houses KNUST Obuasi undergraduate engineering programmes aligned with mining, geology, infrastructure, and industrial operations in the Ashanti Region.',
    unitOrDepartment: 'College of Engineering (Obuasi Campus)',
    campusZone: 'Academic Core (building coordinates pending verification)',
    facilities: [
      'Geological Engineering',
      'Metallurgical Engineering',
      'Civil Engineering',
      'Electrical & Electronic Engineering',
      'Mechanical & Materials Engineering',
      'Geomatic Engineering',
    ],
    accessNotes: 'Exact block entrance coordinates are not yet verified. Use Data Studio to assign a pin or import campus GIS data.',
    sourceRef: 'KNUST / AngloGold Ashanti partnership public records',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-allied-health',
    name: 'Allied Health Sciences Programmes',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Undergraduate health sciences teaching and clinical-track programmes delivered at KNUST Obuasi Campus.',
    unitOrDepartment: 'College of Health Sciences (Obuasi Campus)',
    campusZone: 'Academic Core (building coordinates pending verification)',
    facilities: ['Nursing', 'Midwifery', 'Medical Laboratory Science'],
    accessNotes: 'Exact teaching block and clinical training coordinates are pending field verification.',
    sourceRef: 'KNUST Obuasi Campus academic listings',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-business-admin',
    name: 'Business Administration Programmes',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Management and business administration undergraduate teaching unit operating at the Obuasi satellite campus.',
    unitOrDepartment: 'KNUST School of Business (Obuasi Campus)',
    campusZone: 'Academic Core (building coordinates pending verification)',
    facilities: ['Business Administration', 'Management options'],
    accessNotes: 'Exact classroom block coordinates pending field verification.',
    sourceRef: 'KNUST Obuasi Campus academic listings',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-environmental-science',
    name: 'Environmental & Applied Sciences',
    category: 'academic',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Applied science teaching and environmental studies unit connected to the broader Obuasi mining and ecological landscape.',
    unitOrDepartment: 'College of Science (Obuasi Campus)',
    campusZone: 'Academic Core (building coordinates pending verification)',
    facilities: ['Environmental Science', 'Applied Sciences'],
    accessNotes: 'Exact laboratory and faculty room coordinates pending field verification.',
    sourceRef: 'KNUST Obuasi Campus academic listings',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-administration-registry',
    name: 'Campus Administration & Registry',
    category: 'administration',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Central coordination offices managing academic registry, campus operations, and student support within the retrofitted former AGC administrative complex.',
    unitOrDepartment: 'Office of the Campus Management & Registry',
    campusZone: 'Administrative Zone (pending pin verification)',
    facilities: ['Campus Coordination', 'Registry Services', 'Student Support'],
    accessNotes: 'Place the verified building pin using satellite view or a GeoJSON import.',
    sourceRef: 'Public institutional overview',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-ict-elearning',
    name: 'ICT & E-Learning Support Facilities',
    category: 'laboratory',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Computer laboratories, campus connectivity nodes, and audio-visual lecture support enabling hybrid and virtual learning.',
    unitOrDepartment: 'IT Support Unit (Obuasi Campus)',
    campusZone: 'Pending coordinate verification',
    facilities: ['Computer Labs', 'Campus Internet Connectivity', 'Audio-Visual E-Learning'],
    sourceRef: 'Public campus infrastructure reports',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-library-resources',
    name: 'Library & Learning Resources',
    category: 'library',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Library and reading support modelled after the main KNUST Kumasi library framework; exact wing coordinates pending verification.',
    unitOrDepartment: 'University Library Services (Obuasi Extension)',
    campusZone: 'Pending coordinate verification',
    facilities: ['Reading Spaces', 'Digital Resource Access'],
    sourceRef: 'Public institutional records',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-lecture-halls',
    name: 'Campus Lecture Halls & Seminar Rooms',
    category: 'lecture_hall',
    coordinates: null,
    provenance: 'verified_institutional',
    description:
      'Retrofitted and expanded lecture blocks serving undergraduate cohorts across engineering, science, business, and health sciences.',
    unitOrDepartment: 'Central Teaching Facilities',
    campusZone: 'Academic Core (pending individual hall coordinates)',
    facilities: ['Lecture Theatres', 'Classrooms', 'Hybrid Lecture Setups'],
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
      'Referenced in public KNUST Obuasi student housing records as a student hostel option. Exact coordinates have not yet been verified on this map.',
    unitOrDepartment: 'Student Accommodation / Private Partner',
    campusZone: 'Obuasi Student Housing Corridor (unplaced)',
    facilities: ['Student accommodation'],
    sourceRef: 'Public KNUST Obuasi housing references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'inst-lemez-hostel',
    name: 'Lemez Hostel',
    category: 'accommodation',
    coordinates: null,
    provenance: 'provisional',
    description:
      'Referenced in public KNUST student housing listings for the Obuasi area. Exact building coordinates are awaiting field verification.',
    unitOrDepartment: 'Student Accommodation / Private Partner',
    campusZone: 'Obuasi Student Housing Corridor (unplaced)',
    facilities: ['Student accommodation'],
    sourceRef: 'Public KNUST housing portal references',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
];
