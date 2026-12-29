# Cloud Readiness Assessment

**Decision: defer full account and cloud migration.** This is not a rejection of cloud infrastructure; it is a sequencing decision.

## Separate requirements

| Requirement | Possible need | Must it wait for accounts? |
|---|---|---|
| Shared public directory | Central publishing, versioned records, moderation | No |
| Feedback submissions | Durable private intake and maintainer retrieval | No; use a small secure service/provider |
| Student bookmarks | Cross-device personal sync | Yes, only if research shows demand |
| Personal timetable/reminders | Private user data and sync | Yes, if selected as a core utility |
| Contributions | Identity, abuse controls and moderation | Not necessarily; start with anonymous reviewed reports |
| GIS datasets | Larger shared storage and controlled updates | Depends on dataset size and maintenance workflow |

## Readiness gates

Before choosing Firebase, Supabase, Cloud SQL/PostGIS or another stack, document:
1. validated user jobs requiring central state;
2. data entities and ownership;
3. public/private data boundaries;
4. authentication and authorisation requirements;
5. synchronisation conflict behaviour;
6. privacy, retention and deletion requirements;
7. expected active users and traffic;
8. API and storage costs;
9. backup, restore and operational ownership;
10. migration and rollback plan.

## Recommended incremental approach

- Keep the existing client and GIS functionality stable.
- Centralise only the public records that need controlled shared publishing.
- Use a secure, minimal durable feedback intake.
- Add accounts only for features whose value depends on personal cross-device state or verified identity.
- Introduce a database when the data model, concurrency and operational workload justify it.
- Avoid placing secrets in client code or collecting location history by default.

## Current blockers

Student demand for synchronised personal data is unknown. No verified pilot retention, traffic forecast or cost baseline exists. No final data governance owner has been assigned. Therefore a full production architecture cannot yet be justified by evidence.
