# Story tracker: Group 5, aid distribution

Links each user story (`user_stories_v6`) to its branch, its code, its tests and a manual test you can click through. One row per story; a story is **done** when its acceptance criterion passes as automated tests and the manual test, and its pull request is merged.

Conventions

- One branch per story: `feature/US-xx-short-name`, merged into `main` through a reviewed pull request.
- Commit messages start with the story ID, for example `US-18: refuse live payment keys`.
- Each finished increment gets a tag: `v0.1` skeleton, `v0.2` happy path, `v0.3` safe access and checks, `v0.4` views, reporting and proof, `v0.5` extras, `v1.0` demo.
- Every pull request uses the checklist in `.github/pull_request_template.md` (definition of done).

US-18 is a standing rule, not a one-off story. Every later story is checked against it in two ways:

- **Automatically** (`features/test-mode/fence.test.ts`, runs in `npm test` and CI). It fails when a screen sits outside `app/[locale]/` (no test-mode bar), when a file renders its own `<html>` without `<TestModeBanner>`, or when code outside `features/payment-settings/check.ts` and the starter's `stripe-guard` writes its own live-key or mainnet rule.
- **By the reviewer** (pull request checklist): new key, provider, wallet or network inputs reuse the shared check; anything that moves simulated money confirms test mode first; the US-18 quick check is repeated.

## Increments (build plan)

| Increment | Dates | Stories | Tag |
| --- | --- | --- | --- |
| Skeleton | Nov 24–28 | US-18, US-01, US-02 | v0.1 |
| Happy path | Nov 29 – Dec 3 | US-03, US-04, US-13 | v0.2 |
| Safe access and checks | Dec 4–13 | US-33, US-05, US-14, US-19, US-23, US-30 | v0.3 |
| Views, reporting and proof | Dec 14–25 | US-15, US-20, US-10, US-07, US-27, US-29, US-06 | v0.4 |
| Extras | Dec 26 – Jan 6 | US-22, US-26, US-25, US-12, US-21, US-09, US-11, US-17 | v0.5 |
| Full demo | Jan 7–13 | fixes, demo on 14 January | v1.0 |

## Stories

| Story | Status | Branch | Code | Tests |
| --- | --- | --- | --- | --- |
| Skeleton (frame, store seam) | done | `feature/US-18-test-mode` | `features/cockpit`, `lib/store`, `app/[locale]/(cockpit)` | `lib/store/json-file-store.test.ts`, `features/cockpit/nav.test.ts` |
| US-18 Test mode, live keys refused (Must) | done | `feature/US-18-test-mode` | `features/test-mode`, `features/payment-settings`, `lib/config/live-keys.ts`, `instrumentation.ts` | `features/payment-settings/check.test.ts`, `features/payment-settings/repository.test.ts`, `lib/config/live-keys.test.ts`, `features/test-mode/fence.test.ts`, `app/messages-parity.test.ts` |
| US-01 Sign in to the fundraiser workspace (Must) | done (v0.1) | `feature/US-01-sign-in` | `features/auth`, `app/[locale]/sign-in`, per-fundraiser `features/payment-settings/repository.ts` | `features/auth/auth.test.ts`, `features/auth/guard.test.ts`, `features/payment-settings/repository.test.ts` |
| US-02 Funded pot and balance (Must) | done (v0.1) | `feature/US-02-funded-pot` | `features/pot`, `app/[locale]/(cockpit)/pot` | `features/pot/pot.test.ts` |
| US-03 Manage recipients, one by one or by CSV (Must) | done | `feature/US-03-recipients` | `features/recipients`, `app/[locale]/(cockpit)/recipients` | `features/recipients/recipients.test.ts` |
| US-04 Create a payout run (Must) | done | `feature/US-04-payout-runs` | `features/payout-runs`, `app/[locale]/(cockpit)/runs`, reserved/available on `features/pot/PotScreen.tsx` | `features/payout-runs/payout-runs.test.ts` |
| US-13 Recipient confirms receipt in one step (Must) | done | `feature/US-13-recipient-confirms` | `features/confirm-receipt`, `app/[locale]/confirm`, pay-out in `features/payout-runs` | `features/payout-runs/confirm.test.ts`, `features/auth/guard.test.ts` |
| US-33 Invite staff, assign roles, remove access (Must) | done | `feature/US-33-team-roles` | `features/auth/roles.ts`, `features/auth/team.ts`, `features/team`, `app/[locale]/(cockpit)/team`, `app/[locale]/invite` | `features/auth/team.test.ts`, `features/auth/auth.test.ts`, `features/auth/guard.test.ts` |
| US-05 Block unverified or restricted recipients, countries, regions (Must) | done | `feature/US-05-restrictions` | `features/restrictions`, `features/recipients` (verified, region), `features/payout-runs` (blocked state), `app/[locale]/(cockpit)/restrictions` | `features/restrictions/restrictions.test.ts`, `features/payout-runs/*.test.ts` |
| US-14 Hide sensitive recipients from donors and public proof (Must) | done | `feature/US-14-sensitive-recipients` | `features/proof`, `features/recipients` (sensitive flag), `app/[locale]/proof/[token]` | `features/proof/proof.test.ts` |
| US-19 OC review queue for provider-rejected or held accounts (Must) | done | `feature/US-19-review-queue` | `features/review`, `features/auth` (OC admin, demo fundraisers C and D), `app/[locale]/(cockpit)/review` | `features/review/review.test.ts`, `features/auth/guard.test.ts` |
| US-23 Our organization's own restriction list (Should) | done | `feature/US-23-own-restriction-list` | `features/restrictions` (categories, restrict from the recipient page), `features/recipients/RecipientEditScreen.tsx` | `features/restrictions/own-list.test.ts`, `features/restrictions/restrictions.test.ts` |
| US-30 Global legal list (no override) and OC policy exceptions (Must) | done | `feature/US-30-policy-exceptions` | `features/restrictions` (exceptions, PolicyScreen), `app/[locale]/(cockpit)/policy` | `features/restrictions/exceptions.test.ts` |
| US-15 Donor follows the gift to confirmed payouts (Must) | done | `feature/US-15-donor-view` | `features/donations` (trace, donate page, donor view), `app/[locale]/donate`, `app/[locale]/donation` | `features/donations/donations.test.ts` |
| US-20 OC admin overview of runs, failed and blocked payouts across fundraisers (Must) | done | `feature/US-20-reach-report` | `features/oversight`, `app/[locale]/(cockpit)/oversight`, simulated provider failure in `features/payout-runs/run.ts` | `features/oversight/oversight.test.ts` |
| US-10 Closing report per run with fees, rates, amounts landed and CSV (Should) | done | `feature/US-10` | `features/payout-runs` (settlement, report, RunReportScreen), `app/[locale]/(cockpit)/runs/[id]/report` | `features/payout-runs/report.test.ts` |
| US-07 Quote in local currency with rate and every fee before pay-out (Should) | done | `feature/US-07-fx-quote` | `features/payout-runs` (settlement, QuoteTable, money) | `features/payout-runs/report.test.ts` |
| US-27 Proof types per payout and 14-day follow-up flag (Should) | done | `feature/US-27-proof-types` | `features/payout-runs` (proofs, ProofsCard, proof-actions, documents), `runs/[id]/documents/[docId]/route.ts` | `features/payout-runs/proofs.test.ts` |
| US-29 Recipient organizations upload proof; shareable with donors unless sensitive (Should) | done | `feature/US-29-recipient-uploads` | `features/confirm-receipt` (upload-actions, ConfirmScreens), `features/payout-runs` (setShareable, ProofsCard), `features/proof`, `proof/[token]/documents/[docId]/route.ts` | `features/confirm-receipt/uploads.test.ts` |
| US-06 First payout run without training (Must) | done (v0.4) | `feature/US-06-first-run` | `features/first-run` (demo workspace E, checklist, reset), `features/cockpit/OverviewScreen.tsx`, `features/auth` (staff-e) | `features/first-run/first-run.test.ts` |
| US-22 Connect a payment account from OC's enabled providers (Should) | done | `feature/US-22-connect-provider` | `features/payment-settings` (providers, connect-actions, ProviderCard, ProviderOnboardingScreen), `settings/payments/connect/[provider]`, `features/payout-runs/actions.ts` | `features/payment-settings/providers.test.ts` |
| US-26 Route per payout: bank, mobile money or stablecoin (wallet or off-ramp) (Should) | done | `feature/US-26-route-per-payout` | `features/payout-runs` (route-plan.ts, RouteBuilder, RouteCell, settlement.ts, transfer-steps.ts, route-actions.ts, TransferStepsCard), `features/recipients` (mobileMoney) | `features/payout-runs/routes.test.ts` |
| US-25 Record direct use with receipts; donors see receipt on file or no evidence yet (Should) | done | `feature/US-25-direct-spending` | `features/pot` (ledger parseDirectUse, repository addDirectUse/attachReceipt, DirectUseCard, direct-use-actions), `features/donations/trace.ts`, `pot/receipts/[reference]/route.ts` | `features/pot/direct-use.test.ts` |
| US-12 Compare cost and speed of bank, MTO, mobile money and stablecoin per corridor (Should) | done | `feature/US-12-route-comparison` | `features/route-comparison` (compare.ts, ComparisonScreen), `app/[locale]/(cockpit)/compare` | `features/route-comparison/compare.test.ts` |
| US-21 Self-registration; active as soon as the provider approves; individuals' projects published by OC (Should) | done | `feature/US-21-self-registration` | `features/registration`, `features/auth/registered.ts`, `features/review/cases.ts` (pending, published), `app/[locale]/register` | `features/registration/registration.test.ts` |
| US-09 Failed or stuck payouts flagged with reason; retry or switch route, same reference (Should) | done | `feature/US-09-failed-payouts` | `features/payout-runs` (run.ts: stuck, retryPayout; retry-actions.ts; AttentionCard.tsx; RunsScreen flag) | `features/payout-runs/retry.test.ts` |
| US-11 Reconciliation: matched vs awaiting confirmation; random phone-check sample with recorded call results (Should) | done | `feature/US-11-reconciliation` | `features/payout-runs` (reconcile.ts, reconcile-actions.ts, ReconciliationScreen.tsx; proofs.ts call outcome), `app/[locale]/(cockpit)/runs/[id]/reconciliation` | `features/payout-runs/reconcile.test.ts` |
| US-17 Shareable proof link without login: references, amounts, states, proof types, no personal data, no actions (Could) | done | `feature/US-17-proof-link` | `features/proof` (proof.ts, ProofScreen.tsx), `app/[locale]/proof/[token]/page.tsx`, `features/donations` (load.ts, DonorScreens.tsx), `features/payout-runs/actions.ts` | `features/proof/proof.test.ts` |
| Not built (all Could): US-08, US-16, US-24 (partly covered by US-22), US-28, US-31, US-34 | not planned | – | see "Known gaps" in `HANDOVER.md` | – |

