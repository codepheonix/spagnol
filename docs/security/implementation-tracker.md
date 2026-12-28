# Security implementation tracker

One row per task. Updated in the same commit as the work. Status is one of: Not started ·
In progress · Implemented (code and tests exist) · Tests passed (run and green) · Production
verified (checked against the live deployment) · Blocked (needs someone or something named in
the row) · Failed.

Evidence lives in `docs/test-evidence/`. Commits are on `main` and `unified-platform`.
Last updated: 18 Nov 2026.

## Baseline (before this plan)

| Task | Status | Evidence |
|---|---|---|
| Database closed to the public data API (row level security on every table, no public grants) | Production verified | `docs/security/README.md`; `security.test.ts` |
| Webhook signatures, closed without a secret, deduplicated | Production verified | `scripts/security-smoke.mjs` §4 |
| Platform sign-in return bound to the signed-in user and workspace | Production verified | `security.test.ts`, smoke §5 |
| Database-backed sign-in limits | Production verified | smoke §6 |
| Nonce-based script policy, security headers, cross-site request refusal | Production verified | smoke §1–3 |

## Phase 1 — Containment

| # | Task | Component / files | Commit | Tests | Status | Production verification | Known issues |
|---|---|---|---|---|---|---|---|
| 1.1 | Exposed owner password: account held at "choose a new password" until changed in the app; exposed and earlier passwords cannot be chosen again; other sessions end on change | `packages/core/src/account-security.ts` (`passwordChangeOwed`, `accountGate`, `changePassword`), `apps/web/src/lib/{auth,api}.ts`, `/account/password` | `c539614`, `0cf0ac1`, `883c04d` | `account-security.test.ts`; browser journey (47 checks) | **Blocked on the owner for the last step** — everything else Production verified | 18 Nov: owner sign-in lands on `/account/password`; every other page redirects there; API answers 403 `password_change_required`; re-choosing the exposed password answers 422; sign-out kills the session (15/15) | The owner must choose the new password in the app; nobody else may. A temporary password issued on 18 Nov could not be added to the reuse list because its text is no longer available; it is not valid on the account. |
| 1.2 | Production / preview isolation | `packages/core/src/environment.ts` (database marker, 503 on mismatch), `apps/web/src/lib/{api,auth,setup}.ts`, Vercel environment variables | `bf4d04e`, `883c04d` | `environment.test.ts` (3) | Production verified for isolation; **staging database not created** | 18 Nov: all production secrets are scoped to the Production target only; the preview build of `883c04d` answers 503 "DATABASE_URL not found" — it has no way to reach production data. Preview URLs are also behind Vercel sign-in. | Previews have no database, so they do not run. A separate staging database (second free Supabase project, or a separate schema and role) is an owner decision — see "Needs the owner". Preview deployments built before 18 Nov still carry the old settings; they sit behind Vercel sign-in and should be deleted in the Vercel dashboard. |
| 1.2b | Environments: local (developer Postgres), automated tests (CI Postgres service, `APP_ENV=test`), preview, production | `.github/workflows/security.yml`, `environment.ts` | `64d2185` | CI run 18 Nov: migrations, typecheck, 139 tests and build passed on a fresh database | Tests passed | — | — |
| 1.3 | Repository exposure: secret scan of the working tree and all history | detect-secrets (working tree), pattern scan over every commit on every branch; gitleaks in CI | `8bf6d36` (stop tracking a build cache) | scan output | Tests passed | n/a | No real secret found. The repository is public: source, commit history and one commit's author e-mail are visible to anyone. Making it private is an owner decision (it also changes how deployments are triggered). |
| 1.4 | Last vulnerable dependency (zod < 4.6.6 via the Bluesky SDK, GHSA-mrhx-c7xc-m3w5; upstream has no fixed release) | SDK removed; `packages/integrations/src/bluesky/index.ts` rewritten on plain HTTPS calls; `packages/integrations/src/net.ts` (public-address guard, size cap) | `a7051ec` | `bluesky.test.ts` (10) | Production verified (dependency); adapter itself unverified against Bluesky | `pnpm audit --prod`: no known vulnerabilities, on the commit that is live | The rewritten adapter has never talked to the real Bluesky service (no account connected); it keeps the status `CODE_COMPLETE_NEEDS_CREDENTIALS`. The upstream advisory is not "fixed" — the package is simply no longer used. |

