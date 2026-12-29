# Current UX and Utility Audit

**Audit date:** 2026-12-29  
**Classification:** Direct code findings & UX review (hypotheses clearly marked)

## 1. Confirmed Strengths

- **Clear separation between student & maintainer surfaces:** Desktop top navigation contains 5 calm student links (`Home`, `Explore`, `Hostels`, `Saved`, `Campus Guide`) plus one contextual action zone (`Essentials` / `Explore Map`, or `Directory` / `Tools` on Explore). Maintainer Data Studio is isolated under `#manage` / `?mode=manage` with an explicit non-authentication disclaimer.
- **Honest provenance and null handling:** Hostel sorting pushes missing rent, missing distance, and unverified timestamps to the bottom rather than treating unknowns as `0`. OSM leads carry explicit `"unverified"` disclaimers.
- **Data durability transparency:** Failed IndexedDB writes surface an explicit retry/export alert banner rather than silently dropping edits.
- **Zero-pill editorial aesthetic:** High readability with calm off-white (`#FAF9F6`), muted borders (`#E2DFD7`), forest green (`#14532D`), and clear typographic hierarchy.

## 2. UX & Utility Gaps Identified in Code

| Area | Finding (Code Fact) | Student Impact (Hypothesis) | Utility Release Action |
| --- | --- | --- | --- |
| Feedback loop | Previously had **no** in-app feedback, bug report, or missing-place reporting path. | Outdated hostel info or missing buildings silently erode trust. | **Fixed:** Added `#feedback` Jotform view + contextual report links on Home, Dossier, Hostel Finder, Essentials, Saved Places, Student Desk, Footer. |
| Shareability | Previously `window.history.replaceState` wrote bare `#route` without item IDs or queries. | Students could not drop a direct WhatsApp link to a specific hostel or building. | **Fixed:** Added `src/utils/share.ts` supporting `#explore?location=`, `#hostels?hostel=`, `#essentials?q=`, `#desk`, `#feedback?context=`. |
| Official resource entry | Students navigating between campus map and KNUST portals (`studentportal`, `kosass`, `dosa`, `uits`) had no verified launchpad. | Freshers risk landing on unofficial sites or unofficial payment channels. | **Fixed:** Added **Student Desk** (`#desk`) with verified portals, DoSA/KOSASS safety rules, and local fresher checklist. |
| Hostel safety framing | Previously Hostel Finder had no official KOSASS reference or bank-payment fraud warning. | Freshers might assume Hostel Finder is the official booking portal or pay unofficial agents. | **Fixed:** Added explicit KOSASS companion banner inside `HostelFinderView` and safety rules in `StudentDeskView`. |
| Usage visibility | Previously zero event instrumentation existed. | Cannot measure whether students return or use hostels vs campus map vs essentials. | **Fixed:** Added provider-independent `src/utils/analytics.ts` (no-op until configured). |
| Hostel field completeness | Baseline hostel entries are leads requiring on-the-ground verification (rent, room availability, verified phone/WhatsApp, exact gate coords). | Empty or outdated pricing reduces real-world hostel decision value. | **Requires field data:** Do not fabricate; collect verified fields via campus audit. |
| Transport schedules / fares | No verified Obuasi shuttle/trotro routes, fares, or pickup schedules exist in repo. | Commuting students still need reliable pickup points & fare expectations. | **Deferred / Requires field data:** Concept documented in `07_PRODUCT_DIRECTION.md`. |
| Mobile low-bandwidth resilience | Embedded Jotform iframe and live Overpass queries depend on mobile connectivity. | High latency on congested mobile data. | **Mitigated partially:** Added iframe loading indicator + direct external Jotform link + cached Overpass fallback. |
| Discoverability of Student Desk & Feedback | Top header stays locked at 5 items on desktop and 5 tabs on mobile to avoid crowding. | Users must discover Student Desk and Feedback via Home strip, Footer, or contextual links. | **Requires student validation:** Test discoverability during usability sessions. |

## 3. Accessibility & Mobile Notes

- Header items use `whitespace-nowrap shrink-0` to avoid wrapping.
- Mobile bottom tab bar uses fixed `h-14` (`56px`, `< 8%` on standard mobile height).
- Interactive buttons expose `aria-current`, `aria-expanded`, `aria-pressed`, and clear `aria-label` attributes where icon-only.
- **Unverified in browser:** Full screen-reader audit, contrast check under bright outdoor sunlight, and real 3G/4G Android performance remain untested until field usability sessions.
