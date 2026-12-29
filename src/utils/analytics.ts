export type AnalyticsEventName =
  | 'app_opened'
  | 'search_submitted'
  | 'hostel_detail_viewed'
  | 'hostel_contact_clicked'
  | 'hostel_directions_clicked'
  | 'place_saved'
  | 'place_shared'
  | 'campus_location_viewed'
  | 'service_detail_viewed'
  | 'feedback_opened'
  | 'feedback_submitted'
  | 'return_session';

export type AnalyticsPropertyValue = string | number | boolean | null;
export type AnalyticsProperties = Record<string, AnalyticsPropertyValue>;

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  properties: AnalyticsProperties;
  timestamp: string;
}

export interface AnalyticsProvider {
  id: string;
  track: (event: AnalyticsEvent) => void;
}

/**
 * Sensitive property keys blocked unconditionally before any event reaches
 * a registered provider. Prevents accidental PII or location-history leakage.
 */
const BLOCKED_PROPERTY_KEYS = new Set([
  'email',
  'password',
  'token',
  'access_token',
  'auth',
  'authorization',
  'phone',
  'whatsapp',
  'student_id',
  'studentid',
  'name',
  'lat',
  'lng',
  'latitude',
  'longitude',
  'coordinates',
  'location_history',
  'message',
  'submission',
  'notes',
  'internalnotes',
]);

let activeProvider: AnalyticsProvider | null = null;

export function registerAnalyticsProvider(provider: AnalyticsProvider | null): void {
  activeProvider = provider;
}

export function sanitizeAnalyticsProperties(
  raw?: Record<string, unknown>
): AnalyticsProperties {
  const clean: AnalyticsProperties = {};
  if (!raw || typeof raw !== 'object') return clean;

  for (const [key, value] of Object.entries(raw)) {
    const normalizedKey = key.trim().toLowerCase();
    if (!normalizedKey || BLOCKED_PROPERTY_KEYS.has(normalizedKey)) continue;

    if (
      value === null ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      clean[key] = value;
    } else if (typeof value === 'string') {
      // Drop strings that contain email addresses to avoid accidental PII capture
      if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(value)) continue;
      clean[key] = value.trim().slice(0, 120);
    }
  }

  return clean;
}

/**
 * Provider-independent event tracker. Safe no-op when no external analytics
 * provider is configured, so the application works identically without tracking.
 */
export function trackEvent(
  name: AnalyticsEventName,
  rawProperties?: Record<string, unknown>
): AnalyticsEvent {
  const event: AnalyticsEvent = {
    name,
    properties: sanitizeAnalyticsProperties(rawProperties),
    timestamp: new Date().toISOString(),
  };

  if (activeProvider) {
    try {
      activeProvider.track(event);
    } catch {
      // Never allow analytics failures to break student workflows
    }
  }

  return event;
}

const SESSION_FLAG_KEY = 'knust-obuasi-has-visited-v1';

/**
 * Detects whether this browser has opened the app on an earlier session
 * using a single boolean flag (no user ID, no fingerprint, no history).
 */
export function recordSessionStart(): { isReturnSession: boolean } {
  let isReturnSession = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      isReturnSession = window.localStorage.getItem(SESSION_FLAG_KEY) === '1';
      window.localStorage.setItem(SESSION_FLAG_KEY, '1');
    }
  } catch {
    isReturnSession = false;
  }

  trackEvent('app_opened', { isReturnSession });
  if (isReturnSession) {
    trackEvent('return_session', {});
  }
  return { isReturnSession };
}
