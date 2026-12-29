import { StudentRoute } from '../types/atlas';

export interface ParsedHashRoute {
  route: StudentRoute;
  locationId?: string;
  hostelId?: string;
  searchQuery?: string;
  feedbackContext?: string;
}

const VALID_ROUTES = new Set<StudentRoute>([
  'home',
  'explore',
  'hostels',
  'essentials',
  'saved',
  'guide',
  'desk',
  'feedback',
  'manage',
]);

/**
 * Parses URL hash routes including optional contextual query parameters, e.g.:
 *   #explore?location=inst-library
 *   #hostels?hostel=hostel-jabora
 *   #essentials?q=pharmacy
 *   #feedback?context=Hostel%20Finder%3A%20Jabora%20Hostel
 *   ?mode=manage
 */
export function parseRouteFromUrl(search: string, hash: string): ParsedHashRoute {
  const topParams = new URLSearchParams(search || '');
  if (topParams.get('mode') === 'manage') {
    return { route: 'manage' };
  }

  const stripped = (hash || '').replace(/^#/, '');
  if (!stripped) return { route: 'home' };

  const qIdx = stripped.indexOf('?');
  const rawRoute = (qIdx >= 0 ? stripped.slice(0, qIdx) : stripped).toLowerCase() as StudentRoute;
  const queryStr = qIdx >= 0 ? stripped.slice(qIdx + 1) : '';
  const params = new URLSearchParams(queryStr);

  const route: StudentRoute = VALID_ROUTES.has(rawRoute) ? rawRoute : 'home';
  const locationId = params.get('location')?.trim() || undefined;
  const hostelId = params.get('hostel')?.trim() || undefined;
  const searchQuery = params.get('q')?.trim() || undefined;
  const feedbackContext = params.get('context')?.trim() || undefined;

  return {
    route,
    locationId,
    hostelId,
    searchQuery,
    feedbackContext,
  };
}

export function buildHashRoute(
  route: StudentRoute,
  options?: {
    locationId?: string;
    hostelId?: string;
    searchQuery?: string;
    feedbackContext?: string;
  }
): string {
  if (route === 'home' && !options?.searchQuery && !options?.locationId && !options?.hostelId) {
    return '#';
  }
  const params = new URLSearchParams();
  if (options?.locationId) params.set('location', options.locationId);
  if (options?.hostelId) params.set('hostel', options.hostelId);
  if (options?.searchQuery) params.set('q', options.searchQuery);
  if (options?.feedbackContext) params.set('context', options.feedbackContext.slice(0, 140));
  const qs = params.toString();
  return qs ? `#${route}?${qs}` : `#${route}`;
}

export function buildShareableUrl(
  route: StudentRoute,
  options?: {
    locationId?: string;
    hostelId?: string;
    searchQuery?: string;
  }
): string {
  const hash = buildHashRoute(route, options);
  if (typeof window === 'undefined') return hash;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${hash}`;
}

export function buildWhatsAppShareUrl(title: string, url: string, detail?: string): string {
  const parts = [title];
  if (detail) parts.push(detail);
  parts.push(url);
  return `https://wa.me/?text=${encodeURIComponent(parts.join('\n'))}`;
}

export async function shareStudentLink(input: {
  title: string;
  text: string;
  url: string;
}): Promise<'native' | 'clipboard' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: input.title,
        text: input.text,
        url: input.url,
      });
      return 'native';
    } catch (err) {
      // If user dismissed share sheet, do not show an error
      if (err instanceof Error && err.name === 'AbortError') {
        return 'native';
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(input.url);
      return 'clipboard';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}
