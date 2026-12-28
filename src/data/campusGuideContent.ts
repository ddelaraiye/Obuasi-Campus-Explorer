import { CampusCategory, StudentRoute } from '../types/atlas';

export interface GuideLinkAction {
  label: string;
  route: StudentRoute;
  category?: CampusCategory;
  searchQuery?: string;
  locationId?: string;
}

export interface CampusGuideSection {
  id: string;
  chapterNumber: string;
  title: string;
  summary: string;
  bodyParagraphs: string[];
  checklist: string[];
  note?: string;
  actions: GuideLinkAction[];
}

/**
 * Fresher-focused practical guide grounded strictly in verified institutional
 * overview facts and general student orientation guidance. No unverified dates,
 * fee figures, internal procedures, or phone numbers are fabricated here.
 */
export const CAMPUS_GUIDE_SECTIONS: CampusGuideSection[] = [
  {
    id: 'understanding-knust-obuasi',
    chapterNumber: '01',
    title: 'Understanding KNUST Obuasi',
    summary: 'How the campus began and what programmes are publicly associated with it.',
    bodyParagraphs: [
      'KNUST Obuasi Campus is a satellite campus of Kwame Nkrumah University of Science and Technology in Obuasi, Ashanti Region, Ghana. It was established in 2019/2020 through a partnership among KNUST, AngloGold Ashanti Ghana, the Obuasi Municipal Assembly, and traditional leaders.',
      'The campus occupies repurposed office and residential infrastructure from the former AngloGold Ashanti Northern Mines enclave, commonly known as “Old AGC”. Because buildings were adapted rather than built as a single monolithic quad, learning the layout of blocks and pathways early makes daily movement much easier.',
    ],
    checklist: [
      'Publicly referenced programme clusters include Engineering, Allied Health Sciences, Business Administration, and Applied & Environmental Sciences.',
      'Because this student map separates confirmed institutional facts from provisional leads, check official KNUST notices for current academic calendars and timetables.',
    ],
    actions: [
      { label: 'Explore campus map', route: 'explore' },
      { label: 'View academic clusters', route: 'explore', category: 'academic' },
    ],
  },
  {
    id: 'departments-academic',
    chapterNumber: '02',
    title: 'Finding Departments & Academic Facilities',
    summary: 'Locating programme clusters, lecture spaces, labs, and study resources.',
    bodyParagraphs: [
      'Use Campus Explorer to filter by Academic, Lecture Halls, Labs & Research, or Libraries. Some institutional records do not yet have verified building coordinates on this map; they appear clearly marked as unplaced until confirmed.',
      'If a building name appears on your timetable but is not yet pinned, you can search Google Places directly from the Explore search bar or check nearby mapped footprints from OpenStreetMap.',
    ],
    checklist: [
      'Engineering disciplines referenced publicly include Geological, Metallurgical, Civil, Electrical & Electronic, Mechanical, Materials, and Geomatic Engineering.',
      'Allied Health programmes include Nursing, Midwifery, and Medical Laboratory Science.',
      'Always verify room allocations on your faculty noticeboard or official student portal.',
    ],
    actions: [
      { label: 'Engineering cluster', route: 'explore', locationId: 'inst-engineering-cluster' },
      { label: 'Allied Health', route: 'explore', locationId: 'inst-allied-health' },
      { label: 'Labs & Research', route: 'explore', category: 'laboratory' },
      { label: 'Libraries & Study', route: 'explore', category: 'library' },
    ],
  },
  {
    id: 'campus-orientation',
    chapterNumber: '03',
    title: 'Campus Orientation Tips for Freshers',
    summary: 'Practical ways to get comfortable with the campus layout during your first week.',
    bodyParagraphs: [
      'Open Explore and toggle between Roadmap, Satellite, and Hybrid views to orient yourself around major footpaths, entrances, and building clusters. Satellite imagery is especially helpful when recognising roof shapes, shaded courtyards, and paved approaches.',
      'Bookmark places you visit frequently so they remain one tap away in Saved, and use the walking route tool to estimate realistic travel times between study areas and entrances.',
    ],
    checklist: [
      'Save key buildings to your Saved Places list for quick lookup between lectures.',
      'Test walking routes on the map before morning classes to spot the shortest approaches.',
      'Look at data source labels so you know whether a pin comes from OpenStreetMap, Google Places, or institutional records.',
    ],
    actions: [
      { label: 'Open interactive map', route: 'explore' },
      { label: 'View Saved Places', route: 'saved' },
    ],
  },
  {
    id: 'finding-accommodation',
    chapterNumber: '04',
    title: 'Finding Student Accommodation',
    summary: 'How to browse, verify, shortlist, and compare hostels across Obuasi.',
    bodyParagraphs: [
      'Student accommodation is spread across Obuasi, not just immediately beside the campus gates. Use the Hostel Finder to browse verified listings alongside provisional leads, switch between list and map views, and compare up to three options side by side.',
      'Never rely solely on an unconfirmed online name or old rent figure. Always inspect the verification status and last-confirmed date before paying a deposit or committing to a room.',
    ],
    checklist: [
      'Confirm whether rent is quoted per academic year, per semester, or per month—and ask about extra utility or maintenance charges.',
      'Ask directly about water supply, backup power, bathroom sharing, kitchen access, and security arrangements.',
      'Check the actual distance and travel route between the hostel and campus rather than guessing.',
      'Only pay fees through officially recognised landlords, hostel managers, or university-acknowledged channels after inspecting the room if possible.',
    ],
    note: 'Hostel listings marked Provisional or Unconfirmed are leads awaiting field verification. This app never fabricates prices, availability, ratings, or phone numbers.',
    actions: [
      { label: 'Open Hostel Finder', route: 'hostels' },
      { label: 'View Jabora Hostel lead', route: 'hostels', searchQuery: 'Jabora' },
      { label: 'View Lemez Hostel lead', route: 'hostels', searchQuery: 'Lemez' },
    ],
  },
  {
    id: 'nearby-essentials',
    chapterNumber: '05',
    title: 'Discovering Nearby Essentials',
    summary: 'Finding food, printing, shops, banks, ATMs, and pharmacies around Obuasi.',
    bodyParagraphs: [
      'The Student Essentials view brings together everyday services around campus and wider Obuasi using live OpenStreetMap data and on-demand Google Places search.',
      'Because local business hours and services change frequently, treat map listings as discovery leads and confirm opening hours before travelling far.',
    ],
    checklist: [
      'Check printing, photocopying, and stationery shops before assignment deadlines.',
      'Locate nearby pharmacies, grocery shops, and banks/ATMs early in the semester.',
      'Tap any discovered service to inspect its location and calculate directions from campus.',
    ],
    actions: [
      { label: 'Browse Student Essentials', route: 'essentials' },
      { label: 'Find food on map', route: 'explore', category: 'dining' },
    ],
  },
  {
    id: 'administrative-facilities',
    chapterNumber: '06',
    title: 'Understanding Administrative Facilities',
    summary: 'Where campus coordination and registry services fit into your semester.',
    bodyParagraphs: [
      'Administrative offices and registry functions support admissions, student records, registration enquiries, and general campus coordination. Confirm exact office block numbers and service hours via official KNUST Obuasi Campus communication channels, as office locations are still being mapped on this platform.',
    ],
    checklist: [
      'Keep your student ID details and registration confirmations handy before visiting any administrative desk.',
      'Confirm opening hours and document checklists through official university notices.',
    ],
    actions: [
      { label: 'Administration record', route: 'explore', locationId: 'inst-administration-registry' },
      { label: 'Filter Administration', route: 'explore', category: 'administration' },
    ],
  },
  {
    id: 'getting-around',
    chapterNumber: '07',
    title: 'Getting Around Obuasi',
    summary: 'Using walking routes, driving directions, and distance measurement.',
    bodyParagraphs: [
      'Obuasi is a hilly mining municipality, so straight-line distances on a map do not always tell the full story about walking effort. Use Google Maps walking and driving route tools inside Explore and Hostel Profiles to inspect real road and footpath paths.',
      'When exploring accommodation outside the immediate campus perimeter, use the 5 km discovery extent in Hostels and Essentials to see neighbourhoods and connecting roads clearly.',
    ],
    checklist: [
      'Switch to Hybrid or Satellite view to inspect road surfaces, hills, and footpath connections.',
      'Use the Measure Distance tool in Explore to estimate quick point-to-point walks.',
      'Save key transport points, parking areas, and campus entrances as bookmarks.',
    ],
    actions: [
      { label: 'Transport & entrances', route: 'explore', category: 'transport' },
      { label: 'Hostel map view', route: 'hostels' },
    ],
  },
  {
    id: 'support-welfare',
    chapterNumber: '08',
    title: 'Student Support & Welfare',
    summary: 'Locating health services and keeping reliable campus information handy.',
    bodyParagraphs: [
      'Bookmark nearby clinics, hospitals, and pharmacies in Student Essentials so you can reach health information quickly when needed. For official student welfare, counselling, security, or emergency contact numbers, always refer directly to verified KNUST Obuasi Campus notices provided during orientation.',
    ],
    checklist: [
      'Save the nearest confirmed clinic or pharmacy to your Saved Places list.',
      'Keep official university orientation handouts and emergency contacts stored offline on your phone.',
      'Export a JSON backup of your Saved Places and hostel shortlist if switching browsers or devices.',
    ],
    actions: [
      { label: 'Health facilities on map', route: 'explore', category: 'health' },
      { label: 'Open Essentials', route: 'essentials' },
    ],
  },
];
