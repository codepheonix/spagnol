# Update 010: infrastructure, cost, credentials, deployment and rollback

Prepared 23 December 2026. **Nothing here has been run against production.** No merge, no deployment, no
production change and no purchase is made until the Founder says so in writing. This adds to
`UPDATE-009-DEPLOY.md`, which still holds for everything not repeated here.

## What changes for production

| | Before Update 010 | With Update 010 |
|---|---|---|
| Migrations waiting | 9 | **11**: the nine listed in the Update 009 checklist, then `20261223120000_continuous` and `20261223130000_editorial_run` |
| New tables | 16 | **25**: plus `DiscoveryRun`, `TechSubject`, `TechFact`, `EditorialBrief`, `CalendarEntry`, `PerformanceReview`, `PublishingPolicy`, `EditorialRun`, `ModelExperiment`. All with row level security on and no privilege for `anon` and `authenticated` |
| Jobs on the minute timer | publishing, sync, weekly Autopilot | plus discovery every 3 and 6 hours, the director once a day, the review once a week. All use the existing timer (`sm-job-tick`); no new scheduler is needed |
| Hosting variables | 12 | none new. Optional: `YOUTUBE_API_KEY` (or enter the key on the Continuous channel screen) |
| Default after deploy | — | continuous operation **off** for every workspace until its owner writes a mission. Every account in "approval for every publication". The test clock and test figures are refused in production |

Both new migrations only add tables and columns. `main` keeps working with them, so the database can be
migrated first and the code rolled back without touching the database.

## Cloud infrastructure required

Nothing here depends on a personal computer. The run in `docs/test-evidence/2026-12-23-update-010.md` used a
local model only because no cloud model key exists; it is the slowest possible arrangement.

| Part | What it does | Needed for | State |
|---|---|---|---|
| Web app and API (Vercel) | Screens, routes, the job tick | everything | **Switched off by Vercel** since 22 Dec ("Payment required"). Must be put right first |
| Database (Supabase) | Data, the minute timer | everything | Running |
| A model through an API | The director, the planner, the writer, the second reader | every text | **No key exists.** Any provider already supported (OpenRouter, Mistral, OpenAI, Anthropic, Google) with a monthly limit set in Autopilot |
| An always-on worker (a small cloud server or container) | Renders videos (browser, voice, subtitles); connects out with its token | videos | **Does not exist in production.** 4 CPU cores and 8 GB of memory are enough: one 90-second video took about 7 minutes on 2 cores |
| File storage | The videos | videos | The existing storage driver |

A local model on the worker stays possible and optional. On the 2-core test machine the director's day took
22 to 32 minutes and a two-language tutorial about 50 minutes of model time; a cloud model does the same in seconds.

## Estimated monthly operating cost

These are estimates from public prices read on 23 December 2026 and from what this run measured. Nothing was bought.

| Item | Basis | Estimate a month |
|---|---|---|
| Vercel Pro | $20 platform fee, which includes $20 of usage (vercel.com/docs/plans/pro-plan) | **$20**, more only if usage passes the included credit. The minute tick is 43,200 calls a month, inside the 1,000,000 included invocations |
| Supabase | The current plan | unchanged (not read in this work) |
| Render worker | A shared 4-core, 8 GB cloud server. Published prices for that size ranged from about $14 to $51 a month depending on provider and date; Hetzner raised its prices twice in 2026 | **about $20 to $50** |
| Model through an API | Measured here: the director's day read about 3,100 tokens and wrote about 1,400; one two-language tutorial read about 16,000 and wrote about 2,300. At the calendar's default of 11 pieces a week that is about 1.0 million tokens a month | **under $1** with a small open-weight model (Ministral 3 8B was listed at $0.165 per million tokens on OpenRouter, Europe); **about $5 to $30** with a larger model at $1 to $10 per million. Set the monthly limit accordingly |
| YouTube Data API | Free quota of 10,000 units a day; four searches every 6 hours use 1,600 | **$0** |
| Voice | Kokoro on the worker | $0 |
| Reddit, Instagram, TikTok discovery | Not connected | $0 until an agreement exists; Reddit publishes no price for commercial use |
| **Total, without Supabase** | | **about $45 to $100 a month** |

Not included: AI video generation and stock footage (both stay off; each needs its own approval and limit).

## Credentials and approvals still missing

| What | Who | Why | Cost |
|---|---|---|---|
| Vercel account put right | Founder | Production is switched off | the Pro fee |
| A model API key with a monthly limit | Founder | Without it nothing is written in production | usage |
| Authorisation to rent the render worker | Founder | Videos | see above |
| YouTube Data API key | Founder (Google Cloud, free) | YouTube discovery | $0 |
| GitHub personal token (read-only, no scopes) | Founder | Makes release discovery dependable (60 → 5,000 requests an hour) | $0 |
| Reddit application approval, and a commercial agreement | Founder with Reddit | Reddit discovery | not published |
| Meta App Review: Instagram Public Content Access | Founder with Meta | Instagram hashtag discovery; approval uncertain for this use | $0 |
| TikTok for Business developer app approval | Founder with TikTok | TikTok trending discovery | $0 |
| One supervised first publish per network and format | Founder | Only LinkedIn text is proven live | — |

## Deploy (after the Update 009 steps, same window)

- [ ] `prisma migrate deploy` now applies **eleven** migrations. Check: `_prisma_migrations` shows 20 finished rows; no public table without row level security; `anon` and `authenticated` hold nothing on the nine new tables.
- [ ] After the build is READY: open **Continuous channel**. It must show "Off", no provider run, an empty calendar, and no test clock section.
- [ ] Open "How far each account may go": every account must read "Approval for every publication", not paused.
- [ ] Leave continuous operation off. Turning it on is the Founder's launch decision: write the mission on that screen.
- [ ] First week after launch: keep every account on "approval"; read "What ran on its own" daily; raise an account's mode only after a supervised publish on that network.

## Rollback

- Code only: promote the previous production deployment. The new tables stay and are ignored by `main`.
- To stop the continuous channel without a rollback: switch it off on its screen (per workspace), or "Stop everything" in Autopilot. Queued discovery and director jobs then end as "skipped".
- To remove the new tables (only if asked; data in them is lost): drop the nine tables named above in one transaction, then delete the two rows from `_prisma_migrations`. Take a backup first.