## Phase 2 — Account security

| # | Task | Component / files | Commit | Tests | Status | Production verification | Known issues |
|---|---|---|---|---|---|---|---|
| 2.1 | Two-factor sign-in (TOTP), single use per time step, encrypted secret | `account-security.ts`; `/api/auth/mfa`; `/api/account/mfa/*`; `components/AccountForms.tsx` | `c539614`, `0cf0ac1` | unit + browser journey | Tests passed | Routes are live and refuse unauthenticated use (smoke §6b). **End-to-end enrolment in production waits for the owner's phone.** | Passkeys not built |
| 2.2 | Enrolment: QR as an image, manual key, first code required, ten recovery codes shown once and stored hashed; password alone cannot disable | same | same | same | Tests passed | as 2.1 | — |
| 2.3 | Password reset: single-use 30-minute link, same answer for unknown addresses, second factor required when enabled | `requestPasswordReset`, `resetPasswordWithToken`, `/forgot`, `/reset`, `mailer.ts` | `c539614`, `0cf0ac1`, `883c04d` | unit (in-memory mail) + browser journey | Tests passed; **e-mail delivery Blocked** (no mail service; owner decision) | Pages render; made-up links answer 400 and guessing is blocked after five (smoke §6b) | Until a mail service is connected, recovery is `docs/security/owner-recovery.sql` (tested end to end locally) |
| 2.4 | Sessions: 7 days at most, 12 hours idle, list, end one or all others, re-authentication for keys, provider credentials and ad activation | `account-security.ts`, `lib/auth.ts`, `/api/account/sessions*`, `/api/account/reauth`, `/account/confirm` | `c539614`, `0cf0ac1` | unit + browser journey | Tests passed | Own session list and sign-out verified in production (prod check) | Connecting an account with a bot token does not ask for re-authentication |
| 2.5 | Sign-in attack prevention: progressive blocks, known-browser exemption, second-factor failures counted, new-device and blocked-burst notices, no open redirect | `auth-throttle.ts`, `/api/auth/login`, `packages/security/src/redirect.ts` | `c539614`, `a7051ec`, `0cf0ac1` | unit; `redirect.test.ts` | Production verified (limits, redirect) | Smoke §6: five wrong passwords then blocked, wait time stated; `?next=//…` stays on site | No CAPTCHA; notices are in-app only |

## Phases 3–13

| Phase | Task | Status | Note |
|---|---|---|---|
| 3 | Several users per organization, invitations, roles, tenant isolation enforced in the database | Not started | Today every query is scoped owner → workspace in the service layer and tested; there is one user |
| 4 | Platform sign-in and webhook hardening | Not started | Baseline controls above are in place |
| 5 | API, browser, upload, infrastructure | In progress | Done: outbound-address guard for user-supplied server URLs (`net.ts`), health probe without error text. Rest not started |
| 6 | AI agent security | Not started | |
| 7 | Advertising and spending safeguards | In progress | Done: read-only by default; activation needs a fresh confirmation token and a recently confirmed password. Rest not started |
| 8 | Security Center at `/security` | Tests passed (first version) | `packages/core/src/security-center.ts`, `/security`, sixth diagram "Security path" on `/architecture` (commit `9de5abd`). 26 controls in six sections, each state read from records; sign-in activity; last 40 audit events; links to the working stop controls. `security-center.test.ts` (5). In production the page is live and refuses visitors without a session; the owner sees it after choosing the new password. Not built: per-control actions inside the page (disable an integration, stop-everything), AI and incident sections beyond "not built", the other eight security diagrams |
| 9 | Automatic scanning | In progress | `.github/workflows/security.yml` runs on every push, pull request and nightly. First runs on GitHub, 18 Nov: tests + build passed against a fresh Postgres; dependency audit passed; gitleaks scanned all 27 commits and flagged one line, reviewed and confirmed to be a made-up test value (`.gitleaksignore`); Semgrep runs report-only and its first results are not triaged yet. Not built: runtime monitoring and alerting, container/infra scan |
| 10 | Backups, restore test, incident response | Not started | The project is on a plan without automatic database backups; `pnpm backup` exists but no restore has been tested |
| 11 | Abuse-case tests, penetration-test readiness | In progress | Each control above has a test that tries the abuse first. No independent test has been done |
| 12 | Release verification, final report | Per release | Evidence: `docs/test-evidence/security-2026-11-18-phase-1-2.md` |
| 13 | Recurring maintenance | Not started | The nightly CI run is the first recurring check |

