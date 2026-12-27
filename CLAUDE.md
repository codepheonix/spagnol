# iGerald — persistent project rules

iGerald is an independent social media management and advertising product: one person, a company, or
an agency with many client companies. It is not branded for, or tied to, any customer. Customer names
must never appear in code, defaults, seed data, prompts or the default screens.
It uses each platform's official API. Not a clone of any other product's UI or server.

## Workspaces (tenancy)
- A workspace is a `Brand` row (`kind`: `personal` | `business` | `client`). The model keeps its name; the UI says "workspace" / "company".
- Services live in `packages/core/src/workspaces.ts` (`createWorkspace`, `listWorkspaces`, `listAllAccounts`). Cross-workspace screens (Overview, All accounts, Organizations) must go through them — they start from the owner and never return another owner's rows.
- A new installation has no workspace. Nothing is preselected, seeded or named for the user.
- Archiving (`archivedAt`) hides a workspace everywhere and deletes nothing; restoring is an explicit action on Organizations. Legacy customer workspaces stay archived until their owner restores them.
- Not built yet: organizations with several users, invitations, roles, approvals.

## Architecture (do not drift)
- pnpm monorepo. `apps/web` = Next.js 16 App Router (UI + `/api/*` routes). `apps/worker` = always-on job runner.
- `packages/db` Prisma/PostgreSQL schema. `packages/core` domain services + Postgres job queue. `packages/integrations` provider adapters.
  `packages/security` AES-256-GCM credential encryption, scrypt passwords, JWT sessions, OAuth/PKCE, webhook HMAC. `packages/media` storage drivers (local, supabase-edge, S3-compatible) + content sniffing. Browser-direct uploads via `/api/media/presign` → signed PUT → `/api/media/:id/finalize`.
- Queue: Postgres table `Job` claimed with `FOR UPDATE SKIP LOCKED`; retries with backoff + `Retry-After`; dead-letter; orphan-lock reaping.
  Production runs `apps/worker` as the `jobs` container on our own server (the only scheduler). `POST /api/jobs/tick` and Supabase's `sm-job-tick` (switched off, kept) are the way back to a serverless host; never run both. Time-bucketed jobs use `enqueue(..., { once: true })` so a minute tick cannot re-run them. Decision: no Redis — one fewer paid service, same guarantees at this scale.
- Adapter contract: `packages/integrations/src/contract.ts`. Two backends per provider: `native` (official APIs) and `zernio` (optional gateway, isolated in `src/zernio/`, replaceable, never silently mandatory).
- Every account/media/post/inbox/analytics/ads row is brand-scoped; every query goes through owner → brand checks (`getPost(userId, …)`, `apiBrand(user, …)`).

