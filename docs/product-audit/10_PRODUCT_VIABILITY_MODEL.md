# Product Viability Model

**Audit date:** 2026-12-29  
**Classification:** Explicit operating assumptions & sustainability options (zero invented revenue forecasts)

## 1. Current Cost Drivers (Before Scaling)

| Cost Item | Current Mode | Risk Trigger | Mitigation |
| --- | --- | --- | --- |
| **Google Maps Platform** (Maps JS, Places, Routes) | API key with quota banner handling | Traffic spike during fresher admissions/orientation | Rely on cached/local records + OSM layers for directory browsing; trigger Google Places/Routes only on explicit user action. |
| **OpenStreetMap Overpass API** | Server-side cached proxy (`/api/osm/campus`) | Upstream rate limits / 429s | Server caching + stale-cache fallback (`staleFallback`). |
| **Gemini API** (`/api/gemini/profile`) | On-demand per location dossier | High repeat profile requests | Client caches generated profiles per location ID during session. |
| **Jotform** | External hosted feedback form | Free-tier submission/view cap | Monitor monthly submission cap externally; export submissions as CSV backup regularly. |
| **Hosting** | Single Node/Express container | Sustained concurrent load | Static assets built via Vite; lightweight Express API proxies. |

## 2. Potential Future Sustainability Paths (Hypotheses Only — Unvalidated)

*Do **not** project GHS revenue numbers until willingness-to-pay is tested.*

1. **Zero-cost community/institutional tool** (near-term reality): Operated leanly using free/low tiers while validating student utility and seeking potential university/alumni/SRC endorsement.
2. **Verified hostel partner listings** *(post-validation only)*: Optional verified annual profile fee for KOSASS-recognized hostel managers to keep photos, verified contacts, and room availability up to date — **must never compromise unbiased sorting or hide free basic listings.**
3. **Hyper-local service spotlights** *(post-validation only)*: Transparent, clearly labeled sponsorships from essential Obuasi businesses (printing shops, pharmacies, bookstores) — **strictly separated from organic map pins.**
4. **Keep core student access free:** Navigation, official Student Desk links, Saved Places, and safety warnings must remain permanently free.

## 3. Non-Viable / Deferred Revenue Models

- Hostel booking commissions or holding student deposit money (high fraud/regulatory/dispute liability).
- Selling student location histories or personal contact data (strictly prohibited by product privacy stance).
- Paywalling essential campus maps or fresher safety warnings.
