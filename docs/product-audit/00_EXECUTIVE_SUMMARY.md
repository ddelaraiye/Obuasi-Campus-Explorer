# Utility & Viability Audit — Executive Summary

**Status:** Desk audit in progress; primary student validation outstanding.  
**Product:** KNUST Obuasi Student Map  
**Decision:** Proceed with a Utility Validation Release. Do not begin full cloud migration yet.

## Executive assessment

The repository already contains a substantial student-facing product and GIS foundation: campus exploration, hostel discovery, local essentials, campus guidance, saved places, Google Maps/Places/Routes, OSM-derived data, spatial imports and a maintainer Data Studio.

The central product risk is not a lack of features. It is whether the product solves frequent, meaningful student jobs with sufficiently trustworthy information to earn repeat use.

The strongest initial positioning is a **location-aware student utility companion for KNUST Obuasi and its surrounding community**. The map is a differentiating capability that connects discovery, mobility and local information; it should not constrain the product to navigation.

## Findings supported by desk research

1. KNUST already operates KOSASS, an official off-campus accommodation support system that includes an Obuasi directory. It provides hostel information, classifications, directions and owner interaction. Our Hostel Finder must complement this service, not present itself as the official booking channel. [KOSASS](https://kosass.knust.edu.gh/) and [Obuasi directory](https://kosass.knust.edu.gh/obuasi-campus).
2. KOSASS's published FAQ says price and amenities filtering have not been implemented. This is a potential usability gap, not proof that students will switch platforms. [KOSASS FAQ](https://kosass.knust.edu.gh/faqs).
3. Individual Obuasi listings can have incomplete price or map information. For example, Lemez lists prices as N/A and says map view is unavailable. This supports a data-quality opportunity; it does not authorise copying contact details or implying current availability. [Lemez listing](https://kosass.knust.edu.gh/obuasi-campus/lemez-hostel).
4. Ghanaian student platforms already market campus marketplaces and student discovery. HallUp presents accommodation, food, books and provider connections; Campus Plug and Quickspace offer student commerce/listings. A generic marketplace is therefore not a defensible differentiator by itself. [HallUp](https://hallup.app/), [Campus Plug](https://www.campusplug.app/), [Quickspace](https://quickspacegh.com/).
5. KNUST's Directorate of Student Affairs describes KOSASS as its accommodation support mechanism and identifies risks around fragmented hostel information and fraud. [DoSA accommodation](https://dosa.knust.edu.gh/page/accommodation).

## Product thesis to test

"KNUST Obuasi Student Map helps students discover useful local services, understand their surroundings, access trusted university resources and navigate everyday student life through one location-aware companion."

This is a hypothesis, not validated product-market fit.

## Priority recommendations

- **P0 — Trust and task completion:** audit current student journeys, data freshness, search, mobile usability, empty states, source attribution and shareability.
- **P0 — Feedback loop:** introduce a simple, contextual feedback experience with durable storage, moderation and a maintainer review process.
- **P1 — Research:** conduct student interviews and observed usability tests before selecting new major modules.
- **P1 — Candidate opportunity tests:** investigate Obuasi mobility/transport information and a curated student resource hub. Do not build either at scale without evidence and maintainable data sources.
- **P2 — Growth:** test direct sharing, student ambassadors, orientation distribution and QR entry points.
- **Deferred:** full authentication, cross-device personal sync, marketplace transactions, public social features and large cloud migration.

## What is not yet known

No primary student interviews, representative survey, live usage analytics, retention cohort data, field verification or cost baseline have been supplied to this audit. These must remain explicit unknowns. Do not fabricate demand, user counts, retention or survey outcomes.

## Release gate

A Utility Validation Release is ready only when:
- core journeys are usable on mobile;
- the feedback route receives submissions durably and safely;
- the pilot has defined tasks and success measures;
- data provenance and freshness are visible;
- actual students have tested the release;
- results and next decisions are documented.

## Immediate decision

Complete the repository/UX audit, deploy a durable feedback channel, prepare research instruments, and run a small pilot. Revisit architecture only after requirements for shared data, personal sync and maintainer operations are evidenced.