## Manual tests

### US-18: refuse live payment keys, show test mode on every screen

> Given a configuration with a key starting `sk_live_` (or any live-network setting), when the app starts or the key is saved, then it is refused with an on-screen message, and the app stays in test mode.

Also covers the examiner's check T2-M1.

A. Test-mode marker on every screen

1. Sign in, then open `/en/overview`, `/en/settings/payments` and the sign-in page `/en/sign-in` (in a private window).
2. Expected: the yellow "Test mode" bar sits at the top of every page and stays there when you scroll.
3. Open an address that does not exist, for example `/en/nothing-here` and `/favicon.ico`. Expected: a branded "Page not found" page with the test-mode bar, and no Next.js error overlay.

B. Refused when saved (Payment settings)

1. Open `/en/settings/payments`. "Current configuration" shows Test mode, Simulated rail, no key, never saved.
2. Type `sk_live_fake1` into "Stripe secret key" and click "Save configuration".
3. Expected: a red-bordered message "Live configuration refused" naming the live key, plus "Nothing was saved. The app stays in test mode." The current configuration is unchanged.
4. Choose "Live (real money)" and "Base mainnet (live)", then save. Expected: both reasons are listed, and nothing is saved.
5. Type `hello` as key and save. Expected: "Please check your input" (a typing mistake is not called live).
6. Choose "Base Sepolia (testnet)", type `sk_test_demo1234` and save. Expected: "Saved in test mode". The current configuration shows Base Sepolia, `sk_test_…1234` and the time. `.data/payment-config.json` holds only that masked hint, never the full key.

C. Refused when the app starts

1. Stop the dev server. Create `.env.local` with the single line `STRIPE_SECRET_KEY=sk_live_fake2`.
2. Run `npm run dev` and open any page.
3. Expected: the server keeps running; under the test-mode bar every page shows "Live payment key refused: STRIPE_SECRET_KEY holds a live payment key …". The terminal prints `[test mode] Refused live payment key(s) in STRIPE_SECRET_KEY`.
4. Delete `.env.local` (or replace the value with an `sk_test_` key) and restart. Expected: the red message is gone; the yellow bar stays.

### US-01: sign in to the fundraiser workspace

