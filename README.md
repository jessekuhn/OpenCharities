# Group 5: aid distribution module for OpenCharities

Track 2 prototype (University of Innsbruck, IT Project Management WS 2026). A payout planning and tracking module: one funded pot and a recipient list become a payout run, every payout carries a unique reference and is tracked until the recipient confirms it, and finance staff see what left and what landed. Test mode and simulated funds only.

- Module: http://localhost:3001/en/overview after `npm run dev`
- Story-by-story status, code, tests and manual test steps: [`docs/story-tracker.md`](docs/story-tracker.md)
- Demo on January 14, step by step: [`docs/demo-script.md`](docs/demo-script.md)
- Notes for the OpenCharities team: [`HANDOVER.md`](HANDOVER.md)

The rest of this README is the OpenCharities starter's own guide and still applies.

---

# OpenCharities Innsbruck starter

Starter repository for University of Innsbruck student groups building prototypes on top of OpenCharities. Generate your group repo from this template, then follow the steps below. Course runs until 14 January 2027.

Tracks: aid distribution, employee-driven giving, offchain impact proof.

## Getting started (under 10 minutes)

**Start the app (Windows):** double-click `start.cmd` in the repository folder, or run `.\scripts\start.ps1`. It always works from the right folder, gets the newest code of the current branch (`git pull`), runs `npm ci` only when `package-lock.json` changed since the last install, refuses to start if another server already holds port 3001, then starts the dev server and opens http://localhost:3001/en/overview. Stop it with Ctrl+C.

The manual way:

Requirements: Node 24 (`nvm use` reads `.nvmrc`), npm 11.

```bash
npm ci
cp .env.example .env.local     # optional; names only, fill in what you need
npm run dev                    # http://localhost:3001
```

Open http://localhost:3001. It opens the aid distribution module (`/en/overview`) after sign-in; the test accounts are listed on the sign-in screen. The yellow bar at the top shows test mode and which version runs (tag, user story, commit, commit time).

## Environment

| Variable | What for |
|---|---|
| `OC_GROUP_KEY` | Your group's key for the sandbox API (from the course team). Server-side only. |
| `OC_SANDBOX_API_URL` | Optional override of the sandbox API URL. |
| `OC_DATA_SOURCE` | `fixture` (default, offline) or `api`. |
| `OC_DATA_DIR` | Optional folder of the local JSON store (default `.data`). |
| `STRIPE_SECRET_KEY` | Not used yet; a live key here is refused on every screen (US-18). |

Never commit `.env.local`.

The starter's demo pages (Stripe, Privy, Firebase, API playground) were removed to keep the module lean; they are in the starter commit `6f95319` if a later story needs one. The sandbox API client (`lib/oc-api`), the `/api/sandbox` proxy and the NGO directory provider (`features/ngo-directory`, the reference for the provider seam) stay.

## Commands

`npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run build`

Test data: `npm run demo:reset` prepares the demo (Fundraiser A with money, recipients and past runs); `npm run data:clear` starts empty. Both move the old data to `.data-backups/` instead of deleting it, and both work while the app runs.

## Hosted draft for testers

GitHub Pages cannot run this app (it needs a Node server). `render.yaml` describes a free web service on [Render](https://render.com):

1. Sign in to Render with GitHub, choose **New > Blueprint**, pick this repository and apply.
2. Share the `onrender.com` link. Render deploys `main` again after each merge, once CI is green.

The free service sleeps after 15 minutes without visitors (the next visit takes about a minute), and all entered data is lost on every sleep, restart and deploy. Testers share the demo accounts shown on the sign-in page: do not enter real names, bank details or documents.

## Read next

- `INTEGRATION.md` — how to build so we can port your work (read this first)
- `CLAUDE.md` / `AGENTS.md` — instructions for your AI assistant
- `BRAND.md` — brand rules
- `fixtures/` — fake data with READMEs

The sandbox API contract is in `docs/sandbox-api.openapi.yaml` (OpenAPI 3.1; paste it into any viewer). `lib/oc-api` is the typed client for it.

Background on OpenCharities: clone the read-only repo `opencharities-innsbruck/oc-knowledge-students` next to this one.

## License

See `LICENSE-NOTICE`.
