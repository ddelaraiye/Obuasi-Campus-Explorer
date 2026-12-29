# Repository & Capability Audit

**Scope:** source-level review based on the repository's current main-branch structure and previously inspected implementation. This is not a fresh runtime/browser test.

## Product structure observed

Student-facing experiences:
- Home / discovery
- Campus Explorer (Google Maps)
- Hostel Finder
- Student Essentials
- Campus Guide
- Saved Places

Maintainer/GIS experiences:
- Data Studio drawer
- Directory and location dossier
- Spatial tools
- Imported layers and georeferenced image overlay
- JSON workspace backup/restore

Backend capabilities observed:
- Express API
- OSM/Overpass proxy and cache
- Gemini profile endpoint

## Existing engineering strengths

- React + TypeScript + Vite client and Express server.
- Google Maps integration with Places and Routes capabilities.
- OSM feature retrieval for local context.
- Local-first workspace persistence and JSON backup.
- Spatial data import and overlay capabilities.
- Separation between student-facing discovery and maintainer GIS tooling.

## Known risks requiring a fresh verification pass

1. **Data trust:** baseline records and dynamic Places/OSM results need explicit provenance and verification status. Do not present algorithmic or third-party discovery as institutional verification.
2. **Coverage:** initial OSM query radius was narrower than a meaningful Obuasi-wide service directory. Expansion needs bounded querying, caching and rate limits.
3. **Persistence:** large datasets and images can exceed localStorage quota; ensure IndexedDB strategy and migration are verified.
4. **Import lifecycle:** imported layer removal must also handle locations derived from that layer, avoiding orphaned directory records.
5. **Importer completeness:** GeoJSON multi-geometries and KML MultiGeometry/inner rings need explicit tests.
6. **Map identity:** production map ID and API key configuration must be documented; a demo map ID is not a production configuration.
7. **External services:** Google Maps, Places, Routes, Overpass and Gemini must be tested with valid production-like credentials and quota handling.
8. **Feedback:** no in-product student feedback workflow was found in the inspected tree; system toasts are not user-submitted feedback.
9. **Analytics:** no product analytics or retention measurement was identified in the inspected files.
10. **Sharing and discoverability:** verify deep links, metadata previews and mobile share behaviour.

## Required browser acceptance tests

- Fresh session on mobile and desktop.
- Search and open campus location.
- Search and open an OSM-derived service.
- Open hostel record and inspect provenance/freshness.
- Save, revisit and remove a place.
- Import/export backup with hostels and shortlist.
- Remove imported layer and verify associated records are handled.
- Request directions.
- Simulate external API timeout/quota failure.
- Use keyboard navigation and screen reader labels.
- Test empty and stale-data states.

## Limitation

The audit does not claim the above issues are all present in the current latest code. They are specific verification risks surfaced by the source review and must be confirmed against the current branch and running app.
