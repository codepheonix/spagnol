# Deployment and rollback checklist: `feature/ai-content-growth-engine` → production

Prepared 23 December 2026. **Nothing here has been run.** No merge, no deployment and no production change
is made until the Founder says so in writing. Each line says who does it and how to see that it worked.

## State today

| | Production | Branch |
|---|---|---|
| Code | `main` a20bc3c | this branch, 18 migrations |
| Site | **switched off by Vercel** ("Payment required – DEPLOYMENT_DISABLED") since about 22 Dec 23:45 UTC | not deployed |
| Database migrations | 9 applied (to `20261219020000_video_render`) | 9 more, listed below |
| Tables | 38, row level security on for all | 16 new tables, all with row level security and no public privileges |
| Minute timer (`sm-job-tick`, pg_cron) | firing; the site answers 402 | unchanged |
| Connected accounts | LinkedIn, Instagram, TikTok, YouTube, all through BrightBean | — |
| Really published | 2 LinkedIn text posts | — |
| Queue | 2 LinkedIn posts scheduled 23 Dec 13:00 and 15:00 UTC; 1 research job dead since 19 Dec | — |
| Hosting variables (production) | 12, names only read | no new variable is required |

## Migrations waiting, in order

1. `20261221220000_video_studio`
2. `20261222010000_viral_intelligence`
3. `20261222120000_footage_and_generation`
4. `20261222180000_ai_brain`
5. `20261222210000_discovery`
6. `20261222220000_ai_usage`
7. `20261222230000_creative_brief`
8. `20261223100000_footage_steps` (one new column)
9. `20261223110000_api_tokens` (keys for assistants and their call record)

All nine only **add** tables, columns and indexes. None drops, renames or rewrites existing data, so the code
on `main` keeps working with the new schema: the database can be migrated first and the code can be rolled
back without touching the database.

## Before

- [ ] Vercel account in order and the current site answering again (Founder).
- [ ] Founder's written authorisation naming this branch and commit.
- [ ] `pnpm test`, `pnpm typecheck`, `pnpm audit --prod`, `next build` green on the commit to deploy (developer; results in `docs/test-evidence/2026-12-23-update-009.md`).
- [ ] Backup of production: `pnpm backup` with the production `DIRECT_URL`, file kept outside the repository; note its size and time (developer, with the Founder's go-ahead to read production).
- [ ] The two scheduled LinkedIn posts: let them go out first, or accept that they go out during the window.
- [ ] Pause the minute timer for the window: `select cron.unschedule('sm-job-tick');` (developer). See it stop in `cron.job`.

## Deploy

- [ ] Apply the nine migrations with `prisma migrate deploy` against production `DIRECT_URL` (developer).
      Check: `_prisma_migrations` shows 18 finished rows; `select count(*) from pg_tables where schemaname='public' and not rowsecurity` is 0; `anon` and `authenticated` hold no privilege on the new tables (`docs/security/README.md` has the query).
- [ ] Merge the branch into `main` (developer, after authorisation). Vercel builds production from `main`.
- [ ] Check the build is READY and `GET /api/health` answers with the new commit.
- [ ] `node scripts/security-smoke.mjs https://<production address>` passes.
- [ ] Sign in, open Overview, AI Brain, Autopilot, Footage, Approval Centre, Settings → Claude and other assistants. No workspace is preselected for a new owner; the existing workspaces are as they were.
- [ ] Put the timer back: run `supabase/scheduler.sql` (developer). Check `jobs.lastTick` moves within two minutes.
- [ ] Leave Autopilot in **approval** mode with the monthly limit at 0. Create no live key.

## Rollback

Code only (fast, the usual case):
- [ ] In Vercel, promote the previous production deployment (`main` a20bc3c). The new tables stay and are ignored.
- [ ] Check `GET /api/health` shows a20bc3c and the timer still moves `jobs.lastTick`.

Database (only if a migration itself failed half-way; none of them touches existing data):
- [ ] Stop the timer. Restore the backup taken above into a **new** database, check it, then point `DATABASE_URL`/`DIRECT_URL` at it. Never restore over the live database in place.
- [ ] Or remove only what was added: each migration's tables can be dropped in reverse order; the statements are the migration files read backwards. Remove the matching rows from `_prisma_migrations`.

## After a deployment, still off until decided

| Thing | State after deploying | To turn on |
|---|---|---|
| Publishing images and videos | never proven live | `docs/LIVE-PUBLISHING.md`, step 5 |
| Making videos in production | no worker exists there | rent one always-on worker (spending decision) |
| Paid AI models | limit 0 | Autopilot → Models, set a limit |
| Full Autopilot | off | Autopilot, with a recent password |
| Assistant keys | none exist | Settings → Claude and other assistants |
| Legal content | always needs a person | cannot be turned off |

## Known blockers for a launch decision

1. The Vercel account: production is switched off.
2. No machine to make videos in production.
3. Image and video publishing has never run against the real networks.
4. Lessons were written by a small model on a test machine; a production model and its cost are not chosen.
5. Metrics are not collected for campaign pieces.
6. One owner per installation: no teams, roles or invitations.
