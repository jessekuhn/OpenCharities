# Aid distribution: data model and payout adapter

Group 5, track 2. Working document for the team and for `HANDOVER.md`. Money is held in integer cents everywhere in code; screens show EUR.

## Entities

| Entity | Fields | Where it lives today | Later |
| --- | --- | --- | --- |
| Ngo | id, name, country, kybStatus | fixtures or sandbox API (`features/ngo-directory`) | OC platform |
| KybDecision | ngoId, decision (approved / rejected), reviewerName, decidedAt | not built yet | Firestore emulator |
| Pot | ngoId, balanceCents | seeded, simulated entries (`features/payout-planner/pot-provider.ts`) | Firestore ledger: funding entries (test checkout) minus allocations |
| Recipient | id, region, cashOutChannel (name and phone exist in the data but are never shown) | fixtures or sandbox API | OC platform |
| PayoutRun (plan) | id, ngoId, createdAt, payouts, totals | built on request, not stored yet | Firestore emulator |
| Payout | reference, runId, ngoId (source pot), recipientId, cashOutChannel, amountCents, scheduledDate, deferredBy, state | inside a plan | Firestore emulator |
| Confirmation | payout reference, recipientId, status (received / not_received), confirmedAt | not built yet | Firestore emulator, mirrored to `POST /v1/payout-batches/{id}/confirmations` |
| PayoutBatch (history) | id, ngoId, plannedDate, numPayouts, totalEur, cashOutChannel, status | fixtures or sandbox API | reconciliation view |

## Payout states

```
planned ──send──▶ sent ──▶ delivered ──recipient──▶ confirmed
   │               │
   └──cancel──▶ cancelled   └──▶ failed ──redirect──▶ planned (new payout)
```

- `planned`: in a plan, scheduled for a date, nothing instructed yet.
- `sent`: the adapter accepted the instruction.
- `delivered`: the channel reports the money available to the recipient (simulated).
- `confirmed`: the recipient confirmed receipt (end of the happy path, T2-M3).
- `failed`: the adapter or channel reported a failure; reconciliation shows it as a break.
- `cancelled`: removed from a plan before sending.

The allowed transitions are coded in `features/payout-adapter/states.ts`.

## Planning rules (published on the preconditions sheet)

Defined in `features/payout-planner/rules.ts`:

- Time zone: Africa/Windhoek (recipients are in Namibia).
- Daily cap: EUR 200.00 per NGO per day across all channels.
- Cut-off: 15:00 local time; a run planned after the cut-off starts the next working day.
- No payouts on Saturdays or Sundays.

Every payout that does not go out today names the first rule that moved it: `cut_off`, `weekend` or `cap`.

These values are placeholders until the NGO interviews give realistic ones.

## Payout adapter

The planner never talks to a payment rail directly. It hands each payout to a `PayoutAdapter` (`features/payout-adapter`), which answers `sent` or `failed`. Today the only implementation is a simulation. A testnet or a real provider (for example Coala Pay or a mobile money API) would be another implementation of the same interface, with no change to the planner.

## Storage and login

- `features/payout-runs/store.ts` defines `RunStore` (pots as a ledger of funding and allocation entries, runs, payouts, KYB decisions). The only implementation today is in-memory (`memory-store.ts`): data survives browser restarts and is gone when the server stops. A Firestore-emulator store is the next implementation once Java 21 is available.
- `features/access` checks the demo test accounts and signs a session cookie (`SESSION_SECRET`). `IdentityProvider` is the seam for the Firebase Auth emulator or OpenCharities' own login.
- Every server action checks the session itself. The payout record page is public on purpose (viewing proof needs no login).

## Reporting

- Reconciliation (`features/reconciliation`): every fixture batch and every run as one line, the pot's side next to the payout side. Fixture batches carry one status, so the payout side is read from it (completed = landed in full, failed = nothing landed, reconciling = unconfirmed). Breaks are listed first.
- Closing report (`features/closing-report`): left, every fee line named with its value, landed, in integer cents so the lines sum exactly. Fees come from `PUBLISHED_FEES` (simulated assumptions until the route cost research sets them).
- NGO onboarding (`features/ngo-onboarding`): a reviewer approves with a name; the decision and timestamp are stored and unlock the NGO's pot.

## Frame

`features/cockpit` wraps every tool screen in a cockpit frame modelled on the OpenCharities demo cockpits (sidebar, test-mode pill, signed-in user). The starter's landing, examples and sign-in page keep the template frame (`app/[locale]/(site)`).

- Route costs (`features/route-costs`): Objective 3. Bank (SWIFT), remittance operator, mobile money and the stablecoin route, each modelled as a fixed fee plus a share of the amount, compared at €50, €500 and €5,000 (plus any size the user adds). It names the cheapest route per size and the amount where the stablecoin route stops or starts being cheaper than each other route. Every assumption is editable on screen; the stablecoin route reuses the closing report's fees from `lib/fees`. The defaults are illustrative until the research team replaces them with sourced figures.

## Not built yet

Firestore-emulator store (needs Java 21).
