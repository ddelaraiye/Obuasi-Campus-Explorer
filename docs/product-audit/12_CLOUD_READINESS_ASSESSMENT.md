# Cloud Readiness Assessment

**Audit date:** 2026-12-29  
**Decision:** **DEFER** Firebase, Cloud SQL, user accounts, and backend databases during the Utility Validation Release.

## 1. Why Local-First Is Correct Right Now

1. **Zero authentication friction:** Students open the map immediately — critical on mobile data during fresher arrival.
2. **Zero PII custody risk:** No passwords, no student IDs, no emails, no server-side location histories.
3. **Zero hosting/database lock-in:** IndexedDB handles custom markers, GIS imports, overlays, hostel drafts, bookmarks, and shortlist smoothly, with JSON backup/restore covering single-device portability.
4. **No validated multi-user demand yet:** Pilot retention and cross-device sync demand remain unmeasured.

## 2. Clear Triggers to Revisit Cloud Infrastructure

| Trigger | Threshold / Evidence | Recommended Option |
| --- | --- | --- |
| **Shared live hostel directory** | Maintainers need instant updates visible to all students without redeploying JSON baselines | Lightweight read-only Firestore collection or static signed JSON CDN feed (still no student login required!) |
| **Verified maintainer accounts** | >= 3 student reps actively curating data from separate devices | Firebase Auth + Firestore Security Rules (RBAC) |
| **Student cross-device sync** | >= 40% Week-2+ pilot retention AND repeated requests to sync Saved Places across phone/laptop | Optional opt-in student sign-in (Google/email) — keep anonymous browsing 100% intact |
| **Relational queries / booking / moderation** | Post-validation expansion into structured reviews, relational bookings, or multi-campus management | Cloud SQL (PostgreSQL) + Express API with full security audit |
| **Analytics ingestion** | Ready to collect aggregate usage metrics during pilot | Register a privacy-respecting provider (e.g., Plausible/Umami/PostHog cookieless) inside `src/utils/analytics.ts` (`registerAnalyticsProvider`) — zero component changes required |

## 3. Architectural Readiness Notes

- `src/utils/analytics.ts` already isolates event tracking behind `AnalyticsProvider` and strips sensitive keys (`email`, `password`, `token`, `phone`, `whatsapp`, `lat`, `lng`, `coordinates`, etc.).
- `src/utils/storage.ts` already validates workspace schemas strictly (`validateBackupPayload`, merge vs replace), easing any future import into a cloud store.
- **Explicit warning:** Do **not** treat `#manage` / `?mode=manage` as security authentication — it is strictly local workflow separation until real server-side auth is provisioned.
