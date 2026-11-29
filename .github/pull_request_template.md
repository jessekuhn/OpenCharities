## Story

<!-- One story per pull request. Example: US-01 Sign in to the fundraiser workspace -->
US-xx:

**Acceptance criterion** (copied from user_stories_v6):

> Given …, when …, then …

## What changed

-

## How to test

<!-- Click path a reviewer can follow; also add it to docs/story-tracker.md -->
1.

## Definition of done (reviewer ticks)

**Story**
- [ ] The acceptance criterion passes as automated tests **and** the manual test above
- [ ] `docs/story-tracker.md` row and manual test steps updated; `HANDOVER.md` updated if a folder, env var or starter change was added
- [ ] UI text in `messages/en.json` **and** `messages/nl.json` (first pass, marked for review)

**US-18 stays intact (test mode, no real money)**
- [ ] New screens live under `app/[locale]/` and show the yellow test-mode bar
- [ ] Any new key, provider, wallet or network input goes through `checkPaymentConfig` / `isLiveKey` / `isLiveNetwork` (no second rule)
- [ ] Anything that pays out or moves (simulated) money confirms test mode first
- [ ] US-18 quick check repeated: saving `sk_live_fake1` on Payment settings is refused on screen; `/en/nothing-here` shows the branded 404 with the test-mode bar

**Starter rules (INTEGRATION.md)**
- [ ] Feature code in its own `features/<name>/` folder, data access behind a provider or repository interface
- [ ] No `process.env` outside `lib/config`; no keys, `.env*` files or long example keys (10+ characters after `sk_test_`) in the diff
- [ ] Brand: components from `components/brand`, colours and fonts only from tokens (`brand-check` skill)
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass (CI shows green)