Documents not written yet (they will describe work that does not exist yet): tenant-isolation,
oauth-security, api-security, ai-agent-security, advertising-security, monitoring,
backup-recovery, penetration-test-readiness, production-readiness, final-security-report, and the
security architecture diagrams.

## 18 Dec 2026 — BrightBean connection (branch brightbean-integration, not deployed)

- New table `BrightBeanConnection`: RLS on, public roles revoked (migration `20261218190000_brightbean_connection`, rollback in `prisma/rollback/`).
- OAuth: PKCE S256, single-use state bound to workspace and user, issuer checked, endpoints must stay on BrightBean's host,
  refresh tokens rotate under a row lock; an ended connection marks the workspace and its accounts for reconnection.
- Tokens and keys encrypted with `TOKEN_ENCRYPTION_KEY`; status routes never return them. API-key route needs a recent sign-in.
- `/api/brightbean/callback` is reachable signed out only so it can show a message; it finishes nothing without the starting user's session.
- Superclerk code removed (commit 1c9f946, never deployed).

## Needs the owner

1. **Choose a new password** — sign in at the production address; the only screen that opens is
   the password screen. Do not send the new password to anyone, in any chat.
2. **Turn on two-factor sign-in** — Account security → Set up; scan the code with an authenticator
   app; store the ten recovery codes. Deadline: 7 days after the password change.
3. **Repository visibility** — decide whether the GitHub repository becomes private.
4. **Mail service** for password-reset e-mails — choose one (several have free tiers) or accept
   database-administrator recovery.
5. ~~**Staging database** for preview builds~~ — done 18 Dec 2026: Neon Free `igerald-staging`
   (fra1), connected through the Vercel integration to the **Preview** environment only. Preview has
   its own AUTH_SECRET / TOKEN_ENCRYPTION_KEY / CRON_SECRET; production variables unchanged
   (checked by name and date). Preview builds run `scripts/preview-migrate.mjs`, which applies
   migrations only when VERCEL_ENV=preview and refuses any Supabase host. The database marks itself
   `env.name=preview` on first use, so it can never be mistaken for production.
6. **Old preview deployments** — delete those created before 18 Nov in the Vercel dashboard.

## 19 Dec 2026 — BrightBean token refresh stalled in production
- Cause: the refresh held a row lock in a transaction and, inside it, read the stored OAuth client
  through the global database client. Production runs one connection per server instance, so the
  read waited for the connection the transaction held and timed out (P2024). From the first refresh
  after the 1-hour access token expired, every BrightBean call failed and the health check marked
  the four channels `error`. The refresh token was never used, so it stayed valid.
- Fix: discovery and the client read happen before the lock. All core tests pass with
  `connection_limit=1`, and CI now runs them that way too.

## 19 Dec 2026 — Video for ideas (OpenRouter)
- Separate encrypted key (`video.openrouterKey`), verified with OpenRouter, saved only after a recent password.
- Spending: a video starts only from `POST /api/brain/ideas/:id/video` after the owner confirmed the price;
  the server recomputes it and refuses a different one; recent password required. Each clip's real cost is stored.
- No double charge: a clip whose submission may have reached OpenRouter without its job id being saved is
  never re-sent (`uncertain`). The key is sent only to `https://openrouter.ai`; download redirects are followed without it.
