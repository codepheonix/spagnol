# Update 011 §12: the production outage, hosting choices and the launch checklist

Prepared 23 December 2026. **Read-only investigation. Nothing was bought, upgraded, deployed, merged or changed
in production.** This adds to `UPDATE-010-DEPLOY.md` and `UPDATE-009-DEPLOY.md`.

## 1. The outage: what was observed

| Observation | How it was observed (23 Dec 2026, about 16:30 UTC) |
|---|---|
| Both production addresses answer **402 "Payment required", `x-vercel-error: DEPLOYMENT_DISABLED`** | A plain request to `/api/health` on each address |
| The Vercel team that owns the project is on the **Hobby** plan | Vercel's team record |
| The project is marked **not live** | Vercel's project record (`live: false`) |
| **Every other project checked in the same team answers the same 402** (4 of 4 checked) | A plain request to each project's address |
| The newest production deployment is still `a20bc3c` of 19 Dec, state **Ready** | Vercel's deployment list |
| **No deployment has been created since 22 Dec 00:33 UTC**, although more than twenty commits were pushed to the branch on 22 and 23 Dec | Deployment list against the Git history |
| Vercel's billing records for the team could not be read ("costs not found") | Vercel's billing endpoint |

**Conclusion supported by the observations:** nothing is broken in iGerald's code or in its deployment. Vercel has
disabled the whole account (team), not this project, and has also stopped building new commits.

**What could not be observed:** which usage figure was exceeded and which of the team's 25 projects caused it.
Vercel does not expose the Hobby usage figures to the tools available here; they are on the Usage page of the
dashboard. Vercel's own documentation for this error says to check which usage limit was exceeded; Vercel staff
state that a Hobby account paused for exceeding its limits is not un-paused automatically: usage in the rolling
30 days must fall back under the limit, and then support must be asked to un-pause.

**Suspected, not observed:** the cause is the team's total usage, to which iGerald contributes a request every
minute from the database timer (about 43,000 a month) plus its builds; several other projects in the team look
like always-on data feeds by their names. Only the Usage page can confirm this.

**Consequence to know:** while the account is disabled, the minute timer's calls are refused too, so **nothing
scheduled in production is being published** and no reply or sync job runs.

## 2. What needs the Founder, exactly

1. Open vercel.com → team "elva's projects" → **Usage**. Note which line is over 100% and which project is at
   the top of it. Check the mailbox of the Vercel account for a message about the pause.
