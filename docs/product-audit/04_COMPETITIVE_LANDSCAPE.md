# Competitive Landscape — Ghanaian Student Companion Apps

**Last checked:** `2026-12-29`  
**Classification:** Public web research (domains and stated public positioning only; internal metrics/revenue unknown)

## 1. Summary Matrix

| Platform | Public Domain | Primary Campus Focus | Stated Core Features | Monetization / Booking Flow (Public) | Relevance / Gap vs KNUST Obuasi Student Map |
| --- | --- | --- | --- | --- | --- |
| **HallUp** | `hallup.app` | KNUST (Kumasi primary) | Student super-app covering **Stays** (hostels), **Eats** (food), and **Market** | WhatsApp-based completion for stays/orders | Strong super-app positioning at KNUST main campus; less specialized around Obuasi-specific spatial mapping, GIS layers, and official Obuasi Campus utilities. |
| **Campus Plug** | `campuspluggh.com` *(note: prompt referenced `campusplug.app`; public search surfaced `campuspluggh.com` — verify whether both domains belong to the same team)* | University of Ghana (UG) | Peer marketplace for essentials, tutoring, repairs, and meals | WhatsApp vendor booking | Marketplace-first model requiring heavy vendor onboarding & moderation; not Obuasi-focused. |
| **Quickspace** | `quickspacegh.com` | Multi-campus (UG, KNUST, UHAS) | Housing + commission-free peer-to-peer digital shops, room agents, verified seller badges, engagement mini-games | Direct room agent / seller contact | Broad multi-campus footprint; strong social/commerce features. Obuasi campus satellite hyper-local precision remains our wedge. |
| **HostelHubb** | `hostelhubb.com` | Multi-campus Ghana | Hostel bookings plus add-ons (storage, transport) | Direct booking / service flows | Booking-heavy platform; carries operational/payment responsibility we deliberately defer. |
| **Kampus** | `mykampus.africa` | Multi-campus Ghana | Roommate matching, career opportunities, community | Community/account-based | Account-dependent social features; premature for us before validating core local utility. |
| **KOSASS (Official)** | `kosass.knust.edu.gh` | KNUST (incl. Obuasi zone) | Official list of recognized off-campus hostels, FAQs, Help Desk | Official bank-account payment policy | **Institutional baseline, not a competitor.** We must link to and reinforce KOSASS rather than compete with it. |

## 2. Strategic Positioning Takeaways

1. **Hyper-local Obuasi depth beats broad cloning:**  
   National student apps prioritize high-volume main campuses (KNUST Kumasi, UG Legon). Obuasi Campus is a smaller, geographically distinct satellite campus where students rely heavily on local orientation (campus layout, hostel distance to gate, printing/pharmacy/ATM access, official portal links).
2. **Avoid premature marketplace liability:**  
   HallUp, Campus Plug, and Quickspace already invest heavily in vendor onboarding, verification badges, and peer-commerce trust. Building an unmoderated marketplace before validating weekly active usage around map + hostels + official utilities would create spam, scam exposure, and support overhead.
3. **WhatsApp is the real distribution layer:**  
   Across Ghanaian student apps, WhatsApp dominates completion and peer sharing. Adding direct **WhatsApp share links** (`src/utils/share.ts`) for buildings and hostels matches existing student habits with zero backend cost.
4. **Honest unknowns:**  
   Actual active user counts, retention rates, Obuasi Campus penetration, and unit economics of HallUp, Campus Plug, Quickspace, HostelHubb, and Kampus are **not publicly verified**.
