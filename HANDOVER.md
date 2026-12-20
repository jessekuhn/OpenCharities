# HANDOVER: Group 5, aid distribution

Living document, updated with every user story. A payout planning and tracking module on top of the OpenCharities starter. Test mode and simulated funds only.

## Feature folders

| Folder | What it does | Story |
| --- | --- | --- |
| `features/cockpit` | Module frame (sidebar, top bar) modeled on the OpenCharities demo cockpits; navigation as data in `nav.ts`; overview screen. | skeleton |
| `features/test-mode` | Test-mode bar on every screen (locale layout), plus the refusal alert when a live key sits in the environment. `fence.ts` holds structural rules that keep later features inside test mode (screens under `app/[locale]`, no document without the bar, one shared live-key/mainnet rule); `fence.test.ts` runs them over the repository. | US-18 |
| `features/payment-settings` | Payment configuration surface. `check.ts` refuses live keys, live mode and mainnets (pure, tested); `PaymentConfigRepository` stores only test mode and a masked key hint, one document per fundraiser. | US-18, US-01 |
| `features/pot` | The fundraiser's pot as a ledger (`ledger.ts`, pure): amounts in integer euro cents, balance = sum of movements (never stored), references `TOPUP-0001`, …; `PotRepository` keeps one document per fundraiser (`.data/pot-<fundraiser>.json`); `topUpAction` adds a simulated top-up after `requireStaff` and refuses while a live key is in the environment. | US-02 |
| `features/recipients` | Recipient list per fundraiser (`.data/recipients-<fundraiser>.json`). `recipient.ts` (pure): validation with plain-language problem codes (country by ISO code, IBAN with mod-97, test-network wallet address), masking. `csv.ts`: CSV import (header names columns, spreadsheet row numbers, quoted fields, BOM); valid rows saved, faulty rows reported. Rows that look like existing recipients (same name or same account) or repeat within the file (`duplicates.ts`) stop the import until the user confirms: only new rows, all rows, or cancel. Repository logs every change of bank or wallet details (masked, who, when); remove deletes, or archives when `PayoutHistory.hasPastPayouts` (filled by US-04: the recipient appears in a payout run). | US-03 |
| `features/payout-runs` | Payout runs per fundraiser (`.data/runs-<fundraiser>.json`). `run.ts` (pure): `planRun` turns chosen recipients and an amount each into payouts (`RUN-0001`, `PO-0001`, …, route from the payment method, state `planned`); it refuses an empty selection, a zero amount, or more than is available (balance minus `reservedCents` of planned payouts), with the numbers. The repository plans under the store lock, so two runs cannot reserve the same euros. `createRunAction` checks `requireStaff`, the live-key fence (US-18) and that every chosen recipient is active. `PotSummary` shows balance, reserved and available; the pot screen shows reserved and available too. `payOutRunAction` (US-13) pays out the planned payouts (simulated): state `paid_out`, a pot movement per payout (`PO-…`, negative), and per payout a confirmation link token (128 bits) and a 6-character code, registered in `confirmations.ts` (one index across fundraisers, codes unique). | US-04, US-13 |
| `features/confirm-receipt` | Recipient side, public on purpose (no account): `/[locale]/confirm/[token]` (one button) and `/[locale]/confirm` (enter the SMS code). `confirm.ts` finds the payout via the index and checks the secret against the payout; a second confirmation returns the first time. The only public server action, listed in `PUBLIC_ACTION_FILES` in `features/auth/guard.ts`. No rate limit on code guesses yet (prototype). | US-13 |
| `features/auth` | Sign-in for fundraiser staff. Test accounts in `accounts.ts` (two fundraisers); server-side sessions (`sessions.ts`, only a hash of the token is stored, 8 h) in an HttpOnly cookie `oc_session`; `requireStaff(locale, path)` guards every cockpit page and server action and sends to `/[locale]/sign-in?next=…`; `guard.test.ts` enforces that. Data is scoped by `staff.fundraiserId`. | US-01 |
| `features/auth` (US-33) | `roles.ts`: Administrator / Approver / Planner and their permissions (`plan`, `pay_out`, `manage_payment_settings`, `manage_team`). `team.ts`: account store (`.data/team.json`, all fundraisers): members with role and status, scrypt password hashes, invitation tokens as hashes (7 days), and the change log; seeds the two demo administrators on first use. `requireStaff(locale, path, permission)` sends a role without the permission to the overview with a plain explanation; the session reads the member on every request, so removal and role changes apply at the next click. The last active administrator cannot be removed or demoted. | US-33 |
| `features/team` | Team screen for administrators (`/team`): members and roles, invite (simulated email with link), new link, withdraw, remove, change log. `/[locale]/invite/[token]` (public on purpose, listed in `PUBLIC_ACTION_FILES`): accept with a new password, signed in at once with the assigned role. | US-33 |
| `features/restrictions` (US-05) | `lists.ts`: fixed legal and OC policy lists (simulated example data), entry kinds country / region / name, `findBlocks` (unverified + every matching list, names and regions compared without case, accents or punctuation). Own list per fundraiser in `restrictions-<fundraiser>`, edited by administrators (`manage_restrictions`) on `/restrictions`. Recipients have `region` and `verifiedAt` (set by approvers and administrators via `verify_recipients`, cleared when bank or wallet details change). Runs: blocked payouts get state `blocked` with the reasons and hold no money; the lists are checked again at pay-out. | US-05 |
| `features/proof` (US-14) | Public, read-only proof page per run (`/[locale]/proof/[token]`, no sign-in, no actions; token index in `.data/proof-links.json`). `toProofPayout` builds the donor view field by field: recipients flagged `sensitive` show only recipient ID and country; blocked payouts are left out; an unknown recipient counts as sensitive. Staff create the link on the run (`plan`). US-16 (donor view) should reuse `toProofPayout`. | US-14 |
| `features/review` (US-19) | OC review queue (`/review`, OC admins only via `requireOcAdmin`; OC admins are members of the organization `opencharities`, and `requireStaff` sends them to the queue). Simulated provider results per fundraiser in `.data/account-reviews.json` (seeded: A, B approved; C rejected; D held). Decisions: contact, ask to resubmit, activate (held cases only, never provider-rejected), close; each stored with name and time. `isAccountActive` refuses pot top-ups, new runs and pay-outs for inactive or closed accounts; the cockpit shows why. Replace the seeds with the provider's webhook results in production. | US-19 |
| `features/restrictions` exceptions (US-30) | OC admins open one OC policy entry for one named fundraiser with a reason and an end date (`/policy`, `.data/policy-exceptions.json`, IDs EXC-0001…). `checkRecipient` skips a matching OC policy entry when an active exception exists and returns its ID, which is stored on the payout (`exceptionIds`); legal entries are never skipped. Exceptions end at 00:00 UTC on their end date or when ended early; pay-out re-checks, so an ended exception blocks planned payouts. | US-30 |
| `features/donations` | Public donate page `/donate/<fundraiserId>` books a simulated donation (`DON-0001`, pot movement kind `donation`) and issues a private donor link `/donation/<token>` (`.data/donation-links.json`). `traceDonation` matches the donation to payouts first in, first out over all pot inflows, skipping blocked payouts; donors see recipient IDs only, and only recipient-confirmed parts count as proven. Direct use (US-27) is not shown yet. | US-15 |
| `features/oversight` | OC admin view `/oversight`: per fundraiser runs, payouts, failed, blocked and paid amount; every failed or blocked payout and every run links to a read-only record `/oversight/<fundraiserId>/<runId>` (recipient IDs only). Failed payouts come from the simulated provider (`simulatedProviderFailure`: test IBAN or wallet ending in 0000); they get no confirmation link and no pot movement. | US-20 |
| `features/payout-runs` report (US-10) | Simulated fees and rates per route (`settlement.ts`): SEPA €0.35; outside SEPA a new route `swift-simulated` with €4.50 plus 1.5% conversion into the local currency (`LOCAL_CURRENCY`, fixed `SIMULATED_RATES`, US-07); wallets 1% (min €0.10) into USDC. Deducted from the payout and stored on it at pay-out (`settlement`); integer cents, rate × 10,000, half-up rounding per line. `/runs/<id>/report` shows sent, fee, rate, landed, route and proof per payout; totals are sums of the lines; CSV is built on the server and downloaded in the browser. Payouts paid before US-10 are settled with the same terms on the fly. US-07: the run page quotes every planned payout (each fee, rate, "simulated rate, date", amount in local currency) before pay-out; pay-out stores that quote. | US-10, US-07 |
| `features/payout-runs` proofs (US-27) | `proofKinds` per payout: transfer report (sending), recipient-confirmed, document, phone sample (arrival). `needsFollowUp`: paid 14+ days ago without arrival proof. Documents are stored as files in `<data dir>/documents/<fundraiser>/<id>` (PDF/JPG/PNG by magic bytes, max 5 MB, SHA-256 kept; server-action body limit 6 MB in `next.config.ts`) and served only to the fundraiser's staff by `runs/[id]/documents/[docId]/route.ts` (the guard test now covers cockpit route handlers). Test mode: "Simulate 15 days passing" moves a run's pay-out dates back. | US-27 |
| `features/confirm-receipt` uploads (US-29) | The recipient's payment link (`/confirm/<token>`) also takes proof files (public action, listed in `PUBLIC_ACTION_FILES`; same content/size checks as staff uploads; max 10 per payout). `PayoutDocument.uploadedBy` and `shareable`; staff toggle sharing (`setShareableAction`), never for sensitive or unknown recipients. The donor proof page lists shareable files and serves them through `proof/[token]/documents/[docId]/route.ts`, which only serves what the page lists. | US-29 |

