# Data & Operating Model

**Audit date:** 2026-12-29  
**Classification:** Current provenance rules, licensing boundaries, and verification controls

## 1. Provenance & Verification Controls Table

| Data Category | Primary Source | Current Status | Verification Control Required Before Marking `"Verified"` | Staleness Policy |
| --- | --- | --- | --- | --- |
| **Campus institutional records** | `src/data/baselineCampus.ts` + OSM + Google Places | Mixed (`verified_institutional` / `osm_live` / `google_places`) | Confirm building name, role, and GPS pin on satellite map or campus walk | Re-check each academic year |
| **Campus boundary / buildings / roads / paths** | OpenStreetMap Overpass API (`/api/osm/campus`) | Live crowdsourced (`osm_live`) | Visual check against satellite layer; note ODbL attribution | Cached server-side; manual refresh available |
| **Google Places & Routes** | Google Maps Platform (runtime API) | Live third-party | Display strictly according to Google Maps Platform Terms (no permanent scraping/export of proprietary Places datasets) | Runtime only |
| **Hostel listings** | `BASELINE_HOSTEL_LEADS` + maintainer `#manage` + 5 km OSM leads | Mostly leads / unverified | Confirm on KOSASS (`kosass.knust.edu.gh`), verify official bank payment guidance, phone/WhatsApp, exact gate coords, and rent period before setting `verificationStatus: 'verified'` | Re-verify every semester / admission cycle |
| **Student Essentials** | Campus records + 5 km OSM scan | Live unverified leads | Field check opening hours & closure status for top student spots | Re-check every semester |
| **Official KNUST URLs & Contacts** | `src/data/studentDeskResources.ts` | Checked `2026-12-29` | HTTP check + confirm target page is still `*.knust.edu.gh` official | Re-check quarterly & before admissions |
| **Gemini location profiles** | `/api/gemini/profile` | AI-assisted summary | Always clearly label AI-generated; never treat as official policy | Session-cached only |
| **Student feedback reports** | External Jotform (`263625032078051`) | External inbox | Manual maintainer triage before applying any edit via `#manage` | Review 2× weekly in pilot |
| **User bookmarks / shortlist / checklist** | IndexedDB + `localStorage` | Browser-local only | User owns JSON export/backup; cleared if browser site data wiped | User-controlled |

## 2. Licensing & Attribution Boundaries

- **OpenStreetMap data:** Governed by the Open Database License (ODbL). Must preserve attribution to OpenStreetMap contributors wherever OSM features are displayed.
- **Google Maps Platform:** Subject to Google Maps Platform Terms of Service. Keep Google Maps logos/attributions intact and do not bulk-store or redistribute Google Places coordinates as standalone CSV/JSON snapshots.
- **Official KNUST content:** Link out directly to `*.knust.edu.gh` rather than copying copyrighted handbooks, portals, or logos.

## 3. Data Governance Workflow (No Backend Required)

1. Student spots an error → clicks contextual **Report** / **Feedback** → submits on Jotform with copied page reference.
2. Maintainer checks Jotform inbox → verifies claim against official source or campus walk.
3. Maintainer opens `#manage` Data Studio → edits record or hostel → updates `lastVerifiedAt` → exports updated JSON snapshot as versioned backup.
