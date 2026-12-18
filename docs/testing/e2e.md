# End-to-end tests (Playwright)

`apps/web/e2e`, config in `apps/web/playwright.config.ts`. Two browsers: desktop (dark theme) and phone (light theme).

| File | What it proves |
|---|---|
| `auth.setup.ts` | Signs the test owner in with password and a two-factor code (otplib), saves the session |
| `pages.spec.ts` | Every main page opens signed in, shows its heading, has no script errors and no sideways scrolling |
| `brightbean.spec.ts` | BrightBean panel on Connections, BrightBean route in a platform dialog, Integrations row (free plan), workspace isolation |
| `public.spec.ts`, `login.spec.ts` | Signed-out behaviour: sign-in page, redirects, API 401/403, a fake BrightBean return connects nothing |

## On every push (GitHub Actions, job "End-to-end")
Throwaway Postgres, throwaway keys, `pnpm build`, then `pnpm --filter web exec playwright test`.
`e2e/seed.mts` creates the test owner (with two-factor), a workspace with BrightBean records and a stranger
for the isolation check. The seed refuses to run against a live database.

Run locally: build the web app, set `DATABASE_URL`, `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, then
`pnpm --filter web exec playwright test`.

## Against the live site
Set `E2E_BASE_URL=https://igerald-social-manager.vercel.app`, `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_TOTP_SECRET`
for the dedicated test account (created 18 Dec 2026: "E2E test account (automated checks)", its own empty
"E2E test workspace", no access to any other workspace). Seed-dependent tests are skipped live. Nothing is
ever published, sent or connected. The credentials are not in this repository.

## Known issue found by the live run (18 Dec 2026)
React error #418 (server/client mismatch) on live pages, never locally. Failing and clean pages are byte-identical,
and it happens even when the page arrives in one piece; Node 22 vs 26 makes no difference. Next.js 15.5.29: about
1 load in 3; 15.5.31: about 1 in 5; **16.5.3: about 1 in 20**. React re-renders on the client, nothing visible
changes. The tests record it as a `known-issue` annotation instead of failing (`e2e/errors.ts`); any other script
error still fails. Next step: a staging copy with its own database to read React's full message.
