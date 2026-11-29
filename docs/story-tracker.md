# Story tracker: Group 5, aid distribution

Links each user story (`user_stories_v6`) to its branch, its code, its tests and a manual test you can click through. One row per story; a story is **done** when its acceptance criterion passes as automated tests and the manual test, and its pull request is merged.

Conventions

- One branch per story: `feature/US-xx-short-name`, merged into `main` through a reviewed pull request.
- Commit messages start with the story ID, for example `US-18: refuse live payment keys`.
- Each finished increment gets a tag: `v0.1` skeleton, `v0.2` happy path, `v0.3` safe access and checks, `v0.4` views, reporting and proof, `v0.5` extras, `v1.0` demo.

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

## How to run any version

```powershell
npm ci
npm run dev
```

Open http://localhost:3001/en. The module starts at http://localhost:3001/en/overview. Data the module saves lives in `.data/` (git-ignored); delete that folder to start from a clean state.

Automated checks (all four must pass before a pull request is merged):

```powershell
npm run lint; npm run typecheck; npm test; npm run build
```
