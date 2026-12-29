# Feedback & Ideas — Product Specification

## Purpose

Give students a low-friction way to report a broken experience, correct local information, request missing information or explain a problem they wish the product solved. This is a product learning channel, not a generic contact form.

## UX principles

- Start with one plain-language question: **"What would you like to tell us?"**
- Offer five clear paths: something is not working; information is incorrect/outdated; cannot find something; idea for a new feature; something else.
- Reveal only relevant follow-up questions.
- Keep contact email optional; anonymous submission is allowed.
- Never ask for student ID, phone number or precise location.
- Contextual entry points should attach a page/listing identifier when available, not a precise user location.
- Explain that submissions are reviewed and not every suggestion can be implemented.
- Show a success state only after durable storage confirms receipt.

## Branch-specific question flows

### Something is not working
Ask which area (Home, Campus map, Hostels, Places & services, Campus guide, Saved places, Other), what the user tried to do, what happened instead, and optional screenshot.

### Information is incorrect or outdated
Ask which place/listing/page, what appears wrong, and the corrected information if known. Treat as an unverified report until reviewed.

### Cannot find something
Ask what place, service, information or task the student was looking for, plus optional expected location/category.

### Feature idea
Ask what the student wishes the app helped them do, what problem that solves, and frequency (rarely, sometimes, every week, almost every day). Avoid asking abstract "desired outcome" questions.

### Something else
One short free-text description.

All paths end with optional email for follow-up and a privacy note.

## Workflow and data model

Suggested record fields:
- id (opaque generated reference)
- category
- title/summary
- description
- affected_route
- affected_record_id (optional)
- attempted_task (optional)
- frequency (optional)
- attachment_reference (optional)
- contact_email (optional)
- status: received / under_review / planned / in_progress / shipped / declined / duplicate
- priority (maintainer-only)
- internal_notes (maintainer-only)
- created_at / updated_at
- resolution_note (maintainer-only)

Do not store submissions in public repository files, client-side localStorage as the only durable store, or public analytics events. Restrict maintainer access and define retention.

## Intake implementation decision

A hosted form can be used as an interim intake if:
- it is embedded or linked clearly in the application;
- the form uses the conditional flows above;
- a notification reaches the maintainers;
- submissions are retrievable/exportable by authorised maintainers;
- privacy and retention settings are checked;
- success is confirmed by the provider.

A hosted form is not equivalent to an in-app feedback inbox. The long-term adapter should allow migration to an authenticated server endpoint and database without changing the UX.

## Moderation and correction safeguards

Student submissions must never directly edit canonical records. Data corrections enter review, are checked against field evidence or authoritative sources, then published by a maintainer.

## Acceptance criteria

1. Each feedback category shows only relevant questions.
2. Email is optional and no account is required.
3. A successful submission produces a clear confirmation/reference.
4. Failed submission produces an honest retry/error state.
5. Maintainers can retrieve, classify and close submissions.
6. Private contact details are not exposed publicly.
7. Contextual report links prefill only relevant page/record context.
8. Keyboard and mobile use are supported.
