# User Research & 4-Week Pilot Plan

**Audit date:** 2026-12-29  
**Research status:** **PLAN ONLY — ZERO student interviews, surveys, usability tests, or pilot metrics have been collected yet.**

---

## 1. Phase 1 — Semi-Structured Interviews (Target: 15–20 Students)

**Sample mix:**
- 6–8 **Freshers** (newly admitted, first 30 days on campus)
- 5–6 **Continuing students** (living off-campus in private hostels)
- 3–4 **Commuting students** (living outside immediate hostel clusters)
- 1–2 **Student reps / hall/course leaders** (who answer fresher questions on WhatsApp)

**Core Interview Script (20–25 min):**
1. Walk me through the last time you had to find a building, hostel, or local service in Obuasi. What tool did you open first?
2. What confused or frustrated you most during your first 2 weeks at KNUST Obuasi?
3. How did you choose and verify your current hostel? Did you check KOSASS? Did you pay into a bank account or MoMo?
4. When you need printing, a pharmacy, food, or an ATM between lectures, how do you decide where to go?
5. How do you currently handle transport between town/hostel and campus (landmarks, fares, evening waits)?
6. If this app worked reliably after week 1, what single feature would make you open it **once a week**?
7. What makes you **distrust** an unofficial student map or hostel app?

---

## 2. Phase 2 — Broad Pulse Survey (Target: 50–100 Responses)

**Distribution:** Course WhatsApp groups + fresher orientation channels (voluntary, anonymous, no student IDs).

**Recommended Questions (under 3 minutes):**
1. Year/status: Fresher / Level 200 / Level 300 / Level 400 / Prospective / Staff
2. Living situation: Private hostel near campus / Further in Obuasi / Home/family / Still searching
3. Top 3 daily problems at KNUST Obuasi (rank): Finding lecture venues, Comparing legitimate hostels, Transport pickup/fares, Finding essentials (food/print/pharmacy/ATM), Finding official KNUST portals/contacts, Campus announcements/guide
4. Current go-to tool for campus navigation: Google Maps / Asking friends / WhatsApp groups / Other
5. Biggest concern with private hostels: Fraud/fake listings, Unknown real price, Unverified water/electricity/Wi-Fi, Distance to campus, Contacting caretakers
6. Likelihood to use a free verified **Student Desk** (official portal links + safety rules) (1–5)
7. Likelihood to share a direct hostel or building link on WhatsApp (1–5)

---

## 3. Phase 3 — Moderated Usability Testing (Target: 5–8 Students on Their Own Phones)

**Device rule:** Test on real Android/iOS phones over standard local mobile data (not fast desktop Wi-Fi).

| Task # | Scenario | Success Criterion | Observe |
| --- | --- | --- | --- |
| T1 | Find a campus lecture building or library and get walking directions. | Completes without hint in < 60 s | Confused by Directory vs Tools? |
| T2 | Open Hostel Finder, compare 2 hostels, and find where official KOSASS verification lives. | Locates Compare + KOSASS banner | Notices DoSA bank-account warning? |
| T3 | Share a direct link to a specific hostel or campus building via WhatsApp / Copy Link. | Copies/opens valid `#hostels?hostel=` or `#explore?location=` link | Does recipient land on the exact item after refresh? |
| T4 | Find the nearest pharmacy or printing shop in Student Essentials. | Filters/searches and opens result on map | Understands `"unverified OSM"` label? |
| T5 | Open Student Desk and find the official UITS / Student Portal link. | Navigates from Home to `#desk` and identifies official link | Easy to find without a top-nav link? |
| T6 | Report an outdated detail using Feedback & Ideas. | Reaches `#feedback`, copies reference, sees Jotform | Slow iframe? Uses external fallback link? |
| T7 | Save a place and verify it stays in Saved Places after browser refresh. | Finds item under `#saved` | Understands local-only storage? |

---

## 4. Phase 4 — 4-Week Utility Pilot (Target: 30–50 Students)

- **Recruit:** Mix of freshers and continuing students willing to receive 1 short WhatsApp check-in per week.
- **No analytics vendor required yet:** Use the manual pilot measurement sheet below alongside Jotform submissions and optional privacy-safe event export once a provider is selected.

### Manual Pilot Measurement Sheet (Template — Unpopulated)

| Metric | Week 1 | Week 2 | Week 3 | Week 4 | Target Gate | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Active pilot participants | — | — | — | — | >= 30 | Check-in poll |
| % returning in Week 2+ | — | — | — | — | >= 40% | Self-report / analytics |
| Most-used view (Home / Explore / Hostels / Essentials / Desk / Saved) | — | — | — | — | Qualitative | Check-in poll |
| Valid Jotform reports received | — | — | — | — | >= 10 | Jotform inbox |
| Broken links / wrong data fixed within 72 h | — | — | — | — | >= 80% | Triage log |
| Would recommend to a fresher (1–5) | — | — | — | — | >= 4.0 avg | Exit survey |
| Top requested next feature (accounts / transport / field hostels) | — | — | — | — | Consensus | Exit survey |

## 5. Gate Decision Rules After Week 4

- **Build Cloud Sync / Accounts** ONLY if >= 40% return in Week 2+ AND students explicitly ask to sync Saved Places across devices.
- **Build Transport Layer** ONLY if >= 50% of commuting/off-campus students rank pickup points/fares in their top 3 needs AND field data is collected.
- **Expand Hostel Verification** first if Hostel Finder dominates repeat usage and accuracy gaps are the top complaint.
