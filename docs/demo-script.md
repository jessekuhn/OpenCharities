# Demo script, January 14, 2027

One story: a donor gives €1,000, the fundraiser pays eight recipients in one step, and the donor sees where the money went. Every step below was clicked through with the data from `npm run demo:reset`.

## The day before

1. Get the version you will show: `git switch main`, then `git pull`.
2. Start the app with `start.cmd`. The top bar must say **v1.0 · release**.
3. Run `npm run demo:reset` in a second terminal, go through the whole script once, and note how long it takes.
4. Decide who speaks and who clicks.

## Right before the demo

1. Run `npm run demo:reset` again. The app may keep running. The old data is kept in `.data-backups/`.
2. Open two browser windows, so nobody has to sign in and out on stage:
   - **Window 1, staff:** sign in as `staff-a@example.org` / `test-pass-a` and open the overview.
   - **Window 2, private window, everyone else:** open http://localhost:3001/en/donate/fundraiser-a.
3. Make the windows wide, set the zoom so the last row can read it, and turn off notifications.
4. Click once through Recipients, Payout runs and the route builder of a run: the first visit to a page is slow in development mode.

## The prepared data

Fundraiser A has €290 in the pot, eight recipients and two past runs. RUN-0001 (16 days ago) has two confirmed payouts, one checked by phone and one without proof for over 14 days. RUN-0002 (5 days ago) has two confirmed payouts and one the provider rejected. Fundraiser B is empty, C and D wait for OpenCharities' review, E is ready for a first run.

The pot is small on purpose: money is spent in the order it arrived, so the gift from step 1 reaches the run in step 4. Give at least €1,000 and do not top up the pot before.

## The demo

| # | Window | Click | Say | Stories |
| --- | --- | --- | --- | --- |
| 1 | 2 | Give **1000** as "Live Donor", then click **Follow your donation**. Leave this page open. | "A donor gives €1,000 and gets a private link. Nothing has been paid out yet." | US-15 |
| 2 | 1 | Reload **Overview**. | "The money is in the pot: €1,290. Staff see where it is, what needs attention and what is not confirmed yet." | US-01, US-02 |
| 3 | 1 | **Recipients**: Lyon Food Bank is "Not verified". Click **Mark as verified**. | "Nobody is paid before someone has checked who they are." | US-03, US-05 |
| 4 | 1 | **Payout runs**: leave everyone ticked, type **100**, click **Create payout run**. | "Eight payouts in one step. One is blocked at once: the name is on the simulated legal list, and nobody can override that." | US-04, US-05, US-30 |
| 5 | 1 | Show the **quote**. | "Before anything is paid we see each fee, the rate and what will land, in the recipient's currency." | US-07 |
| 6 | 1 | **Open route builder**. Untick Hamburg, tick **Kampala Food Relief**. Click **Start over**, then **Bridge**, **Yellow Card**, **Cash pickup**: red, with the reason. Click **Mobile money**: green. **Save route**. | "The fundraiser builds the route from providers OpenCharities has approved. The tool says why a route does not work." | US-22, US-26 |
| 7 | 1 | **Back to RUN-0003**, then **Pay out 7 payouts (simulated)**. | "Six go out. The provider rejects one, and that money stays in the pot." | US-13, US-18 |
| 8 | 1 | Under **1 payout needs attention**, click **Move to this route**, then **Pay out 1 payout (simulated)**. | "Same payout, same reference, another route." | US-09 |
| 9 | 1, 2 | Under **Simulated SMS**, copy the link for **Lyon Food Bank**, open it in window 2 in a new tab and click **Yes, I received it**. | "The recipient needs no app and no account. One click." | US-13 |
| 10 | 2 | Reload the donor's page from step 1. Then open **Proof of RUN-0003**. | "€100 of the gift is now proven. The donor sees IDs and countries, never names." | US-14, US-15, US-17 |
| 11 | 1 | On the run, open **Closing report**. | "What left, every fee, what landed, and a CSV for the auditor." | US-10 |
| 12 | 2 | Sign in as `oc-admin@example.org` / `test-pass-oc`. Show **Runs across fundraisers**, then **Review queue**. | "OpenCharities sees where payouts break, across all fundraisers, and decides only the accounts the provider could not settle." | US-19, US-20 |

In step 9, use Lyon: the gift from step 1 pays for that payout. Vienna and Kampala are paid from older money, so confirming those changes nothing on this donor's page.

## If there is time

- **Compare routes** (window 1): cost and speed per country (US-12).
- **RUN-0001 > Reconciliation and phone checks**: matched and awaiting payouts, and a random sample for phone calls (US-11, US-27).
- **Payment settings**: several money accounts, wallets and off-ramp providers (US-22). On a planned run, **Where the money comes from** shows which account pays, and **Paid from** changes it per recipient.
- `staff-e@example.org` / `test-pass-e`: the five steps for a first run without training (US-06).

## If something goes wrong

| Problem | Do this |
| --- | --- |
| A wrong click, or numbers that do not fit | Run `npm run demo:reset`, sign in again in both windows and start at step 1. |
| The page does not load | Look at the terminal. Stop with Ctrl+C and start `start.cmd` again. The data stays. |
| "Failed to open database" | Stop the app, delete the folder `.next`, start again. |
| The laptop fails | Use a second laptop with the same version and `npm run demo:reset`. Prepare it the day before. |
| No internet | The demo needs none once the packages are installed. `start.cmd` then says that `git pull` did not work and starts anyway. |

## Questions to expect

- **Is any real money or provider involved?** No. Payments, rates, fees, provider answers and SMS are simulated, and live keys are refused on every screen (US-18).
- **Are the providers' countries and fees real?** No, they are example values.
- **What is missing?** Six of the 33 stories, all "Could": see "Known gaps" in `HANDOVER.md`.
- **How would OpenCharities take this over?** Storage, sign-in and providers sit behind interfaces: see `HANDOVER.md`.
