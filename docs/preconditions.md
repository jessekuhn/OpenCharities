# Preconditions sheet (draft)

Handed in with the URL for the cold demo. Values are placeholders until the team fixes them.

## Where

- URL: `http://localhost:3001/en` on the presenter laptop (to be confirmed with the course team; see the open question in the tech plan).
- Start: `npm run dev` (or `npm run build && npm start`). State lives in server memory: **do not restart the server between staging and the slot.**

## Test accounts (fictional, test credentials only)

| Account | Email | Password | Can |
| --- | --- | --- | --- |
| NGO finance officer | finance@group05.example.org | group05-test-2026 | plan and execute runs, approve KYB |
| Recipient REC-001 … REC-010 | rec-001@group05.example.org … rec-010@group05.example.org | group05-test-2026 | confirm own payouts |

## Published rules

- Daily cap: EUR 200.00 per NGO per day
- Cut-off: 15:00, Africa/Windhoek time
- No payouts on Saturdays or Sundays
- Largest single payout: EUR 1,000.00; runs above EUR 1,000.00 total need a confirmation tick before they are created

## Staged state

- NGO-001 pot funded with 2,500.00 simulated test money; NGO-004 with 1,000.00 (KYB `in_review`).
- Recipients REC-001 … REC-010 from the fixtures, all four cash-out channels.
- Batch history BAT-0006 and BAT-0016 from the fixtures (reconciliation view not built yet).

## Demo route per MUST criterion

- T2-M1: Payment settings → enter `sk_live_` plus anything, or tick "Switch to live mode" → refused, test-mode badge visible.
- T2-M3: sign in as the finance officer → Planner → NGO-001, `REC-001, REC-002, REC-003`, 50.00 → Create run → "Execute today's payouts" (or "Simulate all days now" after the cut-off or at a weekend) → sign out → sign in as REC-001 → My payouts → "Yes, I received it".
- T2-M2: open the REC-001 reference from the run or from My payouts → payout record.

## Demo route per SHOULD criterion

- T2-S1a: Reconciliation → BAT-0006 is a coral "Break: needs attention" row at the top, BAT-0016 a green "Matched" row.
- T2-S1b: Closing reports → BAT-0016 → left 218.21, four named fee lines, landed 212.24, "Checked: left minus every fee equals landed".
- T2-S2a: Plan a run → NGO-001, REC-001 … REC-010, 40.00 → five payouts deferred with "the daily cap of €200.00 is reached".
- T2-S2b: Plan a run → `REC-NONE`, 10.00 → plain-language refusal, nothing created.
- T2-S2c: Plan a run → NGO-004 → refused, names the KYB status "in review".
- T2-S2d: NGO onboarding → NGO-004 → enter a reviewer name → Approve NGO → approved with name and time; retry T2-S2c, it now succeeds.
- T2-S2e: note NGO-001's balance under "NGO pots", plan REC-007 at 15.00, reopen Plan a run → balance 15.00 lower, "Allocated to runs so far" 15.00 higher.
- T2-S3: private window, logged out → /en/planner → "Sign in to continue", no form.
