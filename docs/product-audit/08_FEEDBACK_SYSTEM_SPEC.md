# Feedback System Specification (Jotform)

**Audit date:** 2026-12-29  
**Embedded endpoint:** `https://form.jotform.com/263625032078051`  
**In-app route:** `#feedback` (and `#feedback?context=...`)  
**Page title:** `"Help us make the Student Map more useful"`

---

## 1. Architecture & Privacy Boundaries

- **Externally hosted iframe:** The app renders the live Jotform URL directly inside `src/components/FeedbackView.tsx`.
- **No invented prefill field IDs:** Because Jotform internal field unique names/IDs are not exposed in code, the app **does not** append guessed `?q1=...` query parameters. Instead, contextual triggers pass a plain human-readable `feedbackContext` string via `#feedback?context=...`, which renders in a copyable reference banner above the form (`Copy reference` button).
- **No fake local submission success:** Confirmation is shown **exclusively** by Jotform inside the iframe. The app does not store form text in IndexedDB/localStorage and never triggers `feedback_submitted` without an actual provider confirmation.
- **Low-bandwidth fallback:** Shows an explicit loading state (`Loading feedback form from Jotform...`) and a prominent `"Open form directly on Jotform"` external link above the embed.
- **Anonymous & optional email:** Discloses clearly that the form is hosted externally by Jotform (not an official KNUST system), no account is required, anonymous submissions are welcome, email is optional, and users should never enter student IDs, passwords, or private phone numbers.

## 2. Five Conditional Paths (Configured on Jotform)

1. `"Something isn't working"` — bug reports & mobile rendering issues
2. `'Information is incorrect or outdated'` — wrong coordinates, hostel info, broken links
3. `"I can't find something I need"` — missing campus buildings, hostels, or local services
4. `'I have an idea for a new feature'` — utility suggestions & priorities
5. `'Something else'` — general notes or partnership enquiries

## 3. Contextual In-App Entry Points

| Surface | Trigger | Context Passed (`feedbackContext`) |
| --- | --- | --- |
| **Home** (`HomeView.tsx`) | Student Desk & Feedback strip + Footer link | none / general |
| **Campus Explorer / Dossier** (`LocationDossier.tsx`) | Report action button | `Map location: <name> (<id>)` |
| **Hostel Finder** (`HostelFinderView.tsx`) | Report button on hostel profile | `Hostel listing: <name> (<id>)` |
| **Student Essentials** (`EssentialsView.tsx`) | `"Suggest missing place"` action | group/search reference |
| **Saved Places** (`SavedView.tsx`) | Footer report link | none / general |
| **Student Desk** (`StudentDeskView.tsx`) | Bottom report broken link action | `Student Desk: official links or resources` |

## 4. Triage Workflow & Review Cadence

Every submission enters manual triage before any published listing changes:

**Status pipeline:**  
`Received` → `Under review` → (`Planned` → `In progress` → `Shipped`) OR (`Declined` | `Duplicate`)

- **Review cadence (recommended for pilot):** Twice weekly during orientation / 4-week pilot (e.g., Tuesday & Friday), weekly thereafter.
- **Data change rule:** Outdated hostel/location reports **never** auto-overwrite records. Maintainer verifies against official source (KOSASS / campus walk / hostel contact) and applies edits via `#manage` Data Studio, updating `lastVerifiedAt` and exporting a fresh JSON backup.
