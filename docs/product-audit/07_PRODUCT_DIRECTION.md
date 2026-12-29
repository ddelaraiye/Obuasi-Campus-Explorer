# Product Direction & Targeted Experiments

**Audit date:** 2026-12-29  
**Product framing:** A location-aware **student companion and digital utility hub** for KNUST Obuasi — helping students navigate campus, compare accommodation safely, find everyday essentials, and reach official university services quickly.

---

## 1. Strategic Guardrails

- **Map is infrastructure, not the headline:** Students come to solve a practical task (find a lecture area, check a hostel, open the right KNUST portal, share a pin on WhatsApp).
- **Zero fabricated data:** Unknown prices, vacancies, bus schedules, or fares stay blank/labeled `"Unverified"`.
- **Single-source trust:** Never recreate KNUST logins or official payment channels. Link to authoritative `*.knust.edu.gh` portals.
- **Evidence before cloud:** Stay local-first until the 4-week pilot proves repeat usage.

---

## 2. Experiment Card A — **Student Desk** (`#desk`, SHIPPED in this release)

- **Hypothesis:** Freshers and returning students value a single, trustworthy launchpad combining official KNUST portals (`obuasicampus`, `kosass`, `studentportal`, `uits`, `dosa`, `admissions`), public contacts, DoSA/KOSASS payment safety rules, and a local first-week checklist.
- **Why this experiment first:** Zero backend cost, zero privacy risk, high trust value, and immediately testable in the upcoming pilot.
- **Implementation:** Live at `#desk` (`src/components/StudentDeskView.tsx` + `src/data/studentDeskResources.ts`), linked from the Home utility strip.
- **Success signal (to measure manually during pilot):**
  - `% of pilot freshers who find Student Desk without being prompted`
  - `>= 4/5 usefulness rating in post-pilot survey`
  - `Checklist usage (local toggle) during first week`
- **Kill / pivot trigger:** If fewer than 20% of freshers find it useful compared to pinned WhatsApp messages, simplify it into a compact links section inside `CampusGuideView`.

---

## 3. Experiment Card B — **Transport & Mobility Layer** (CONCEPT ONLY — NOT BUILT)

- **Hypothesis:** Commuting and off-campus students struggle with knowing reliable pickup points, realistic walking times between Obuasi neighborhoods and campus gate, and typical taxi/trotro fare ranges.
- **Why NOT built yet:** We have **no verified field data** for Obuasi pickup landmarks, trotro routes, evening safety notes, or fares. Shipping guessed values would mislead students.
- **Minimum safe test before coding:**
  1. Conduct 1–2 afternoon field walks with 3–5 Obuasi students logging GPS pins of real pickup points (e.g., main gate, major junction stops) and verifying actual daytime/evening fares.
  2. Test a single static verified table or map layer inside `#explore` with explicit `"Last verified: YYYY-MM-DD"` dates.
- **Success signal:** At least 50% of interviewed off-campus students cite transport info as a top-3 repeat use case.
- **Kill / pivot trigger:** If students already memorize routes within week 2 and prefer Google Maps routing, keep only basic walking/driving routing and drop custom fare tracking.

---

## 4. What Remains Explicitly Deferred

- User accounts, login, roles, cross-device cloud sync (Firebase / Cloud SQL).
- Peer marketplace, tutoring listings, delivery, food ordering, and hostel booking/payments.
- Automated scraping of third-party WhatsApp groups or unauthorized private data.