2. Decide one of:
   - **Free route.** Stop whatever project caused the usage, wait until the rolling 30 days are back under the
     limit, then ask Vercel support (vercel.com/help) to un-pause. No cost; the date is not in your hands.
   - **Paid route.** Upgrade the team to Pro (20 US dollars a month, with 20 dollars of usage included, as read
     on Vercel's price page on 23 Dec). One user report says a block did not lift by itself after starting a Pro
     trial and support still had to act. **This is a purchase: it is yours to make, and was not made.**
   - **Move iGerald away** from the shared account (section 3), so that another project can never switch it off.
3. Know that Vercel's Hobby plan is, as far as I know, for personal non-commercial use. A product sold to
   customers needs Pro or another host in any case. Check Vercel's fair-use page before deciding.

No other step needs you for the outage itself.

## 3. Hosting and rendering: sized on what was measured

Measured in this project (2 CPU cores, no graphics card, 6 GB memory limit):

| Work | Measured |
|---|---|
| One technical video, 57 s | rendered in about 2.5 minutes |
| One recorded lesson, 91 s | rendered in about 4 minutes; the longest so far about 7 |
| Peak memory of a render | not measured separately; it completed inside the 6 GB limit |
| Text (director, writer, reviewer) on a local 8B model | 22 to 50 minutes per step: unusable in production, which is why a cloud model is assumed |

At the channel's default of two publication times a day in two languages, that is up to 120 videos a month:
about 10 hours of 2-core rendering a month. **This is an occasional job, not a server that must stay on.**

| Option | Price as read 23 Dec 2026 | Fits the measured work? | Notes |
|---|---|---|---|
| Render inside a Vercel function | included in the plan | **No**, as built | The project's functions stop at 300 s; a long lesson takes up to 7 minutes, and the worker needs a browser, FFmpeg and Python together |
| A job runner that starts on demand and stops (Google Cloud Run jobs) | 180,000 vCPU-seconds and 360,000 GiB-seconds free each month; then $0.000018 per vCPU-second and $0.000002 per GiB-second | **Yes** | 120 videos × 5 min × 2 vCPU = 72,000 vCPU-seconds: inside the free amount. Beyond it, about 1.3 cents a video. Needs the worker packed as a container (not done) and a Google billing account |
| A small always-on server (Hetzner CX23: 2 vCPU, 4 GB) | about €5.49 a month plus €0.50 for an address, before VAT (price trackers, Dec 2026; some report it out of stock) | **Probably**: 4 GB is under the 6 GB the test machine had | Simplest to run: `pnpm dev:worker` as a service. Memory must be measured first |
| The same with 8 GB | roughly twice that | **Yes** | Safe choice if memory is the worry |
| A dedicated $20–50 worker | — | More than the work needs | Only justified by many workspaces or a local model |
| GitHub's build minutes as a render farm | free for a public repository | **Not suitable** | As far as I know GitHub's terms limit Actions to work on the repository itself, and a public repository would expose customers' videos in logs |

**Recommendation to decide on, not a decision:** a start-on-demand job runner (about $0 at this volume) or a
€6–12 small server. A $20–50 worker is not required by the measured workload.

## 4. Estimated monthly operating cost at launch (one workspace, 120 videos)

Estimates from public prices read on 23 December 2026. Nothing was bought. A real month will replace them.

| Item | Estimate |
|---|---|
| Web hosting | $20 (Vercel Pro), or the price of another host |
| Database | as today |
| Render worker | $0 to about $13 |
| Text model through an API | under $1 with a small model at $0.165 per million tokens (assumes about 20,000 tokens a piece: an assumption, not a measurement); a larger model costs more, and the app shows the estimate before each call |
| Video storage | about 3 GB a month added, at the storage plan's rate |
| Discovery sources | $0 (YouTube's free quota covers the app's 1,600 units a day) |

## 5. Deployment checklist (nothing run)

Before:
1. Vercel account restored or the app moved (section 2). Without this nothing below can start.
2. `pnpm test`, `pnpm audit --prod`, `node scripts/security-smoke.mjs <preview url>` on the commit to release.
3. `pnpm backup` of production; keep the file.
4. Environment: no new variable is required by Update 011. Optional: `GITHUB_TOKEN`, `YOUTUBE_API_KEY`
   (or enter both on the Integrations page). Production secrets stay on Vercel's Production target only.

Database (11 migrations wait; production has 9 of the repository's 20):
5. Apply the eleven migrations in order with `prisma migrate deploy` against production. All eleven only add
   tables and columns; `main` keeps working with them. Update 011 adds **no** migration.
6. Check row-level security and grants on the 25 new tables (`docs/security/README.md`): a hand-applied
   migration runs as the admin role.

Code:
7. Merge the branch into `main` (your decision), let Vercel build, open `/health`.
8. Start the render worker with its token. Render one preview and read its measurements.

After:
9. Connected account health: open Social connections; every account must show its last successful check.
   Today no account is connected in the test environment, and production's accounts have not been re-checked
   since the outage began.
10. Publishing permission: every account starts in "approval for every publication". Leave it there.
11. **Emergency stop**: on Autopilot press Stop everything; confirm that running campaigns stop and scheduled
    Autopilot pieces are withdrawn. The stop is covered by an automated test (`campaign.test.ts`); it has not been
    pressed in production.
12. Cloud models: enter a key, tick the provider, set monthly, daily and per-piece limits, press Test on each job.

## 6. Rollback

- Code: in Vercel, promote the previous production deployment (`a20bc3c`, marked as a rollback candidate).
- Database: no rollback needed, because the migrations only add. If one fails half-way, restore the backup of step 3.
- Worker: stop the service. Queued jobs wait; nothing is published by the worker.

## 7. First publication procedure (supervised, one network at a time)

1. Choose one account. Keep its rule on "approval for every publication".
2. Approve one piece yourself after watching it. Schedule it a few minutes ahead.
3. Watch the piece's state: it becomes "published" only when the network returns its post id. Open the post.
4. If the state stays "unknown", do not press again: the app asks the network whether the post exists first.
5. Only after a clean first post on a network may that account's rule be relaxed, and never for legal or
   business claims, which always wait for a person.

## 8. What stays blocked until the Founder acts

| Blocker | Whose action |
|---|---|
| Vercel account disabled | Founder (section 2) |
| No cloud model key and no approved budget | Founder |
| No render worker in production | Founder's choice of option (section 3), then set-up |
| No social account connected for the channel | Founder signs in on each network |
| YouTube key, optional GitHub token | Founder (Integrations page, 3 to 10 minutes) |
| Instagram hashtag search | Founder applies to Meta's App Review |
| Reddit | Founder asks Reddit for an agreement |
| Merge to `main`, production migration, first publication | Founder's written go-ahead |