> Given an unauthenticated user, when they open any planning page or call a payout action, then access is refused and they are sent to sign-in. A user of fundraiser A cannot see or act on fundraiser B's pot.

The test accounts are listed on the sign-in screen: `staff-a@example.org` / `test-pass-a` (Fundraiser A) and `staff-b@example.org` / `test-pass-b` (Fundraiser B).

A. Refused and sent to sign-in

1. In a private browser window, open `/en/overview` and `/en/settings/payments`.
2. Expected: each one lands on "Sign in to your fundraiser workspace" with "Please sign in to open that page."
3. Enter `staff-a@example.org` with a wrong password. Expected: "Email or password is not correct."; the email stays filled in.
4. Enter `test-pass-a`. Expected: you land on the page you first asked for, and the top bar shows "Alex (staff, A) · Fundraiser A (demo)".

B. A cannot see or change B's data (the pot follows in US-02; the payment settings show it today)

1. As A, on Payment settings, choose "Base Sepolia (testnet)" and save.
2. Click "Sign out". Expected: back on sign-in; opening `/en/settings/payments` sends you to sign-in again.
3. Sign in as `staff-b@example.org` / `test-pass-b`. Expected: Payment settings shows "Simulated rail" and "never", not A's Base Sepolia.

C. Actions refuse without sign-in

Covered by the automated guard: `features/auth/guard.test.ts` fails if any cockpit page or server action skips `requireStaff`. Manual check: sign in, open Payment settings, sign out in a second tab, then click "Save configuration" in the first tab. Expected: you are sent to sign-in and nothing is saved.

Known gap until US-33: there are no roles yet; every signed-in staff member can change their own fundraiser's settings.

### US-02: funded pot and balance

> Given a pot funded by a simulated top-up of €10,000, when I open the pot, then I see the balance, every movement with its reference, and a "Test mode" marker.