### Deliberate change to the starter (US-18)

`instrumentation.ts` no longer stops the server when a live Stripe key is in the environment. The starter's hard stop left a browser with only a connection error, while US-18 asks for an on-screen refusal while the app stays in test mode. Now `lib/config/live-keys.ts` names the variables holding a live key (using the starter's own `stripe-guard`), every screen shows the refusal, and the config getters still throw for those keys, so a refused key is never used (tested in `lib/config/live-keys.test.ts`). To restore the hard stop, call `assertSafeEnvironment()` in `register()` again.

### 404 pages (fix to a starter gap)

The starter's root `app/layout.tsx` has no `<html>`/`<body>` (the locale layout owns the document), and there was no not-found page, so every 404, including the browser's automatic `/favicon.ico` request, raised "Missing <html> and <body> tags in the root layout" in dev. Fixed with the pattern next-intl documents: `app/not-found.tsx` (own `<html>`, for URLs outside a locale), `app/[locale]/not-found.tsx` (localized) and `app/[locale]/[...rest]/page.tsx` (sends unknown localized paths there). Brand font URL moved to `lib/fonts` so both documents share it.

`i18n/request.ts` now sets the time zone `Europe/Vienna` so server and browser format dates the same way.

Shared plumbing: `lib/store` is the storage seam. `DocumentStore` is the interface; the only implementation today is `createJsonFileStore` (one JSON file per document in `.data/`). Features define their own repository interface on top of it, so a Firestore or OpenCharities store replaces one file.

