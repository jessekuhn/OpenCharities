# HANDOVER: Group 5, aid distribution

Living document, updated with every user story. A payout planning and tracking module on top of the OpenCharities starter. Test mode and simulated funds only.

## Feature folders

| Folder | What it does | Story |
| --- | --- | --- |
| `features/cockpit` | Module frame (sidebar, top bar) modelled on the OpenCharities demo cockpits; navigation as data in `nav.ts`; overview screen. | skeleton |
| `features/test-mode` | Test-mode bar on every screen (locale layout), plus the refusal alert when a live key sits in the environment. `fence.ts` holds structural rules that keep later features inside test mode (screens under `app/[locale]`, no document without the bar, one shared live-key/mainnet rule); `fence.test.ts` runs them over the repository. | US-18 |
| `features/payment-settings` | Payment configuration surface. `check.ts` refuses live keys, live mode and mainnets (pure, tested); `PaymentConfigRepository` stores only test mode and a masked key hint. | US-18 |

### Deliberate change to the starter (US-18)

`instrumentation.ts` no longer stops the server when a live Stripe key is in the environment. The starter's hard stop left a browser with only a connection error, while US-18 asks for an on-screen refusal while the app stays in test mode. Now `lib/config/live-keys.ts` names the variables holding a live key (using the starter's own `stripe-guard`), every screen shows the refusal, and the config getters still throw for those keys, so a refused key is never used (tested in `lib/config/live-keys.test.ts`). To restore the hard stop, call `assertSafeEnvironment()` in `register()` again.

### 404 pages (fix to a starter gap)

The starter's root `app/layout.tsx` has no `<html>`/`<body>` (the locale layout owns the document), and there was no not-found page, so every 404, including the browser's automatic `/favicon.ico` request, raised "Missing <html> and <body> tags in the root layout" in dev. Fixed with the pattern next-intl documents: `app/not-found.tsx` (own `<html>`, for URLs outside a locale), `app/[locale]/not-found.tsx` (localized) and `app/[locale]/[...rest]/page.tsx` (sends unknown localized paths there). Brand font URL moved to `lib/fonts` so both documents share it.

`i18n/request.ts` now sets the time zone `Europe/Vienna` so server and browser format dates the same way.

Shared plumbing: `lib/store` is the storage seam. `DocumentStore` is the interface; the only implementation today is `createJsonFileStore` (one JSON file per document in `.data/`). Features define their own repository interface on top of it, so a Firestore or OpenCharities store replaces one file.

Routes: module screens live in `app/[locale]/(cockpit)`, the starter's landing page and examples in `app/[locale]/(site)`. URLs of the starter are unchanged.

## Environment variables

- `OC_DATA_DIR` (new, optional): folder of the local JSON store, default `.data`.

## Sandbox API endpoints relied on

None yet.

## Known gaps

- Storage is local JSON files: fine for one dev server, not for a hosted multi-instance deployment.
- Payment settings are open to anyone who can reach the app until sign-in (US-01) and roles (US-33) exist; only test mode can be saved either way.
- UI copy (EN and NL) is a first pass for the team to review.