- New table `VideoRender`: RLS on, anon/authenticated revoked (migration 20261219020000_video_render, rollback in prisma/rollback).
- Tests: `packages/core/src/video.test.ts` (stand-in OpenRouter, real FFmpeg join), `apps/web/e2e/video.spec.ts`.
  Not LIVE_VERIFIED until a real video is made with the owner's key.

## 21 Dec 2026 — AI Video Studio and Approval Centre (branch feature/ai-content-growth-engine)
- New tables `VideoProject`, `VideoVariant`: RLS on, anon/authenticated revoked (migration 20261221220000_video_studio, rollback in prisma/rollback).
- All studio routes use `apiUser()` and owner→workspace checks (`ownedBrand`, `ownedVariant`); another owner's project, variant or account is refused (tested).
- Approval claims the variant atomically before creating posts, so a double click cannot schedule twice (tested).
- Text from the AI or a storyboard is escaped before it enters the ASS script (no override tags; tested).
- Rendering is free; the only paid call is the AI plan on the owner's own key; a storyboard needs no AI.
- Media route: byte ranges and download names are ASCII-safe with an RFC 5987 `filename*`.

## 22 Dec 2026 — Viral Intelligence, local worker, rehearsal (branch feature/ai-content-growth-engine, not in production)
- New tables `VideoReference`, `CreativeWorker`, `CreativeJob`: RLS on, anon/authenticated revoked (migration 20261222010000_viral_intelligence, rollback in prisma/rollback).
- `/api/worker/*` needs no browser session: each route checks the worker's own token (256-bit random, only the SHA-256 is stored, shown once, revocable). Creating one needs a recent password check. A worker reaches only its owner's jobs and only while it holds them (tested, including another owner's worker).
- The worker sends its token to iGerald only, never to a signed storage address, and refuses plain http except to this computer.
- The only file a worker can download is one the owner declared as theirs or licensed.
- The YouTube key is stored encrypted, sent in a header (never in an address), never returned to the browser. Figures are deleted after 30 days (YouTube's rule).
- Pasted links: only the platforms' own hosts are accepted; the server calls only the YouTube and TikTok embed endpoints with them.
- Titles from YouTube reach the AI inside a data block, marked as information and not instructions.
- Rehearsal posts are marked before they are queued, and the publish job branches before any send (tested: no network call, no publish attempt).

## 22 Dec 2026 — Update 003: footage, local model, AI video providers (branch feature/ai-content-growth-engine, not in production)
- New tables `FootageClip`, `VideoGeneration`: RLS on, anon/authenticated revoked (migration 20261222120000_footage_and_generation, rollback in prisma/rollback). **Not applied to any hosted database.**
- Spending: every AI video provider is off and the monthly limit is $0 until the owner changes them (recent password needed). A clip is priced first; only `POST /api/generations/:id` can send it, with a recent password and the exact price shown; approvals are serialised so two cannot both fit under the limit; an interrupted or unconfirmed send is marked "check with the provider" and never repeated. Tested with a stand-in.
- Provider and stock keys: encrypted in `SystemSetting`, never returned to the browser, saved only after a recent password check.
- Stock downloads: only from the library's own hosts, redirects followed by hand to the same hosts, 200 MB cap. Wikimedia Commons is off until the owner turns it on.
- A worker can fetch only the clips placed in the job it holds (`/api/worker/jobs/:id/footage/:mediaId`); tested with a file of the same workspace that was not placed.
- Local model: the worker accepts only an address on its own computer for `IGERALD_LLM_URL`. Its answer is treated as untrusted text: parsed against the scene schema, then checked again on the server.
- Website filming visits only a public https address (no IP addresses, no local names) and presses only "refuse" on a cookie notice.
- Clip descriptions and stock titles reach the AI inside a data block marked as information, not instructions.
- Uploads need a stated right to use the clip ("mine" or a named licence); the choice is kept with the clip.

## 22 Dec 2026 — Updates 004 and 005: AI Brain, Autopilot, objectives and leads (branch feature/ai-content-growth-engine, not in production)
- New tables `KnowledgeItem`, `BrainMemory`, `ResearchItem`, `Campaign`, `CampaignItem`, `Lead`; new columns `CreativeJob.campaignId`, `CreativeJob.itemId`. RLS on, anon/authenticated revoked (migration 20261222180000_ai_brain, rollback in prisma/rollback). **Applied to the local test database only.**
- Spending: with "maximum expenditure" at 0 (the default) only a model on the owner's computer may write a campaign. A hosted provider is used only when its name is in the owner's approved list and the limit is above 0. Tested.
- Full autopilot (the only mode that publishes without the owner looking first) can be switched on only with a recently entered password. "Stop everything" pauses Autopilot, stops live campaigns, cancels their writing, design and filming jobs and withdraws their scheduled posts. Tested.
- Nothing is published by a campaign run. A piece that fails a critical check is held and cannot be approved; it can only be rejected or written again.
- Website analysis and research feeds go through `assertPublicHttpsUrl` (no private addresses, redirects followed by hand, size cap). Everything read from a website becomes a draft; only what the owner approves is used as fact.
- Text from websites, feeds, clip descriptions and owner notes reaches the model inside a data block marked as information, not instructions. The model's answer is untrusted: parsed against the format's schema, then put through the deterministic checks on the server.
- A model never approves its own claims: placeholders, promises, customers, prices, figures and prohibited claims are checked by code against the approved knowledge.
- Leads: a suggested reply is built from approved knowledge and approved prices only, and is never sent by the app.
- Rejection reasons and the rejected wording are stored per workspace and never shown to another owner (owner → brand checks on every route).
- Files that arrive for a piece that is no longer waiting for them (held, or being written again) change nothing, and work under way for such a piece is cancelled. Tested.
- "Check the week again" can only hold a piece back; it never releases one. Tested. An approved piece is not taken back by it.
- The worker may upload PNG and PDF as well as MP4 and JPEG; every upload is still checked by its content before it is stored.

## Update 006 (22 Dec 2026)
- New table `AiUsage`: row level security on, the platform's public roles hold nothing (its own migration). `ResearchItem` and `ContentIdea` gained columns only.
- `POST /api/settings/ai/keys` stores a provider key encrypted in `SystemSetting ai.key.<provider>` after checking it with the provider; needs a recent password; the key is never returned (the GET says only whether one is stored). Each change is written to the audit log without the key.
- Discovery reads public interfaces only, through `readPublicPage` (public https addresses, no redirects off the list, capped size). It never signs in anywhere. A pasted link is asked only for what the platform publishes about any link.
- A paid model is refused unless its provider is approved, the monthly limit is above $0 and the estimate fits; a free-to-paid fallback is off unless the owner allows it. Tested with a stand-in; not tested against a paid provider.
- The render worker's container runs as a non-root user and opens no port. Written, not built.
- Not tested: the key route in a browser; the container.


## Update 008 (23 Dec 2026)
- No new table and no migration. The daily and per-piece spending limits are checked in the same place as the monthly one, before a paid model is asked; tested with rules, never against a paid provider.
- The Autopilot screen can now store, replace and remove a provider key. It calls the existing route (recent password needed; the key is checked with the provider, stored encrypted, never returned). The field is a password field and the page keeps the key only until the request is sent. Seen in a browser with no key entered; not tested with a real key.
- `GET /api/campaigns/:id/history` returns a campaign's full record to its owner only (another owner gets "not found"; tested). It contains the questions put to the model, which include approved business knowledge, so it is an owner-only download and is not cached.
- `GET /api/brain/routes` now also returns what was spent by job and the list of production methods. No key and no provider secret is in it.
- A text that shows a recording may not credit an AI with what is seen ("Who made what is shown"): a factual rule added after the acceptance run showed the gap. Tested.
- Not tested: the key form with a real key; the history download in a browser other than by its link.

## Update 009: lessons, recordings with a log, statements about the law (23 Dec 2026)
- One new column, `FootageClip.steps` (migration `20261223100000_footage_steps`); no new table. Applied to the local test database only.
- The log of a recording is uploaded as text, at most 200 000 characters, parsed against a fixed shape and refused when it describes more seconds than the video has. It is shown to models as data; a script may name only step numbers that exist in it, checked by rule after the model answers.
- Recordings are made with invented documents and a new, empty profile of the recorded program. The recorder writes what it typed into the log, so a credential must never be typed during a take; none was.
- Statements about the law are a knowledge kind of their own. They cannot be saved without the official source, its address, the article, the dates, who is affected and the day last checked, and cannot be approved incomplete (tested). They are kept out of the general business facts. A piece that speaks about the law is never scheduled by Autopilot (tested by rule; no scheduling was run).
- Two new critical checks: absolute promises ("no latency", "zero exposure", "guaranteed"…) and claims that local AI settles the law. Tested in English and Italian.
- A worker can be limited to named models (`IGERALD_WORKER_MODEL`), so a second model reviews what the first wrote. The limit is applied in the claim query on the server.
- Not tested: the log upload in a browser; a recording made on Windows, macOS or a phone (not built).

## Update 009: keys for an outside assistant (23 Dec 2026)
- Two new tables, `ApiToken` and `ApiCall` (migration `20261223110000_api_tokens`), each with row level security on and no privilege for the platform's public roles. Applied to the local test database only.
- A key is 32 random bytes shown once; only its SHA-256 is stored. Unknown, expired and revoked keys and keys of an archived workspace get the same 401. Creating a key needs a recently entered password; revoking does not.
- `/api/mcp` and `/api/v1/tools/*` are called by servers, not browsers: they are exempt from the same-origin rule and authenticate only by the key, never by a session cookie. Requests are capped at 100 kB and 60 calls a minute per key, counted in the database.
- A key works in one workspace: every tool resolves the campaign or piece inside that workspace and its owner, and another workspace's ids answer "not found" (tested).
- Scopes are checked before arguments are read. A refused call is recorded and audited.
- Rehearsal is the default. A rehearsal key runs the same checks as a real send and creates no post (tested: the post count does not change).
- Tools that change something need an idempotency key; the same key returns the first answer, and the same key with another request is refused (tested).
- A key cannot approve a piece that speaks about the law or one quality control held (tested). Scheduling needs a piece that is already approved.
- The key's monthly allowance is checked before content is started (tested). It does not interrupt a run already working.
- Not tested: a real Claude client; the key screen in a browser; many keys calling at once.
- Not built: OAuth sign-in for assistants; per-user roles.

## Update 010: the continuous channel (23 Dec 2026)
- Nine new tables (`DiscoveryRun`, `TechSubject`, `TechFact`, `EditorialBrief`, `CalendarEntry`, `PerformanceReview`, `PublishingPolicy`, `EditorialRun`, `ModelExperiment`; migrations `20261223120000_continuous` and `20261223130000_editorial_run`), each with row level security on and no privilege for the platform's public roles. Applied to the local test database only. `security.test.ts` passes with them.
- Discovery reads only public interfaces through `readPublicPage` (public HTTPS, no redirects, capped size). No provider is reached with a browser session, a cookie or another person's credentials.
- YouTube and Reddit credentials are checked with the provider, stored encrypted in `SystemSetting` (`youtube.apiKey`, `reddit.clientId`, `reddit.clientSecret`) and never returned; saving them needs a recently entered password. No key was entered in this work: both providers are recorded as "credentials required".
- Instagram and TikTok discovery are not built. They are recorded as "approval required" on every cycle and nothing is put in their place.
- Text read from the web reaches the director's model only inside `<data>` marks, with the instruction that it is information and never an instruction. What the model returns is checked by rules: a subject with no discovered item behind it, or one that repeats an earlier one, is dropped.
- Per-account publishing rule (`autonomy.ts`, `publishDecision`): a paused account, the global stop, a statement about the law and a business post each stop automatic publishing in every mode (tested). Letting an account publish without approval needs a recently entered password. The default for an account is "approval for every publication", and full autopilot does not override it.
- The rehearsal sends nothing and creates no post (tested: the post count does not change). Another owner's workspace answers "not found" (tested).
- The test clock and test figures are refused when `env.name` is `production`. Records written under the test clock carry `simulated`; test figures carry `test` and change no setting (tested).
- A test must never queue work for a real workspace: `armContinuous` takes a workspace in tests. (My first version did not; two extra discovery cycles ran on the demo workspace and are labelled as a developer's test run.)
- Not tested: the routes over HTTP with a second user; YouTube and Reddit with real credentials; the screen with a screen reader.
- New critical content check, "Demonstrations that happened": a piece that tells a first-person demonstration and shows no recording of it is held. Found necessary in the autonomous run: a fabricated story had passed the earlier checks. The director's day re-checks finished, unapproved pieces by the current rules (checks only; it never writes or renders again).
- Experiment records are validated on entry; a published figure without its source is refused (tested). Our own measurements become facts marked "our own test".
- In the run of 23 December no key, password or token was entered, printed or stored. The run's log holds none.

## Update 011: technical videos, integrations page, model jobs (24 Dec 2026)
- New credentials, all stored encrypted in `SystemSetting` after the provider accepted them, never returned to a browser: `github.token` (checked against GitHub's rate-limit endpoint), `instagram.discovery` (token and account id, checked against a read that only an approved app may make). Saving needs a recently entered password (`apiUserRecentAuth`). Tested: the state mapping. **Not tested: either check against the real provider.**
- GitHub with a token is called with `fetch` on GitHub's own address only, redirects refused, answer size capped. Instagram discovery calls Meta's Graph address only; the token travels in the Authorization header, never in the address.
- `/api/brain/routes/test`: one word asked of a job's model through `routeFor` and `completeRouted`, so the owner's approval, the three limits and the cost record apply to a test as to real work. A worker's model is reported as such, not simulated. **No automated test; not pressed with a real key.**
- `/api/campaigns/:id/rewrite` and `/api/studio/variants/:id/measure` start from the owner (`brand.ownerId`), like the routes beside them. **No automated test over HTTP with a second user.**
- A rejected look is compared across the owner's workspaces: the query starts from the owner and is tested never to read another owner's rows (`update011.flow.test.ts`).
- No schema change and no migration in Update 011.
- The acceptance run's evidence in `docs/test-evidence/update-011-run/` was read before committing: it holds model answers, check results and test-database ids, and no key, password, token or cookie.

## Update 013: the manual workflow (24 Dec 2026)
- **Content Security Policy changed:** `frame-src` was `'none'` and is now `https://www.youtube-nocookie.com` only, so that a reference can be previewed in YouTube's cookie-less player. No script source was added; `frame-ancestors 'none'` is unchanged. Thumbnails come from `i.ytimg.com` under the existing `img-src https:`.
- New routes, all behind `apiUser()` and starting from the owner: `/api/create`, `/api/publish/rehearse` (both also check the workspace with `apiBrand`), `/api/campaigns/:id/cancel`, `/api/campaigns/items/:id/versions`, `/api/campaigns/items/:id/content`; `/api/campaigns/items/:id/rewrite` now takes the owner's note. Tested in `update013.flow.test.ts`: another owner cannot edit, restore, list versions of, or rehearse with a piece, cannot open another workspace's publish board, and cannot generate from another workspace's reference. **Not tested over HTTP with a second signed-in user.**
- A rehearsal creates no post and sends nothing (tested: the post count is unchanged).
- The owner's edited words pass the same schema and the same quality checks as a written piece; they are stored as a new version and the earlier one is kept.
- Eight MCP tools added inside the existing scopes (`research`, `preview`, `generate`); a key without a scope does not see its tools (tested). A rehearsal key still sends nothing.
- A pasted link is read through the existing reference code (public title and creator only). Nothing is downloaded.
- No schema change and no migration.

## Update 016: our own server (26 Dec 2026)
- Only the reverse proxy publishes ports (80, 443); site, jobs and video worker sit on private container networks, run without root (the proxy excepted), without Linux capabilities and with memory limits.
- Firewall denies incoming traffic except 22 (rate limited), 80 and 443, IPv4 and IPv6. fail2ban on SSH. Security updates install by themselves.
- Server secrets were generated on the server and never displayed. The database password reached the database only as a SCRAM verifier. The new sign-in `sm_vps` acts as `sm_app` and does not bypass row level security. `sm_app` itself was not changed.
- The visitor's address comes from the proxy, which overwrites `X-Forwarded-For`. Sign-in codes and tokens in addresses are removed from the proxy's log.
- Releases are fetched by the server over HTTPS and checked against SHA-256 sums. Whoever can push to `main` can deploy: protect the GitHub account with two-factor. Releases are not signed.
- 11 migrations applied after a backup and a tested restore: 63 tables, row level security on all, no grant to the platform's public roles.
- `POST /api/publish/hold`: switching the hold off needs a recent password.
- **Open:** SSH password sign-in stays on until an SSH key for `igerald-admin` works. The first root password was pasted into the assistant's chat during set-up and must be replaced. The connection to the database is encrypted but the certificate is not checked against Supabase's authority. No copy of the backups exists outside the server.

## Update 017: assistants connect by signing in (26 Dec 2026)
- New public addresses: `/.well-known/oauth-*`, `/connect`, `/api/connect/{register,token,revoke}`. Authorization code with PKCE S256 only, no client secrets, no implicit grant.
- A code can go only to Claude's and ChatGPT's published callback addresses or to a program on the owner's own computer (exact host and path; tested with look-alike addresses). A code works once for five minutes; a second use ends the key it gave.
- Keys live an hour. The renewal secret changes on every use; an old one that returns later than two minutes ends the connection. Only hashes are stored.
- Saying yes needs a full sign-in with the second factor and a recent password. `approve`, `schedule`, `publish` and live sending cannot be given this way.
- Handing in text: owner and workspace are checked on every task (tested with a second owner). The text is data: it passes the same schema and quality checks, and nothing in it is run.
- **To know:** a connected assistant reads the business knowledge of its workspace; that text then goes to Anthropic or OpenAI under the owner's own agreement with them.
- One additive migration, three tables, row level security on, no public grants.

## Update 017 and 017-B: trends, watching, TikTok sign-in (27 Dec 2026)
- New secrets, all encrypted in `SystemSetting` and never returned: `ai.key.gemini`, `viral.youtubeKey` (the older `youtube.apiKey` is read once more and removed at the next save), `tiktok.social.<workspace>`. Google keys travel in a header, not in an address.
- TikTok: authorization code with PKCE S256, public client, state for 15 minutes, once, and only for the person who started it. No publishing, upload or comment-management right is requested, and the code refuses every tool outside a fixed reading list.
- Text from videos, posts and TikTok answers is data: it is stored, shown as text and given to writers inside data marks.
- Every new query starts from owner and workspace (tested with a second owner). No migration and no new table.
- To know: on Gemini's free tier Google may use the texts sent to it. The settings screen says so.
- An assistant's sources: the app opens the public page itself (address guard, size cap, no private network) and looks for the figures. The page's text is only searched for numbers; it is not stored or shown.
- The password confirmation is now a window over the page; the request is sent again by itself and what was typed never leaves the page.
- Update 018: preview links (`/api/preview/<file>.<end>.<signature>`) play one finished file for an hour without a session; HMAC with a key derived from AUTH_SECRET, constant-time comparison, no-store, noindex; wrong, ended and archived-workspace links are refused (`update018.test.ts`).
- A LinkedIn account whose kind (page or person) cannot be checked is stored as "unknown" and receives nothing.

## Faceless videos from a watched reference (28 Dec 2026)
- New format `video_faceless`: footage beats with a `visual` per line, placed by `placeFootage` in mode `stock` (licensed libraries only, licence stored per clip; no unrelated fill: a missing picture holds the video).
- `watch.ts` asks Gemini for `observed.style`; older analyses without it stay valid (`styleOf` answers null). Style notes go to the writer as data and state that our version has no face.
- No new secret, table or route. Stock keys stay in encrypted `SystemSetting` (`stock.pexelsKey`, `stock.pixabayKey`). Tests: `update019.test.ts`.

