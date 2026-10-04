# History release review

Release branch: `release/history-launch`. Do not merge or publish production
until the concrete preview and final diff are approved. Successful main-branch
CI automatically starts the existing production deployment workflow.

## Changes

- Separate formatting commit: `ce1f2a2`. Existing lint rules remain enabled;
  generated Prisma output, dependencies, and test artifacts are excluded.
- Existing approved launch changes: `b4b7bac`. Historical waitlist data and
  admin tools remain available.
- Release gates: `81cea04`. Stable navigation and feedback mocks, deterministic
  debounce testing, reliable skill draft assertions, two isolated Vitest
  workers, restored synthetic evaluation fixtures, pnpm 10.31.0, and disposable
  CI schema synchronization.
- History and chat: `e7cc47c`. Authenticated browsing, local-date groups, 20-row
  pages, title/content search after 300 ms, workspace-scoped queries,
  loading/error states, keyboard focus restoration, saved branches, navigation
  cleanup, and mobile control layout repairs. Branch selection uses the existing
  conversation field and ownership-checked PATCH route. No schema change is
  introduced.
- Browser tests: real isolated database accounts and sessions, with a test-side
  streaming provider fixture. The production application has no fixture endpoint
  or test authentication bypass. Normal CI makes no paid provider calls.

## Reproduce local checks

Use Node.js 22 and the pinned pnpm version. Install dependencies and generate
the Prisma client with `pnpm install --frozen-lockfile`.

```sh
docker compose -p forkai-release-e2e -f compose.e2e.yml up -d --wait
pnpm exec playwright install chromium
pnpm exec prisma validate
pnpm exec tsc --noEmit --pretty false
pnpm lint
pnpm test
pnpm ai:evaluate:ci
pnpm build:e2e
pnpm test:launch
pnpm test:e2e
```

The browser fixture guard permits only local `fork_ai_e2e` or `fork_ai_ci`
databases. Local PostgreSQL uses port 55439; Redis uses port 16379. Each test
creates unique accounts/workspaces and deletes only its own records. CI
overrides these URLs with its disposable service URLs. `build:e2e` also sets the
local auth origin and clears provider/payment keys; normal production builds are
unchanged.

For faster browser iteration, `E2E_DEV=1 pnpm test:e2e` uses a separate
development build directory. Run the final verification against `pnpm build:e2e`
without that flag. Use PowerShell's `$env:E2E_DEV='1'` form on Windows.

Reports and screenshots are in `playwright-report/` and `test-results/`. CI
uploads both as the `release-browser-report` artifact for 14 days. Stop the
dedicated test services after review with:

```sh
docker compose -p forkai-release-e2e -f compose.e2e.yml down
```

## Verified locally on October 5, 2026

- Full unit suite: 831 passed, zero failures or unhandled errors. The existing
  live OpenAI provider smoke test is opt-in and skipped.
- Desktop 1440 x 900 and mobile 390 x 844: 14 browser scenarios passed.
- Lint: zero errors. TypeScript and Prisma validation passed.
- Offline AI evaluations: 28 of 28 passed without changing baseline assertions.
- Production build and HTTP launch smoke checks passed.
- Screenshots reviewed for landing, chat, History, selective sharing, and
  provider errors. Confirmed mobile clipping and dialog focus-return defects
  have focused browser regressions.

## Required hosted-preview verification

- Record the preview URL and exact branch commit SHA; confirm hosted CI passes.
- Repeat signed-in History, reload, branching, sharing, and export on the
  preview using approved isolated preview accounts. Do not run local seed
  scripts against the preview or production database.
- Verify the Vercel Analytics and Speed Insights scripts load, any configured
  Google Analytics script loads, and the appropriate dashboards receive events.
- Confirm private routes remain excluded from indexing and legacy redirects keep
  query parameters.
- Approve the preview screenshots and final diff before merging.

## Production handoff and recovery

Before merging, record the currently active deployment in the intended Vercel
project as the rollback target. GitHub reports successful deployments for the
previous main commit `601ede07a1e77f231fb3ee392983e3141ac1bc8f`:

- [fork-ai deployment](https://vercel.com/notlongfens-projects/fork-ai/8ZF16MnWwmfMkWh43FTajdih35e7)
- [fork-ai-cfya deployment](https://vercel.com/notlongfens-projects/fork-ai-cfya/E7ryVLjdkDnFv8wUsd4hbG3FUCD1)

These are candidate rollback deployments; their status does not establish which
project/deployment is currently serving production. Confirm the active pointer
before publishing and record its immutable URL here.

After approval, deploy the exact tested commit using the existing workflow.
Leave `RUN_PRODUCTION_MIGRATIONS` and the historical migration baseline
unchanged for this release. Check homepage entry, redirects, authentication,
History, and one controlled chat response. Observe `/admin/monitoring`,
`/admin/usage`, queue health, provider errors, usage/cost, and Vercel
performance for 24 hours. Record checks at release, one hour, four hours, and 24
hours. Roll back the application deployment if a confirmed regression blocks
chat or History; no database rollback is needed for this release.

Hosted preview telemetry, production approval/deployment, and the observation
window are pending. Local verification does not satisfy those external gates.
