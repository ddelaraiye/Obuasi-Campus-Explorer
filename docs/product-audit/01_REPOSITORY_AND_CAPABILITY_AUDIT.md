# Repository and Capability Audit

**Audit date:** 2026-12-29  
**Classification:** Confirmed facts & direct code findings

## 1. Environment & Git Status Disclosure

- **Missing Git metadata:** Workspace root has no `.git` repository (`git status` cannot be run).
- **Missing PR #1 / branch context:** The draft PR `https://github.com/ddelaraiye/Obuasi-Campus-Explorer/pull/1` and branch `product/utility-validation-release` are **not** present in this container.
- **No pre-existing `docs/` folder:** All files in `docs/product-audit/` were created in this release pass.
- **PR #1 merge status:** Not merged; outside container control.

## 2. Runtime Architecture

- **Frontend:** React 19 + TypeScript + Vite 8 SPA (`index.html`, `src/main.tsx`, `src/App.tsx`).
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`).
- **Mapping & spatial libraries:** `@vis.gl/react-google-maps` (Google Maps JS API, satellite/hybrid/atlas modes, Places discovery, Routes API), custom SVG/markers, clustering, plus live OpenStreetMap Overpass proxy.
- **Backend:** Express server (`server.ts`) mounting Vite middleware in development and providing server-side proxy routes (`/api/osm/campus`, `/api/gemini/profile`) so API keys remain server-side.
- **Persistence:** IndexedDB primary storage with automatic non-destructive migration from legacy `localStorage` and safe fallback (`src/utils/storage.ts`), plus JSON backup/restore (merge vs replace review modal) and CSV export.

## 3. Complete Application Module Inventory

### Views & UI Components (`src/components/` — 14 files)
1. `AtlasMap.tsx` — Google Maps canvas, layers, clustering, routes, measure tool, nearby radius, calibration overlay, Places resolution.
2. `CampusGuideView.tsx` — Fresher orientation & campus navigation guide linking into map/hostel routes.
3. `CategoryIcon.tsx` — Distinct category iconography for campus locations.
4. `DataStudioDrawer.tsx` — Maintainer Workspace drawer (`?mode=manage` / `#manage`) for markers, GIS imports, overlays, OSM sync, hostels, backup/restore.
5. `DirectoryRail.tsx` — Searchable, filterable campus directory rail.
6. `EssentialsView.tsx` — Student Essentials discovery (food, printing, shopping, transport, banks/ATMs, health/pharmacy, digital) with live 5 km OSM scan.
7. `FeedbackView.tsx` — **[NEW]** Embedded Jotform feedback hub with privacy disclosure, copyable context banner, loading state, and direct fallback link.
8. `HomeView.tsx` — Welcome home & unified search across campus locations, hostels, and Google Places, plus Student Desk & Feedback entry strip.
9. `HostelFinderView.tsx` — List/map Hostel Finder, filters, sorting (null-last), shortlist, 3-way comparison, OSM lead scanner, KOSASS companion notice, WhatsApp/link share, report button.
10. `HostelManagerPanel.tsx` — Maintainer hostel CRUD and import tool inside Data Studio.
11. `LocationDossier.tsx` — Overview/spatial/Gemini profile/follow-up dossier with bookmark, route, measure, share, and report actions.
12. `SavedView.tsx` — Unified Saved Places & hostel shortlist/compare view with backup import/export and feedback link.
13. `SpatialToolsBar.tsx` — Active route planner, distance measurement, and pin-drop toolbar.
14. `StudentDeskView.tsx` — **[NEW]** Verified official KNUST portal links, DoSA/KOSASS payment safety rules, local fresher checklist, and published general contacts.

### Data Modules (`src/data/` — 4 files)
- `baselineCampus.ts` — Verified baseline institutional campus records & regional Obuasi camera seed.
- `baselineHostels.ts` — Initial hostel leads (`BASELINE_HOSTEL_LEADS`) with honest provenance/unverified markers where pricing/availability is unknown.
- `campusGuideContent.ts` — Structured campus guide entries linking directly to routes/categories.
- `studentDeskResources.ts` — **[NEW]** Official `*.knust.edu.gh` portals, public contacts, DoSA/KOSASS safety rules, and `localStorage`-backed fresher checklist.

### Utilities (`src/utils/` — 5 files)
- `analytics.ts` — **[NEW]** Provider-independent event tracker (12 events, PII/coordinate stripping, safe no-op).
- `geo.ts` — Haversine, centroid, area, bearings, DD/DMS formatting, `mapOsmTagsToCategory`.
- `importers.ts` — GeoJSON, KML, and CSV spatial importers with normalization.
- `share.ts` — **[NEW]** Hash deep-link parser/builder, shareable URL helper, WhatsApp share link builder, Web Share API + clipboard fallback.
- `storage.ts` — IndexedDB persistence, schema validation, merge/replace backup logic, CSV/JSON export, UI preferences.

## 4. Capability Matrix

| Capability | Status | Data Source / Persistence | Notes |
| --- | --- | --- | --- |
| Campus Explorer & satellite view | Implemented | Google Maps + OSM Overpass + Baseline | Single `<APIProvider>` in `App.tsx` |
| Directory search & category filters | Implemented | Local merged records + Google Places | Emits sanitized `search_submitted` |
| Location Dossier + Gemini profile | Implemented | `/api/gemini/profile` + local metadata | Includes Share & Report buttons |
| Walking/driving route planning | Implemented | Google Routes API via `AtlasMap` | Works from Explore & Hostel Finder |
| Distance measurement & nearby radius | Implemented | Client-side Haversine + map overlay | Preserved intact |
| Hostel Finder + shortlist + compare | Implemented | Baseline + local maintainer + 5 km OSM | Companion to official KOSASS |
| Student Essentials | Implemented | Campus records + 5 km OSM scan | Supports `#essentials?q=...` |
| Campus Guide | Implemented | Static curated content | Deep-links into Explore/Hostels |
| Student Desk | Implemented | Verified official links + `localStorage` | Experiment in `#desk` |
| Feedback & Ideas | Implemented | Embedded Jotform iframe | No fake local submit confirmation |
| Saved Places & Backup/Restore | Implemented | IndexedDB + JSON/CSV export | Review modal shows hostel/shortlist counts |
| Maintainer Data Studio | Implemented | Local browser only (`#manage`) | Explicit non-auth disclaimer |
| User accounts / cross-device sync | Deferred | None | Pending student validation |