Routes: module screens live in `app/[locale]/(cockpit)`, sign-in in `app/[locale]/sign-in`; `/en` redirects to the overview.

### English only (American English)

The team decided to ship English only: `nl` was removed from `i18n/routing.ts`, together with `messages/nl.json` and the language switcher. The starter rules (INTEGRATION.md, CLAUDE.md) still mention `nl.json`; to bring Dutch back, add `"nl"` to the locales and a `messages/nl.json` with the same keys. `app/messages-american.test.ts` keeps the copy in American English. URLs keep the `/en` prefix, so adding a language later changes no links.

### Removed from the starter

The demo pages and their code (Stripe checkout, Privy wallet, Firebase emulator, API playground, landing page) and the packages `stripe`, `@privy-io/react-auth`, `viem`, `firebase`, `firebase-tools`. Restore any of them from the starter commit `6f95319` when a story needs it. Kept: `lib/oc-api`, `app/api/sandbox`, `features/ngo-directory`, and the Stripe guard (US-18).

### Version in the test-mode bar

`next.config.ts` reads git when the server starts (latest tag or `dev`, story from the branch name or the latest `US-xx:` commit, short commit, commit time) and `TestModeBanner` shows it on every screen. Restart `npm run dev` after `git pull` to see the new version.

## Secrets

No real key is in the repository or its history (checked 2026-12-08). Real keys go only into `.env.local`, which `.gitignore` excludes (`.env`, `.env.*`; only `.env.example` with names and harmless defaults is committed). The CI secret scan (gitleaks) reads the whole history; `.gitleaks.toml` allows only the ten invented example keys that test commits contain (listed there). Keep new example keys under 10 characters after `sk_test_` / `sk_live_` so the scan never needs another exception.

## Environment variables

- `OC_DATA_DIR` (new, optional): folder of the local JSON store, default `.data`.

## Sandbox API endpoints relied on

None yet.

## Known gaps

- Storage is local JSON files: fine for one dev server, not for a hosted multi-instance deployment.
- Sign-in uses fixed test accounts, not a real identity provider; replace `features/auth/accounts.ts` (same functions) to plug one in. No roles until US-33, no rate limit on sign-in attempts.
- Payment settings saved before US-01 (`.data/payment-config.json`) are no longer read; settings now live in `.data/payment-config-<fundraiser>.json`.
- UI copy (American English) is a first pass for the team to review.
