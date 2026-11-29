# HANDOVER: Group 5, aid distribution

Living document, updated with every user story. A payout planning and tracking module on top of the OpenCharities starter. Test mode and simulated funds only.

## Feature folders

| Folder | What it does | Story |
| --- | --- | --- |
| `features/cockpit` | Module frame (sidebar, top bar) modelled on the OpenCharities demo cockpits; navigation as data in `nav.ts`; overview screen. | skeleton |

Shared plumbing: `lib/store` is the storage seam. `DocumentStore` is the interface; the only implementation today is `createJsonFileStore` (one JSON file per document in `.data/`). Features define their own repository interface on top of it, so a Firestore or OpenCharities store replaces one file.

Routes: module screens live in `app/[locale]/(cockpit)`, the starter's landing page and examples in `app/[locale]/(site)`. URLs of the starter are unchanged.

## Environment variables

- `OC_DATA_DIR` (new, optional): folder of the local JSON store, default `.data`.

## Sandbox API endpoints relied on

None yet.

## Known gaps

- Storage is local JSON files: fine for one dev server, not for a hosted multi-instance deployment.
- UI copy (EN and NL) is a first pass for the team to review.
