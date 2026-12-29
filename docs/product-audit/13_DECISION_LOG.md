# Decision Log

| Date | Decision | Status | Rationale / Evidence |
| --- | --- | --- | --- |
| `2026-12-29` | Preserve complete existing Campus Explorer, Hostel Finder, Essentials, Guide, Saved Places, Data Studio, GIS imports, overlays, IndexedDB, and JSON backup/restore. | **Adopted** | Primary directive: evolve into utility validation release without stripping working capabilities. |
| `2026-12-29` | Position Hostel Finder as a **mapping/comparison companion** to official `kosass.knust.edu.gh` and prominently surface DoSA official bank-account payment safety rule. | **Adopted** | Confirmed via live public research that KOSASS operates an official Obuasi Campus hostel zone. |
| `2026-12-29` | Ship **Student Desk** (`#desk`) as the first targeted utility experiment (official `*.knust.edu.gh` links, public contacts, safety rules, local fresher checklist). | **Adopted** | Zero backend risk, high student trust value, immediately testable in pilot. |
| `2026-12-29` | Keep **Transport & Mobility Layer** as an unbuilt concept card (do not fabricate fares/schedules). | **Adopted** | Zero verified Obuasi transport field data exists yet. |
| `2026-12-29` | Embed redesigned Jotform (`https://form.jotform.com/263625032078051`) at `#feedback` with **copyable** page reference and **zero invented prefill field IDs**. | **Adopted** | Prevents broken query params and avoids fake local submission confirmation. |
| `2026-12-29` | Implement shareable hash deep links (`#explore?location=`, `#hostels?hostel=`, `#essentials?q=`, `#desk`, `#feedback?context=`) + WhatsApp sharing. | **Adopted** | Matches Ghanaian student WhatsApp sharing behavior with zero backend cost. |
| `2026-12-29` | Add provider-independent analytics abstraction (`src/utils/analytics.ts`) with 12 events, strict PII/coordinate stripping, and safe no-op default. | **Adopted** | Prepares pilot instrumentation cleanly without premature third-party vendor coupling. |
| `2026-12-29` | Keep top desktop navigation locked at 5 items (`Home`, `Explore`, `Hostels`, `Saved`, `Campus Guide`); surface Student Desk & Feedback via Home strip, Footer, and contextual view actions. | **Adopted** | Preserves calm single-line header hygiene; discoverability flagged for usability testing. |
| `2026-12-29` | Defer Firebase, Cloud SQL, user accounts, cross-device sync, and peer marketplace/bookings. | **Adopted** | Wait for 4-week pilot evidence; avoid premature infra and moderation liabilities. |
| `2026-12-29` | Record `campuspluggh.com` vs prompt-referenced `campusplug.app` nuance explicitly in competitive landscape. | **Adopted** | Prevents misattributing competitor domain details. |
| `2026-12-29` | Explicitly document missing `.git`, missing PR #1 branch, and zero completed student research. | **Adopted** | Strict factual honesty in audit deliverables. |
