export type ResourceGroupId = 'portals' | 'accommodation' | 'support' | 'admissions';

export interface OfficialResource {
  id: string;
  group: ResourceGroupId;
  title: string;
  organization: string;
  description: string;
  url: string;
  lastChecked: string;
  note?: string;
}

export interface OfficialContact {
  id: string;
  label: string;
  value: string;
  href: string;
  note: string;
  lastChecked: string;
}

export interface FresherChecklistItem {
  id: string;
  label: string;
  hint: string;
}

/**
 * Authoritative KNUST web resources verified via public web research on 2026-12-29.
 * This app links to and explains official systems without duplicating portals,
 * login flows, registration, or payment processing.
 */
export const OFFICIAL_RESOURCES: OfficialResource[] = [
  {
    id: 'res-obuasi-campus',
    group: 'portals',
    title: 'KNUST Obuasi Campus Website',
    organization: 'KNUST Obuasi Campus',
    description:
      'Official campus site covering programmes, campus announcements, library links, and general updates.',
    url: 'https://obuasicampus.knust.edu.gh/',
    lastChecked: '2026-12-29',
  },
  {
    id: 'res-student-portal',
    group: 'portals',
    title: 'KNUST Student Portal',
    organization: 'University Information Technology Services (UITS)',
    description:
      'Official portal for course registration, academic records, results, and student profile management.',
    url: 'https://studentportal.knust.edu.gh/',
    lastChecked: '2026-12-29',
    note: 'Sign in only on the official *.knust.edu.gh domain.',
  },
  {
    id: 'res-uits',
    group: 'support',
    title: 'UITS IT Support & HelpDesk',
    organization: 'University Information Technology Services (UITS)',
    description:
      'Support for institutional email, Student Portal login issues, Wi-Fi, and learning management systems.',
    url: 'https://uits.knust.edu.gh/',
    lastChecked: '2026-12-29',
  },
  {
    id: 'res-kosass',
    group: 'accommodation',
    title: 'KOSASS Off-Campus Accommodation Portal',
    organization: 'Directorate of Student Affairs (DoSA)',
    description:
      'Official KNUST Off-Campus Students’ Accommodation Support System. Select the Obuasi Campus zone to view recognized hostels and accommodation classes.',
    url: 'https://kosass.knust.edu.gh/',
    lastChecked: '2026-12-29',
    note: 'Use the Obuasi Campus filter on KOSASS. Verify current availability and payment instructions directly before paying.',
  },
  {
    id: 'res-dosa',
    group: 'support',
    title: 'Directorate of Student Affairs (DoSA)',
    organization: 'KNUST DoSA',
    description:
      'Official student welfare guidance, Students Welfare Assurance Plan, accommodation oversight, and special-needs support.',
    url: 'https://dosa.knust.edu.gh/',
    lastChecked: '2026-12-29',
  },
  {
    id: 'res-admissions',
    group: 'admissions',
    title: 'KNUST Admissions Portal',
    organization: 'KNUST Admissions',
    description:
      'Central undergraduate and postgraduate application information, entry requirements, and admission status.',
    url: 'https://admissions.knust.edu.gh/',
    lastChecked: '2026-12-29',
  },
];

/**
 * Publicly listed general KNUST contact channels checked on 2026-12-29.
 * Confirm hours and direct Obuasi-specific extensions via the official site.
 */
export const OFFICIAL_CONTACTS: OfficialContact[] = [
  {
    id: 'contact-call-centre',
    label: 'KNUST Contact Centre (General Support)',
    value: '+233 (0) 50 009 9299',
    href: 'tel:+233500099299',
    note: 'Published on knust.edu.gh for general inquiries.',
    lastChecked: '2026-12-29',
  },
  {
    id: 'contact-admissions-email',
    label: 'Admissions Email',
    value: 'admissions@knust.edu.gh',
    href: 'mailto:admissions@knust.edu.gh',
    note: 'Central KNUST admissions inquiries.',
    lastChecked: '2026-12-29',
  },
];

export const ACCOMMODATION_SAFETY_RULES: string[] = [
  'Check the hostel on the official KOSASS portal (Obuasi Campus zone) before sending any deposit.',
  'Per DoSA guidance, pay bed-space fees only into the official bank account of the respective hostel — avoid cash payments to unauthorized individuals or unofficial mobile money accounts.',
  'Inspect the room, water supply, electricity, bathrooms, and distance to campus personally (or via a trusted contact) before committing.',
  'Confirm whether utilities, furniture, or maintenance fees are included in the quoted GHS rent and which period it covers.',
];

export const FRESHER_CHECKLIST_ITEMS: FresherChecklistItem[] = [
  {
    id: 'chk-portal',
    label: 'Confirm access to the official KNUST Student Portal & institutional email',
    hint: 'Use UITS HelpDesk if login fails.',
  },
  {
    id: 'chk-kosass',
    label: 'Cross-check hostel options on KOSASS (Obuasi Campus zone)',
    hint: 'Verify official payment instructions before paying.',
  },
  {
    id: 'chk-route',
    label: 'Save your hostel & main lecture block to Saved Places',
    hint: 'Use Explore Map to check walking or driving time.',
  },
  {
    id: 'chk-essentials',
    label: 'Locate nearest pharmacy, food spot, printing shop, and ATM',
    hint: 'Browse Student Essentials and confirm opening hours.',
  },
  {
    id: 'chk-calendar',
    label: 'Verify registration deadlines on official KNUST notices',
    hint: 'Never rely solely on forwarded WhatsApp messages.',
  },
];

const CHECKLIST_STORAGE_KEY = 'knust-obuasi-fresher-checklist-v1';

export function loadChecklistState(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveChecklistState(completedIds: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(completedIds));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
