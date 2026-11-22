# HANDOVER: Group 5, aid distribution

A payout cockpit around the OpenCharities rail: one funded NGO pot becomes a planned payout run, every payout is traced to a confirmed receipt, and finance staff get reconciliation, closing reports and a route cost comparison. Test mode and simulated funds only.

Details: `docs/aid-distribution-model.md` (data model, states, rules) and `docs/preconditions.md` (test accounts, published rules, demo click-paths per acceptance criterion).

## Feature folders

| Folder | What it does |
| --- | --- |
| `features/payout-planner` | Pure planning: validation, grouping by cash-out channel, daily cap / cut-off / weekend scheduling with named deferrals. Recipient provider (fixture + API). |
| `features/payout-adapter` | `PayoutAdapter` seam between planner and rail, a simulated adapter, and the payout state machine. |
| `features/payout-runs` | `RunStore` (in-memory today), run creation with pot allocation, execution, recipient confirmation, KYB decisions; planner, run, payout record and "My payouts" screens. |
| `features/access` | Demo test accounts, signed session cookie, roles (planner, reviewer, recipient), login wall. `IdentityProvider` seam. |
| `features/payment-settings` | Payment configuration surface that refuses live keys and live mode (T2-M1). |
| `features/ngo-onboarding` | KYB onboarding with a named approval (T2-S2c/d). |
| `features/reconciliation` | Payment side vs payout side for fixture batches and runs; breaks first (T2-S1a). Payout batch provider (fixture + API). |
| `features/closing-report` | Left, every fee line, landed; sums exactly in cents (T2-S1b). |
| `features/route-costs` | Objective 3: four routes compared at €50 / €500 / €5,000, crossing points, editable assumptions. |
| `features/cockpit` | Cockpit frame (sidebar, top bar) modelled on the OpenCharities demo cockpits, and the dashboard. |
| `features/notifications` | Notification bell: polls `/api/notifications` every 10 s, unread count, alerts on new events (toast in view, desktop notification when the tab is hidden and allowed). Events are written by the run service. |

Shared: `lib/fees` (stablecoin fee schedule used by closing report and route costs), `lib/flash` (one toast carried across a server action's redirect), `components/forms/SubmitButton` (brand loading state, blocks double submits), `components/feedback/Toaster`.

Validation: single payouts above €1,000 are refused, runs above €1,000 need an explicit confirmation (`features/payout-planner/rules.ts`); the planner checks fields while typing and the server checks everything again.

Routes: tool screens live in `app/[locale]/(cockpit)`, the starter's landing, examples and sign-in in `app/[locale]/(site)`. URLs are unchanged by the groups.

## Environment variables

- `SESSION_SECRET` (new, optional): signs session cookies. Without it a random secret is made per server start, which signs everyone out on restart.
- Existing: `OC_DATA_SOURCE` (`fixture` default, or `api`), `OC_GROUP_KEY` for API mode.

## Sandbox API endpoints relied on

- `GET /v1/ngos`, `GET /v1/recipients`, `GET /v1/payout-batches` (read, in API mode).

Wished for: stateful payout batches and confirmations (today the API stores nothing, so runs, payouts, confirmations, pot entries and KYB decisions live in our own store), and a fee/rate quote endpoint for the stablecoin route.

## Known gaps

- Persistence is in server memory (`features/payout-runs/memory-store.ts`); a Firestore-emulator `RunStore` is the next step (needs Java 21 for the emulators). Data is lost when the server stops.
- Login uses demo accounts, not the Firebase Auth emulator.
- Fee schedule and route cost defaults are illustrative assumptions until the research team sets sourced values.
- Fixture batches carry one status, so their payout side in reconciliation is derived from it.
- UI copy is a first pass for the team to review (EN and NL).