## Security rules
- Secrets only in `.env.local` / hosting env / encrypted `SystemSetting`. Never in source, logs, or the browser. The pino logger redacts token fields.
- Provider tokens are stored in `SocialAccountToken` encrypted with `TOKEN_ENCRYPTION_KEY`. Rotate by bumping `TOKEN_ENCRYPTION_KEY_VERSION`.
- OAuth: random `state` (single-use, 15 min), PKCE when supported, exact redirect URI, server-side exchange. The state binds the brand; when a sign-in grants several assets nothing is saved until the owner picks them on `/accounts/choose` (granted tokens wait encrypted in the state row). Reconnect only refreshes the same identity.
- Provider app credentials (Meta app id/secret) are entered at `/accounts/setup/meta`, verified with the provider, and stored encrypted in `SystemSetting app.<NAME>`; env vars of the same name are a fallback. Never returned to the browser.
- Webhooks: verify HMAC when a secret exists; dedupe on provider event id (`WebhookEvent` unique).
- Mutating `/api` calls require same-origin (`proxy.ts`, formerly middleware.ts) and a valid session.
- Database: row level security is ON for every table and the platform's public roles hold no privilege (`docs/security/README.md`). Every new table enables it in its own migration; `security.test.ts` fails otherwise. Migrations applied to Supabase by hand run as the admin role — check the grants afterwards.
- Sign-in attempts are counted in the database (`auth-throttle.ts`), never in server memory. The platform sign-in return must come from the signed-in user who started it. Webhooks without a configured secret are closed.
- Pages are served with a nonce-based Content Security Policy from `proxy.ts` (Next.js 16 name for middleware); inline scripts need the nonce (`x-nonce` request header). Do not add `unsafe-inline` or wildcard sources for scripts.
- Accounts: rules live in `packages/core/src/account-security.ts`. Pages call `requireUser()` and API routes `apiUser()`/`apiSession()`; both hold an account that owes a password change or two-factor set-up (only the account's own pages and routes pass `gate: false`). Key, credential and ad-activation routes use `apiUserRecentAuth()`/`hasRecentAuth`. A session of a two-factor account opens nothing until `/api/auth/mfa`. Never log a password, code, recovery code or reset link.
- Environments: every database carries `SystemSetting env.name`; `assertEnvironment()` (in `handle()` and the session read) refuses a deployment whose environment differs. Production secrets live only in `/opt/igerald-social/shared/app.env` on the server.
- A server address supplied by a user goes through `assertPublicHttpsUrl` (`packages/integrations/src/net.ts`) before any request; no redirects, capped response size.
- Progress and evidence: `docs/security/implementation-tracker.md` (update it in the same commit as the work) and `docs/test-evidence/`.
- Before a release: `pnpm test`, `pnpm audit --prod`, `node scripts/security-smoke.mjs <url>`. CI (`.github/workflows/security.yml`) runs the same plus a secret scan.

## Truthfulness rules (acceptance)
- No invented success: a target is `published` only after the provider returns a remote id (and, where the provider is async, after reconciliation).
- Never re-send blindly: after a timeout or an interrupted worker (`PublishAttempt` left `started`/`unknown`) the publish job first asks the provider (`adapter.findRecentPost`) whether the post exists. Networks with no lookup stop for the owner's review. One scheduling authority: this app's queue (provider-side scheduling is not used).
- A stand-in provider server proves our logic, not the provider's acceptance — it never earns `LIVE_VERIFIED`.
- Unsupported operations show capability states (`unsupported`, `needs_approval`, …), never silent no-ops or fake buttons.
- Analytics: absent metric = `null`/dash, never 0. Every metric carries its `source`.
- Ads: read-only by default; activation needs a fresh confirmation token minted by a user action; the write path stays disabled until read sync is LIVE_VERIFIED.
- Implementation status per provider lives in `docs/integrations/provider-capabilities.md`. `LIVE_VERIFIED` only with evidence in `docs/test-evidence/`.

## Continuous channel (Update 010)
- `packages/core/src/continuous.ts` (discovery providers, knowledge base, time-bucketed cycles), `editorial.ts` (the director's day and week, briefs, calendar), `autonomy.ts` (per-account publishing rule, rehearsal, learning, mission, test clock), `comparison.ts` (model experiments). Screen: `/continuous`.
- A provider says what it really answered on every run (`DiscoveryRun`). One that needs credentials or an approval finds nothing; nothing is put in its place. Never add a provider state that was not observed.
- A model never decides alone: it proposes, rules decide. A subject needs a discovered item behind it; a tutorial needs a recording that exists; a comparison needs measurements on file (`ModelExperiment`); two sources with one firm before a brief is "researched". No model name is written in code as newest or best.
- Statements about the law and business posts always wait for a person, in every publishing mode. An account's own rule (`PublishingPolicy`, default "approval") is checked as well as the Autopilot mode.
- The test clock (`SystemSetting test.clock`) and test figures are refused when `env.name` is `production`. Records written under it carry `simulated`; test figures carry `test` and change no setting.
- A test must never queue work for a workspace it did not create (`armContinuous(now, brandId)` in tests).

## Technical videos and the look of a video (Update 011)
- Technical scenes live in `packages/creative/scenes/tech.js`; their data rules in `src/presets.mjs` (`checkTech`) and `packages/core/src/technical.ts`. A scene draws only what its data states and carries an evidence label. Add a scene in all three places and in `TECH_SAMPLE`; the engine test films every scene.
- The answer shape sent to a model must be buildable by a local model server: no string limit over 240 characters, every scene's lengths and counts in the shape, small whole-number ranges as lists (`dataShape`).
- The finished video is measured by `packages/creative/python/look.py`. Its rules carry a version (`look-1`). Change a threshold only with a new version name, never during an acceptance run.
- A score is never approval. The eleven-part evaluation (`evaluation.ts`) says "not judged" where nothing judged; do not fill a part to make the table look complete.
- A discovery source's state on the Integrations page comes from `integrationState()` and its `DiscoveryRun` rows. "Verified with real data" needs a real run with results. Never write a state by hand.

## The manual workflow (Update 013)
- Four screens: `/discover`, `/create`, `/edit` (list) with `/autopilot/[id]` (one generation), `/publish`. Services in `packages/core/src/manual.ts`; components in `apps/web/src/components/Flow.tsx`. They are a thin layer over references (`viral.ts`), the campaign engine and posts: do not build a second engine beside them.
- The owner's choices (pieces, languages, format) go to `startCampaign` as a preset line-up; no model reads or changes them. `config.manual` marks such a campaign: a recording may be shown again and closeness to the owner's own earlier piece is a note.
- A reference is "footage analysed" only for a file the owner may use, "watched" only when Gemini watched the public YouTube video (Update 017), and otherwise "metadata only" (`referenceBasis`). Never write that a video was watched when it was not.
- Nothing is generated before the owner presses Use this video and Generate. A rehearsal creates and sends nothing.
- Changing a piece always keeps the present version (`replaceAnswer`, `rewriteItem`); restore never deletes.

## Outside assistants as writers (Update 017)
- `assistant-writer.ts` hands the engine's own questions (`AssistantTask`) to an assistant and takes its answers; `config.writer` marks such a run. The app never calls Claude or ChatGPT with a person's subscription: that is against their terms. The assistant comes to us (`/api/mcp`) or the owner copies and pastes.
- An assistant's text passes the same checks as any writer's. Do not add a shortcut. Its sources are opened by the app and every published figure must be found there (`source-check.ts`).
- `assistant-connect.ts` is the sign-in for assistants. Only the callback addresses in `assistantOf` may receive a code: add one only from the vendor's own documentation. A connection made by signing in is always a rehearsal and never holds approve, schedule or publish.

## Trends, watching and destinations (Update 017)
- `trendsearch.ts` asks every network separately. Never show one network's results for another; name every source on the hit. `capabilityBoard` says WORKING only for what is configured now.
- `watch.ts`: a video counts as watched only when Gemini answered with scene times that fit its length (`analysis.watched`). A failed attempt stores its reason and the reference stays metadata only. Claims from a video reach the writer marked as not verified.
- `gemini.ts`: the key is used only after the owner confirmed that its project has no billing; Google does not report that. No model name in code: the newest plain Flash model is read from Google.
- `tiktok-social.ts` calls only `TIKTOK_READ`. Its posting and comment tools stay unused, and their rights are not asked for.
- Figures an assistant found on the web are stored as "reported by …, not checked" (`saveFinding`) and get no score.
- LinkedIn: `brief.destination` is personal or company; `destinationRefused` guards every way to schedule. Add it to any new one.
- `freeModel` lists what may answer with a $0 limit. Add to it only what cannot be charged.

## Hosting (Update 016)
- Production is one server: `deploy/` holds the images, compose file, reverse proxy, scripts and timers; `docs/deploy/HOSTBRR-PRODUCTION.md` explains them. A push to `main` is a production deployment: checks, images, a GitHub release, then the server installs it by itself and goes back when it is not healthy.
- Images are built on GitHub, never on the server (4 GB of memory). Only `caddy` may publish ports: Docker bypasses the firewall.
- Migrations only add. `deploy.sh` stops at one that drops or deletes.
- Scripts remove files only below a path written out in full.
- `publishing.hold` (`queue.ts`) keeps every public job queued. A post more than six hours late waits for the owner (`LATE_MS`).
- New secrets are locked with key 2. Never add a different value as `TOKEN_ENCRYPTION_KEY` (key 1): it belongs to records saved before the move.

## Design system
- Tokens and components are in `apps/web/src/app/globals.css` (plain CSS, no utility framework): titanium + smoked glass, one ultraviolet signal colour, Bricolage Grotesque for display and Hanken Grotesk for UI (self-hosted via `@fontsource-variable`). Dark is the default; light is supported.
- Platform logos: Font Awesome brand glyphs through `lib/platforms.ts` and `PlatformMedal`. Never redraw, recolour inside, stretch or extrude a platform's mark — the 3D treatment belongs to the card and the disc around it. Add a platform by adding one entry to `PLATFORMS`.
- `built: false` platforms show "Not available yet" and no Connect button; selecting the card opens an explanation. Never ship a control that does nothing: every platform card opens its dialog, including when no workspace exists yet (the dialog creates the first one).
- Real 3D (three.js / React Three Fiber) is used once, for the Overview scene: lazy-loaded, capped pixel ratio, static under reduced motion, with a flat fallback and text links for the same destinations. Everything else is CSS 3D. Do not put WebGL on a page where it could delay a task.
- Every number on screen is read from records. Unknown is "—" or "Not checked yet", never 0 or an estimate.

## Commands
`pnpm infra:up` (Postgres + MinIO via Docker) · `pnpm db:migrate:dev` · `pnpm db:seed` · `pnpm dev` · `pnpm dev:worker` · `pnpm test` · `pnpm typecheck` · `pnpm smoke` (needs a running web with `TELEGRAM_API_BASE=http://127.0.0.1:8089`) · `pnpm backup`.

## Architecture diagrams (single source — keep in sync)
- The five diagrams live in `packages/core/src/architecture/diagrams.ts`. The `/architecture` page (React Flow) and `docs/architecture/*.mmd` are generated from it: run `pnpm diagrams` after editing; a test fails when the files are stale.
- Each node declares its `state` (implemented, partial, planned, optional, external, candidate). Planned/candidate nodes carry no probe and always show as Disabled. When a service interface changes, update its node in the same commit.
- Live status (`architecture/status.ts`) reads real records only — never add simulated or random health. Run traces (`architecture/runs.ts`) mark stages the system does not have as `skipped`.
- Unified-platform work happens on branch `unified-platform`; the audit and the open decisions are in `docs/audit/phase-0-audit.md`.