1. Sign in as `staff-a@example.org` / `test-pass-a` and click **Pot** in the sidebar. Expected: balance €0.00 with a yellow "Test mode" badge; "No movements yet."
2. Type `10.123` and click "Add simulated top-up". Expected: "Please enter an amount like 10,000 or 2,500.50 …"; the balance stays €0.00.
3. Enter `10,000` (the prefilled `10000` works too) and click "Add simulated top-up". Expected: "Added €10,000.00 to the pot with reference TOPUP-0001."; the balance shows **€10,000.00**; the Movements table lists the date, `TOPUP-0001`, "Simulated top-up", "Alex (staff, A)" and €10,000.00.
4. Add `2,500.50`. Expected: balance €12,500.50, newest movement `TOPUP-0002` on top.
5. Sign out, sign in as `staff-b@example.org` / `test-pass-b`, open Pot. Expected: €0.00 and no movements (B never sees A's pot).
6. Optional US-18 check: with `STRIPE_SECRET_KEY=sk_live_fake2` in `.env.local` and a restart, a top-up is refused ("a live payment key is in the environment, so no money moves").

### US-03: manage recipients, one by one or from a CSV file

> Given a CSV with one row missing a country, when I upload it, then valid rows are imported and the faulty row is listed with a plain-language error ("Row 4: country is missing"); nothing is saved for that row. Removing a recipient with past payouts archives them: they leave planning but stay in reports. A change to bank or wallet details is logged with name and time.

Example file: `docs/recipients-example.csv` (four recipients, the third has no country; test IBANs and wallet are published examples, not real accounts).

1. Sign in as A and click **Recipients**. Expected: "No recipients yet."
2. Under "Import from a CSV file", choose `docs/recipients-example.csv` and click "Import CSV". Expected: "Imported 3 recipients." and "1 row was not imported: Row 4: country is missing". The list shows Amina Yusuf (Kenya, wallet), Hope Shelter (Germany) and Jonas Berger (Austria); Lena Vogel is not there. Accounts are shown shortened (`AT61 …3201`).
3. Add one by hand: name `Test Person`, country `xx`, IBAN `AT61 1904 3002 3457 3202`. Expected: two plain messages (unknown country, IBAN not valid); your input stays. Fix to `AT` and `AT61 1904 3002 3457 3201`. Expected: "Added Test Person."
4. Click **Edit** for Jonas Berger, change the IBAN to `DE89 3704 0044 0532 0130 00` and save. Expected: "Saved the changes …"; under "Changes to bank and wallet details" a row with the time, `AT61 …3201` → `DE89 …3000` and "Alex (staff, A)". Changing only the name logs nothing.
4b. Import `docs/recipients-example.csv` again. Expected: nothing is saved yet; a yellow box lists the rows that look like existing recipients (for example "Row 2: Jonas Berger (already in your list)") with three choices: "Import only the new recipients", "Import all rows anyway", "Cancel". Cancel leaves the list unchanged.
5. Click **Remove Jonas Berger**. Expected: back on the list with "Recipient removed."; two recipients left; the change log keeps the earlier entry.
6. Sign in as B: the list is empty (B never sees A's recipients).

Archiving: since US-04, a recipient who appears in any payout run is archived instead of deleted ("Recipient archived: they had past payouts …"); see step 6 of US-04.

### US-04: create a payout run

> Given a pot of €10,000 and three verified recipients, when I create a run of €500 each, then the run lists three payouts, each with a unique reference, recipient ID, amount, route and state "planned"; the pot shows €1,500 reserved. A run above the balance is refused with an explanation.

"Verified" here means an active recipient whose IBAN or wallet passed the US-03 checks; a separate verification step comes with later stories. Nothing is paid out in US-04: payouts stay "planned" until they are paid out (simulated) in US-13.

1. Sign in as B (`staff-b@example.org` / `test-pass-b`, a clean fundraiser). **Pot**: add a simulated top-up of `10,000`. **Recipients**: import `docs/recipients-example.csv` (3 recipients).
2. Click **Payout runs**. Expected: Pot card shows Balance €10,000.00, Reserved €0.00, Available €10,000.00; all three recipients are ticked; the amount is empty.
3. Enter `500` and click "Create payout run". Expected: page "Payout run RUN-0001" with three payouts `PO-0001` … `PO-0003`, each with recipient, recipient ID, €500.00, route (SEPA for bank, wallet testnet for Amina) and state "Planned". Pot card: Reserved €1,500.00, Available €8,500.00.
4. **Pot** screen: under the balance "Reserved for planned payouts: €1,500.00" and "Available for new runs: €8,500.00". The balance itself stays €10,000.00 (nothing paid out yet).
5. Back on **Payout runs**, enter `4,000` (3 × €4,000 = €12,000) and create. Expected: refused, "this run needs €12,000.00, but only €8,500.00 is available (balance €10,000.00 minus €1,500.00 already reserved …)". No run is added. Untick all recipients and create: "Choose at least one recipient."
6. **Recipients**: remove one of the three. Expected: "Recipient archived …" (they are in RUN-0001), not deleted; the run still shows their payout.
7. Sign in as A: B's run is not listed, and opening B's run address shows "Page not found".

### US-13: recipient confirms receipt in one step

> Given a payout marked "paid out (simulated)", when the recipient opens the confirmation link or enters the code from the simulated SMS, then the payout becomes "confirmed" with a timestamp; a second confirmation is rejected politely.

The "paid out (simulated)" step comes with this story (build plan, happy path: "payout run created and paid out, recipient accepts"). No real SMS is sent: the run page shows each message. The link page asks for one tap ("Yes, I received it") instead of confirming on opening, so a phone's link preview cannot confirm by itself.

1. As B, with a run from US-04 (RUN-0001, three planned payouts), open the run. Click "Pay out 3 payouts (simulated)". Expected: "Paid out (simulated) …"; every payout shows **Paid out (simulated)** with a time; Pot card: Reserved €0, balance €8,500 (the **Pot** screen lists `PO-0001` … `PO-0003` as "Payout (simulated)", −€500.00 each). A yellow card "Simulated SMS to recipients" shows one message per recipient with a code like `K7M-4Q2` and a link.
2. Open the first link in a private window (no sign-in). Expected: €500.00 from Fundraiser B (demo), ref. PO-0001, and one button "Yes, I received it". Click it. Expected: "Thank you! You confirmed €500.00 … on <date, time>."
3. Open the same link again. Expected: "This payment … was already confirmed on <same time>. There is nothing more to do." No button.
4. Open the code page (link at the bottom of the SMS card, `/en/confirm`), type the second code in lowercase without the dash. Expected: confirmed. Enter `AAAAAA`: "We could not find a payment for this code …".
5. Back on the run (reload): PO-0001 and PO-0002 **Confirmed** with times, PO-0003 still paid out; "Paid out · 2 of 3 confirmed"; the run list shows the same.

### US-33: invite staff, assign and change roles, remove access

> Given an invited user, when they accept, then they get only the role I assigned; when I remove them, they lose access at their next request; every change is logged with name and time; the last administrator cannot be removed.

Roles (decided Dec 17, 2026): **Administrator** (everything, including Team and Payment settings), **Approver** (plans and pays out runs), **Planner** (pot, recipients, runs, but no paying out). The two demo accounts are administrators. No real email is sent: the invitation is shown on screen.

1. Sign in as A (`staff-a@example.org` / `test-pass-a`). The top bar reads "Alex (staff, A) · Fundraiser A (demo) · Administrator". Click **Team** (under Settings).
2. Invite name `Pat Planner`, email `pat@example.org`, role **Planner**. Expected: "Invited Pat Planner as Planner" with a simulated email and a link; Pat is listed as **Invited**; under Changes: "Alex (staff, A) invited Pat Planner as Planner" with the time.
3. Open the link in a private window (Ctrl+Shift+N). Expected: "Join Fundraiser A (demo) · Pat Planner, you were invited as Planner". Choose a password (10+ characters), type it again, click "Accept and sign in". Expected: Pat lands on the overview; top bar ends in "· Planner"; no **Team** or **Payment settings** in the menu. Opening `/en/team` shows "Only administrators can manage the team." The link no longer works a second time.
4. As Pat, open a planned payout run: instead of the pay-out button it says only an approver or administrator can pay out. (Pat can still create runs.)
5. Back as Alex: change Pat to **Approver**, click "Save role". As Pat, reload the run: the pay-out button is there now.
6. As Alex, click **Remove access** for Pat. As Pat, click anything: Pat is sent to sign-in and can no longer sign in.
7. As Alex, try **Remove access** on yourself or set yourself to Planner. Expected: "Refused: the team needs at least one administrator …".
8. The Changes table lists every step with who and when. Sign in as B: B's Team shows only Bo, and none of A's changes.

### US-05: block unverified or restricted recipients, countries and regions

Lists: legal and OC policy (fixed, simulated example data) and our own list (administrators edit it on **Restrictions**). Unverified recipients are blocked too.

1. Sign in as `staff-a@example.org` / `test-pass-a`. Add three recipients: Jonas Berger (AT, bank `AT61 1904 3002 3457 3201`), Olena Shevchenko (country `UA`, region `Crimea`, any valid IBAN or wallet), Lena Vogel (AT, bank). Each shows **Blocked · Not verified**.
2. Click **Mark verified** for Jonas and Olena. Jonas shows **Clear**; Olena still shows **Blocked · Legal list · Region Crimea, Ukraine** with the reason. Lena stays unverified.
3. Top up the pot if needed, open **Payout runs**: Olena and Lena show "Will be blocked: …". Create a run with all three at €500.
4. Expected: PO for Jonas **Planned**; Olena and Lena **Blocked**, each with list and reason in plain language; the run total and the reserved amount are €500 (only Jonas); the pay-out button pays 1 payout.
5. On **Restrictions**, add to our own list: a name "Jonas Berger", reason "Test". Back on the run, click **Pay out**: nothing is paid, Jonas's payout is now **Blocked · Our own list** (checked again at pay-out). Remove the entry again afterwards.
6. As a Planner (US-33): **Mark verified** is not shown and the own list has no add or remove; `/restrictions` is still readable.
7. Edit Jonas's bank details to a wallet: he is **Not verified** again until someone checks.

### US-14: hide sensitive recipients from donors and public proof

1. Sign in as `staff-a@example.org` / `test-pass-a`. Edit a verified recipient (or add one and click **Mark verified**), tick **Sensitive recipient**, and save. The list shows a **Sensitive** badge; staff still see name, region and account everywhere.
2. Make sure a second verified recipient is not sensitive. Create a run with both (top up the pot if needed).
3. On the run, under **Proof link for donors**, click **Create proof link** and open the link in a private window (Ctrl+Shift+N, no sign-in).
4. Expected: the sensitive recipient's row shows only "Protected recipient · ID xxxxxxxx" and the country, no name and no region; the other recipient shows name and country. Blocked payouts are not listed.
5. Back as staff, untick **Sensitive** and reload the proof page: the name appears. Tick it again: hidden again (the flag is read when the page opens, so older runs are covered too).
6. A wrong link (change one letter) says the link is not known.

### US-19: OC review queue for accounts the provider rejected or holds for review

New demo logins: `oc-admin@example.org` / `test-pass-oc` (OC admin), `staff-c@example.org` / `test-pass-c` (Fundraiser C, rejected by the simulated provider), `staff-d@example.org` / `test-pass-d` (Fundraiser D, held for review). New projects by individuals are left out (not part of Track 2).

1. Sign in as `staff-c@example.org`. A yellow note says the account is not active, with the provider's reason. Try a pot top-up and creating a run: both refused ("your account is not active").
2. Sign out, sign in as `oc-admin@example.org`. You land on **Review queue**: Fundraiser C (rejected) and D (held for review); A and B are listed as settled. The menu has no pot, recipients or runs; opening `/en/pot` sends you back to the queue.
3. Open **Fundraiser C**: the provider's reason is shown. Buttons: Contact fundraiser, Ask to resubmit, Close account. There is no **Activate**, with a note why. Click **Contact fundraiser** without a message: refused. Write a message and click it again: stored. Click **Ask to resubmit at the provider**.
4. **Decisions** lists both with your name and time.
5. Open **Fundraiser D**, click **Activate account**. Sign in as `staff-d@example.org`: no note, top-up works.
6. As `staff-a@example.org`, open `/en/review`: refused ("Only OpenCharities admins …").
7. Optional: close Fundraiser C. Its staff see "This account was closed", and the case takes no further decisions.

### US-23: our organization's own restriction list

Builds on US-05 (own list) with the story's wording, reason categories and a shortcut on the recipient page.

1. Sign in as `staff-a@example.org` / `test-pass-a`. Open a verified recipient, e.g. Jonas Berger. Under **Put on your organization's restriction list**, choose **No longer working with us**, optionally add details, click **Restrict Jonas Berger**.
2. The recipient's **Checks before payout** now say "On your organization's restriction list · No longer working with us · Name Jonas Berger, Austria".
3. Open **Restrictions**: **Your organization's restriction list** shows the entry with category, details, and who added it and when. Adding an entry without a category is refused ("Choose a reason category.").
4. Create a run with Jonas and another verified recipient: Jonas's payout is **Blocked** with "On your organization's restriction list" and the category; the other is planned.
5. Sign in as `staff-b@example.org` / `test-pass-b`: B's **Restrictions** page does not show A's entry. As `oc-admin@example.org` the page is not reachable. A Planner of A can read the list but has no add, remove or restrict.
6. Remove the entry on **Restrictions** afterwards.

### US-30: global legal list (no override) and OC policy exceptions

1. As `staff-a@example.org` / `test-pass-a`, add a recipient in country `AQ` (Antarctica, on the simulated OC policy list) and mark them verified: **Checks** show **Blocked · OC policy list**. Create a run with them and one other verified recipient: their payout is **Blocked**.
2. Sign in as `oc-admin@example.org` / `test-pass-oc` → **Global lists and exceptions**. The legal list says no setting lets a payout through; there is no way to choose a legal entry for an exception.
3. Grant an exception: entry **Country Antarctica**, fundraiser **Fundraiser A (demo)**, a reason, an end date in the future. It is listed as **EXC-0001 · Active** with your name and time. A missing reason or a past date is refused.
4. As `staff-a@example.org`, create a new run with the Antarctica recipient: the payout is **Planned** with "Passed by OC policy exception EXC-0001".
5. As `staff-b@example.org` / `test-pass-b`, a recipient in `AQ` is still blocked (the exception is only for A). A recipient in `KP` (legal list) is blocked for everyone.
6. As OC admin, click **End now**: status "Ended early by …". A new run of A blocks the Antarctica payout again; a planned payout from step 4 is blocked when paid out. An exception also ends by itself at 00:00 UTC on its end date.

### US-15: donor follows the gift (donation → pot → run → payouts)

1. Sign in as `staff-a@example.org` / `test-pass-a` → **Pot**. The card **Public donate page** shows the link (e.g. `http://localhost:3001/en/donate/fundraiser-a`). Sign out.
2. Open that link (no account). Donate `50` with an optional name. An empty, negative or `abc` amount is refused. On success you see "Thank you … DON-000x" and **Follow your donation**: open it and keep the link.
3. The donor page shows 0% proven, the donation, "Still in the pot from your gift: €50.00" and "not been planned for any payout yet" (if earlier pot money still covers the next payouts, your gift is used after it: first in, first out).
4. As staff A, **Pot**: the donation is listed as "Donation (simulated)" with the donor's name. Plan and pay out runs until the pot's older money is used up and your €50 is reached (tip: one run for about the current balance).
5. Reload the donor link: the payouts paid from your gift are listed with run and payout references, **Recipient ID** (8 characters, never a name), state and proof type. Confirm a payout as the recipient (receipt link on the run): the donor page then shows its part as proven, e.g. "100% proven".
6. A wrong donor link says "not known". `/en/donate/opencharities` is not found.

### US-20: OC admin overview across fundraisers

1. As `staff-b@example.org` / `test-pass-b`, add a recipient with the test IBAN `DE32 3704 0044 1234 5600 00` (ends in 0000: the simulated provider says the account is closed) and mark them verified. Top up the pot if needed, create a run with them and pay it out: the payout is **Failed (provider)** with the reason; the pot balance is unchanged.
2. Optionally, as `staff-a@example.org` / `test-pass-a`, create a run that includes a blocked recipient (e.g. country `KP`), so a third fundraiser has runs.
3. Sign in as `oc-admin@example.org` / `test-pass-oc` → **Runs across fundraisers**. Per fundraiser: runs, payouts, failed, blocked and paid-out amount, plus a total row.
4. Click a failed or blocked count: it jumps to that fundraiser's payouts in **Failed and blocked payouts**, each with recipient ID (never a name), state, reason and time. Click a payout: the read-only run record opens with every payout. A run count jumps to **All runs**, each linked to its record.
5. As staff of any fundraiser, `/en/oversight` is refused (OC admins only).

### US-10: closing report per run

1. Sign in as `staff-d@example.org` / `test-pass-d` (or any fundraiser with a paid-out run). Open a paid-out run: the link **Closing report** appears (it is missing while nothing is paid out).
2. Each payout line shows payout, recipient ID, route, **Sent** (left the pot), **Fee**, **Rate**, **Landed**, state and proof type. Simulated terms: SEPA €0.35 per transfer at 1.0000; testnet wallet 1% (at least €0.10) at 1.0850 EUR→USDC. Example: €100.00 by SEPA → fee €0.35 → landed €99.65.
3. Failed and blocked payouts show €0.00 sent and proof "None". The totals row equals the sum of the lines to the cent; landed is totalled per currency.
4. Status reads **Provisional** while a paid payout is unconfirmed; confirm it as the recipient and it reads **Final**.
5. **Download CSV**: one row per payout plus TOTAL rows (dot decimals; sent and fee totals only on the first TOTAL row). No recipient names.

### US-07: quote in local currency before pay-out

1. Sign in as `staff-d@example.org` / `test-pass-d`. Top up the pot if needed. Add a recipient in country `UG` (Uganda) with any valid IBAN, e.g. `DE89 3704 0044 0532 0130 00`, and mark them verified.
2. Create a run of `500` with them. On the run, the **Pay out** card shows a quote before you confirm: route **International bank transfer (simulated)**, sent €500.00, fees **International transfer fee €4.50** and **Currency conversion (1.5%) €7.50**, rate **1 EUR = 4050.0000 UGX** marked "simulated rate, <today>", and **Will land UGX 1,976,400**.
3. A recipient in a SEPA country (e.g. `AT`) is quoted in euros with the €0.35 transfer fee; a wallet recipient in USDC at 1.0850 with a 1% network fee.
4. Click **Pay out**. Open **Closing report**: the line shows the same fees, rate, date and UGX amount, now stored with the payout; the CSV has the columns `fees` and `rate_date`.

### US-27: proof types per payout and 14-day flag

1. Sign in as `staff-a@example.org` / `test-pass-a` (Administrator) and open a paid-out run (or pay one out). The card **Proof of arrival** lists each paid payout with its proof types: **Transfer report (simulated)**, and **Confirmed by recipient** once confirmed.
2. Click **Simulate 15 days passing** (test mode). Every paid payout without arrival proof gets the warning "No proof of arrival 15 days after pay-out", and the top of the run says how many need follow-up. A payout the recipient confirmed is not flagged.
3. On a flagged payout open **Add proof**: upload a PDF, JPG or PNG (up to 5 MB). It shows **Document uploaded** with name, size, who, when and SHA-256; the flag is gone. Click the file name: it opens (only for your team). A `.txt` or `.html` file is refused, also when renamed to `.pdf`.
4. On another flagged payout record a **phone check** with a note: it shows **Sample-verified by phone** with the note; the flag is gone. A second phone check is not offered.
5. The **Closing report** lists the same proof types per payout. A team member with the Planner role (invite one under **Team**) sees the proofs but no forms or test button.

### US-29: recipient organizations upload proof

1. As staff (e.g. `staff-d@example.org` / `test-pass-d`), open a paid-out run. Under **Simulated SMS** copy a recipient's payment link (`/en/confirm/<token>`) and sign out (or use a private window).
2. Open the link. Below the confirm button, **Add proof (optional)**: choose a PDF, JPG or PNG, optionally your organization's name, tick "Donors may see this file", click **Upload file**. "Thank you…" appears and the file is listed with time, SHA-256 and "visible to donors". A text file renamed to `.pdf` is refused; more than 10 files per payout are refused.
3. As staff, the run's **Proof of arrival** shows the file with "uploaded by the recipient", the uploader name, time, hash and **Visible to donors**; the payout now has **Document uploaded**. **Hide from donors** / **Show to donors** toggles it.
4. Create a **proof link for donors** on the run and open it: the shareable file is listed under the payout and opens; hidden files are not listed and their address returns "Not found".
5. Mark the recipient **sensitive** (edit recipient). Their payment link no longer offers "Donors may see this file"; on the run the file shows "Protected recipient: never shown to donors" with no share button; the proof page no longer lists it.

### US-06: first payout run without training (timed test)

1. Sign in as `staff-e@example.org` / `test-pass-e` (Fundraiser E, the first-run demo: €3,000 in the pot, three verified recipients, no runs). Start a stopwatch.
2. The overview shows **Your first payout run** with four steps; 1 and 2 are already ticked. Click **Plan a run →**.
3. Tick the three recipients, enter an amount (e.g. 500), click **Create payout run**.
4. On the run, click **Pay out 3 payouts (simulated)**. Stop the stopwatch: it should be well under five minutes.
5. **Overview** now says **First payout run done**. Click **Reset demo workspace** to put E back (€3,000, three verified recipients, no runs) for the next tester. Other workspaces show no reset button, and the checklist disappears there once a run is paid out.

### US-22: connect a payment account

1. Sign in as `staff-b@example.org` / `test-pass-b` (Fundraiser B starts without a payment account) and open **Payment settings**. **Payment account** says **Not connected** and lists only OC's enabled providers (Stripe Connect, Mollie Connect, Adyen for Platforms, all test mode).
2. On **Recipients**, click **Verify** on one recipient (B has none verified yet). Then go to **Payout runs**, tick that recipient, click **Create payout run**: refused, "no payment account is connected".
3. Back in **Payment settings**, click **Connect** next to Mollie Connect. The simulated onboarding page shows the account holder (Fundraiser B) and the account reference. **Cancel** goes back unchanged; **Finish onboarding** shows "Payment account connected" and **Connected · Mollie Connect (test mode)**.
4. Create the run again: it works now.
5. Click **Disconnect**: "Payment account disconnected". Both **Create payout run** and **Pay out** on a planned run are refused until you connect again.
6. Fundraiser C (`staff-c@example.org` / `test-pass-c`, not approved) sees the providers with disabled Connect buttons and "must be approved". A, D and E start connected (Stripe Connect); E's **Reset demo workspace** also reconnects it.

### US-26: route per payout

1. As staff of D (`staff-d@example.org` / `test-pass-d`), open **Recipients**, edit **Kampala Partner NGO** and enter a **Mobile-money number**, e.g. `+256 772 123 456`. Save. (Changing it clears the verification like bank details do: click **Mark verified** again.) A number like `0772` is refused.
2. **Payout runs**: plan a run with Kampala Partner NGO. On the run, the payout's **Route** column has a dropdown: International bank transfer, Mobile money, and the stablecoin routes with their providers. Choose **Stablecoin: Bridge → Yellow Card → Bank account** and click **Save all routes**: "Saved"; the quote shows the conversion (0.5%), network (1%) and off-ramp (1%) fees and the amount in UGX.
3. Click **Pay out**. **Transfer steps (stablecoin route)** appears: euros debited, converted to USDC (rate, fee), sent to the off-ramp (simulated transaction ID), converted to UGX; each with its own reference (`PO-…-S1` to `-S4`), **Completed** and **Simulated**. The same card is on the run's **Closing report**.
4. A recipient with a wallet (e.g. Amina Yusuf in B) on **Stablecoin to recipient wallet** shows three steps (no off-ramp). Recipients in SEPA countries without a mobile number have only one route, so no dropdown. After pay-out the route can no longer be changed.
5. Test numbers ending in `0000` are rejected by the simulated mobile operator (payout "failed", money stays in the pot).

### US-25: direct use by the fundraiser

1. Sign in as `staff-e@example.org` / `test-pass-e` and click **Reset demo workspace** on the overview (pot €3,000 from a top-up, no runs).
2. Open the donate page from **Pot** (link under "Your donate page") and give €50. Keep the donor link it shows.
3. Back on **Pot** (as E), **Record a direct use**: amount `3,020`, today's date, purpose **Relief supplies**, note "Blankets", no receipt. **Record direct use**: "Direct use USE-0001 recorded without a receipt"; the balance falls from €3,050 to €30; the movement shows **No evidence yet**. A date in the future, or more than is available, is refused.
4. Open the donor link: under **Used directly by the fundraiser**, `USE-0001 · Relief supplies · €20.00 · No evidence yet` (the first €3,000 came from the top-up, first in, first out).
5. On **Pot**, choose a PDF/JPG/PNG next to USE-0001 and click **Attach receipt**: "Receipt attached"; the row shows **Receipt on file**, **Open receipt** and the SHA-256. The donor link now says "Used directly by the fundraiser, receipt on file" and counts the €20 as proven. Donors never get the receipt file.
6. Members (e.g. invited with the member role) see the pot but no direct-use form and no attach button.

### US-12: compare routes

1. Sign in as any staff member (e.g. `staff-a@example.org` / `test-pass-a`) and click **Compare routes** in the menu.
2. The default is **EUR → UGX (Uganda)** and €500. The table lists bank transfer, money transfer operator, mobile money and stablecoin via off-ramp with **On-ramp**, **Network / transfer fee**, **Off-ramp**, **FX spread**, **Total cost**, what the recipient gets and **Typical speed**, cheapest first (mobile money €10.00, marked **Cheapest**; bank €12.00; stablecoin €12.50; MTO €16.49). Each figure has a source mark [1] or [2]; the sources and their dates are listed below the table.
3. Click the examples **€50** and **€5,000**: the ranking changes with the amount (at €50, the flat bank and MTO fees weigh more).
4. Choose **EUR → MDL (Moldova)** and click **Compare**: only the bank has data; the other routes show "No data: no verified tariff for this corridor."
5. The money transfer operator row says "For comparison only: not available for payouts in this prototype." The bank, mobile money and stablecoin figures match the quote on a run's **Pay out** card for the same route and amount.

### US-21: register and get approved by the provider

1. Sign out, and on the sign-in page click **Register your organization or project**.
2. Choose **An organization**, enter a name (e.g. "Kampala Relief"), your name, an email that is not used yet (e.g. `rae@example.org`) and a password of at least 10 characters twice. **Register**: you are signed in as administrator of the new workspace. The overview says the account is not active yet and shows **Verification by the payment provider** with the test-mode buttons; Pot, runs and pay-outs are refused.
3. Click **Simulate approved**: "The provider approved your registration: your account is active." The inactive banner is gone; no one at OC had to act.
4. Register a second organization and click **Simulate under review** (or **Simulate rejected**): the account stays inactive. Sign in as `oc-admin@example.org` / `test-pass-oc`: the workspace is in the **Review queue** with the provider's reason (only "under review" can be activated by OC).
5. Register a third time with **Me, for a project** and click **Simulate approved**: the account is active, but the overview says the project is not published yet, and its donate page (Pot → donate link) refuses donations. As OC admin the project is in the queue ("Individual's project, not published yet"); click **Approve and publish project**: the donate page now takes donations.
6. Wrong input is refused with a plain message (short password, the two passwords differ, an email that already has an account).

### US-09: failed or stuck payouts, retry or switch route

Test details: an IBAN, wallet address or mobile number ending in **0000** makes the simulated provider reject the transfer (failed); ending in **9999** makes it accept the transfer but never complete it (stuck).

1. Sign in as `staff-e@example.org` / `test-pass-e` and click **Reset demo workspace** (pot €3,000).
2. **Recipients** → Edit **Hope Shelter Vienna**: IBAN `AT83 2011 1822 2121 9999` and mobile-money number `+43 660 1112222`, **Save changes**, then **Mark … as verified** (changed details reset the verification).
3. **Payout runs**: create a run with Hope Shelter Vienna only (€100) and click **Pay out**: the payout is **Stuck at provider**; the run list shows "1 payout needs attention"; the run shows **Needs attention** with the reason ("the provider accepted the transfer on … but has not completed it (0 days)", money held in the pot). The pot's available amount still holds the €100.
4. Choose **Mobile money** under "Move PO-… to" and click **Move to this route**: "planned again on the new route, with the same reference"; the payout is **Planned** on Mobile money with "1 earlier attempt".
5. Click **Pay out**: the payout is paid out under the same PO- reference.
6. For a failure: a recipient with an IBAN ending `0000` gives **Failed (provider)** with the reason; correct the IBAN on the recipient, have it verified again and click **Retry**, then **Pay out**. Members who cannot plan see the reasons but no buttons.

### US-11: reconciliation and phone checks

1. Sign in as `staff-e@example.org` / `test-pass-e`, click **Reset demo workspace**, and create a run with all three recipients (e.g. €100 each). Click **Pay out**.
2. Under the simulated SMS on the run, open one confirmation link and confirm receipt.
3. Back on the run, click **Reconciliation and phone checks**: "1 matched, 2 awaiting confirmation, 0 not sent"; the matched payout and the two awaiting ones are listed separately.
4. Click **Propose a sample**: a random sample of the sent payouts (10%, at least 3, so here all 3), with the number to call where one is on file. **Draw a new sample** works until the first call is recorded.
5. For one payout choose **Reached, money received**, add a note and click **Record call result**: the result shows with your name and time, and the payout counts as sample-verified (Proof of arrival on the run). **Reached, not received** is flagged for follow-up and does not count as proof.
6. Staff who cannot pay out see the lists and results but no buttons.

### US-17: shareable proof link

1. Sign in as `staff-e@example.org` / `test-pass-e` and click **Reset demo workspace**. On **Pot**, open the donate page and give €50; keep the donor link.
2. Back as E, create a run with all three recipients at €1,016 each (€3,048: it spends the €3,000 top-up first, then €48 of the gift) and click **Pay out**. The run gets its proof link at once (**Proof link for donors** on the run).
3. Open the donor link: **Share the proof** lists "Proof of RUN-0001" with the public link. (A run that only spends the top-up is not listed: the gift did not go there.)
4. Open that link in a private window (no sign-in): the run's payouts with reference, recipient ID (never a name or region), country, amount, state and proof type ("Transfer report (simulated)"; after a confirmation also "Confirmed by recipient"). No login prompt, no buttons, no forms.
5. Confirm one payout (simulated SMS on the run) and reload the proof link: its state and proof type change; nothing on the page can change anything.

### v1.0 bug fixes

1. **Resubmission.** Sign in as `staff-c@example.org` / `test-pass-c` (rejected by the provider) and click **Resubmit to the provider**. Expected: "sent to the payment provider again"; the simulate buttons appear.
2. As `oc-admin@example.org` / `test-pass-oc`, open **Review queue**. Expected: C is no longer an open case but listed under "Waiting for the provider"; its earlier decisions are still there. Back as C, **Simulate approved** activates the account; **Simulate rejected** puts it back in the queue.
3. **Empty amounts.** The donate page and the new payout run start with an empty amount.
4. **Stuck payouts.** As `staff-e@example.org` / `test-pass-e`, click **Reset demo workspace**. Edit Stichting Voedselhulp (the last recipient, so the gift reaches it): IBAN `NL20 INGB 0001 2399 99`, save, then mark it as verified. On **Pot**, open the donate page, give €100 and keep the donor link. Create a run with all three recipients at €1,016 each and pay it out.
5. As OC admin, open **Runs across fundraisers**. Expected: E shows 1 under **Stuck**, and the payout is listed with its reason and links to the run record.
6. Open the donor link. Expected: a payout stuck at the provider is shown as "Planned" and "Not paid out yet".

### v1.0 browser check fixes

1. **Retry needs a verified recipient.** On a run with a failed or stuck payout, change the recipient's IBAN (this resets the verification) and click **Retry**. Expected: refused, "this recipient is not verified …"; the payout stays failed or stuck. Verify the recipient and retry: the payout is planned again.
2. **One count.** The runs list and the run page show the same "x of y confirmed"; only sent payouts count. A run where nothing was sent shows its state (failed, stuck or blocked).
3. **Phone check result.** Record **Reached, not received** under Reconciliation. Expected: the run's **Proof of arrival** shows "Phone check by …: Reached, not received".
4. **Decided cases.** As OC admin, activate a held account. Expected: it leaves the open cases and is listed under **Decided by OpenCharities**, still with its link.

### Team feedback, part 1: fixes and usability

1. **Several payout details.** On **Recipients**, add a recipient in KE with an IBAN, a wallet address and a mobile number. Expected: saved; the list shows all three. With none of them filled in, the form is refused.
2. **Save all routes.** Plan a run with that recipient and one in AT that has a mobile number. Change both routes, then click **Save all routes** once. Expected: both are saved, and the quote follows. Mobile money to Austria lands in EUR.
3. **Why a route is missing.** Open **Other routes** under a payout. Expected: each route that is not offered has a reason, for example no provider for Moldova.
4. **Fixed bars.** Scroll a long page. Expected: the navigation, the top bar and **Sign out** (right) stay in place. On a phone only the top bar stays.
5. **English everywhere.** In a browser set to German, the file buttons read **Choose file**, and an empty required field says "Please fill in this field."
6. **Overview.** After a paid run, the overview shows the pot, payouts needing attention, open confirmations, two charts, the latest activity and the latest runs.

### Team feedback, part 2: accounts and providers

1. **No account, no donations.** Open `/en/donate/fundraiser-b`. Expected: "cannot receive donations yet". As `staff-b@example.org`, the overview's first step is **Connect a money account**; a top-up is refused.
2. **Several accounts.** As `staff-a@example.org`, open **Payment settings**, connect Mollie, move €3,000 from Stripe to Mollie, and make Mollie the main account. Expected: both balances change, the pot does not, and the next donation lands at Mollie.
3. **Disconnect.** Disconnect the account that still holds money. Expected: refused while another account is connected.
4. **Wallets and off-ramps.** The same screen lists wallets, off-ramp providers with their countries, and Hercle as both in one.

### Team feedback, part 3: route builder

1. **Build a route.** As `staff-a@example.org`, plan a run with a recipient in Kenya who has an IBAN and a mobile number, open the run and click **Open route builder**. Click or drag: Your account, Bridge, Yellow Card, Mobile money. Expected: the line turns green, "This route works", and **Save route** is active.
2. **Invalid routes.** Click Cash pickup instead. Expected: red, "Yellow Card does not pay out this way", and saving is off. With a recipient in Germany ticked: "Yellow Card does not serve Germany."
3. **Several recipients.** Tick more recipients. Expected: each one shows "Works" or its own reason; saving is possible only when it works for all.
4. **Connect from the builder.** Click **Connect** next to the grey Kotani Pay and finish. Expected: back in the builder; Kotani Pay can be used, and with it Cash pickup.
5. **Pay out.** Expected: the transfer steps name the providers. If a planned provider was disconnected, the run says "No working route yet" and pay-out is refused.

### v1.0 money account per payout

1. **See the source.** Run `npm run demo:reset`, sign in as `staff-a@example.org`, verify Lyon Food Bank and plan a run with Vienna, Berlin and Lyon, €50 each. Expected: the quote has a column **Paid from**, and **Where the money comes from** shows per money account what is in it, what this run takes and what is left.
2. **Choose per recipient.** In the payouts table, set **Paid from** of one payout to Mollie Connect and click **Save all routes**. Expected: the quote says "Mollie Connect, your choice"; the other payouts stay automatic, and the amounts per account change.
3. **Choose in the route builder.** Click **Open route builder**. Expected: the first column has **Automatic**, Stripe Connect and Mollie Connect with their balances. The chosen one is saved for everyone ticked.
4. **Not enough money.** Choose the same account for more payouts than it can cover. Expected: those payouts say that the account does not hold enough, and pay-out is refused. Nothing is paid.
5. **Pay out.** Choose accounts that hold enough and pay out. Expected: **Paid from** names the account each payout left, and the balances under **Pot** fit.

### v1.0 demo data

1. **Prepare the demo.** With the app running, run `npm run demo:reset`. Expected: "Demo data is ready" and where the old data is kept; the page asks you to sign in again. Fundraiser A has €290.00, eight recipients and two runs.
2. **Demo script.** Go through `docs/demo-script.md`. Expected: every step works as written; after step 10 the donor sees "10% proven".
3. **Clear.** Run `npm run data:clear`. Expected: all workspaces start as on the first day (B is empty, E has its demo workspace), and another backup exists.

## How to run any version

```powershell
npm ci
npm run dev
```

Open http://localhost:3001/en. The module starts at http://localhost:3001/en/overview. Data the module saves lives in `.data/` (git-ignored). `npm run data:clear` starts from a clean state, `npm run demo:reset` prepares the demo (`docs/demo-script.md`); both keep the old data in `.data-backups/`.

Automated checks (all four must pass before a pull request is merged):

```powershell
npm run lint; npm run typecheck; npm test; npm run build
```
