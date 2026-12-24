# Update 013 §10: deployment — what was found and the route that costs nothing

24 December 2026. **The application is not hosted yet.** Nothing was bought, and production was not changed.
This adds to `UPDATE-011-PRODUCTION.md`, whose checklist, rollback and first-publication procedure still apply.

## 1. Vercel

| Checked | Result |
|---|---|
| `igerald-social-manager.vercel.app/api/health`, 24 Dec 12:22 UTC | 402, `DEPLOYMENT_DISABLED`: unchanged since 23 Dec |
| Can it be restored without spending? | **Not known.** Vercel offers an operation that resumes a paused project. I tried to call it for this one project. The safety check of the assistant session refused the call before it reached Vercel, so it was not made, and I did not look for another way to make it. |
| What only the Founder can do | Either approve that one call when asked, or press it himself: Vercel → project `spagnol-social-manager` → Settings → resume the project. If Vercel answers that a usage limit or a payment is the reason, its message says which one; that message is the missing fact. |

If the project resumes, the route in section 4 can be run the same day at no cost.

## 2. Cloudflare

| Checked | Result |
|---|---|
| Account, quotas | **Could not be inspected.** No Cloudflare connection exists in this session. A Cloudflare connector is listed in the directory and is not connected. |
| Workers Free plan, from Cloudflare's own limits page | 10 ms of CPU per request, 100,000 requests a day, 5 Cron Triggers |
| Does the app fit the free plan? | **No.** Signing in hashes a password with scrypt and every page is rendered on the server; both need far more than 10 ms of CPU. The limit is per request and cannot be worked around. |
| Workers Paid plan | CPU up to 5 minutes per request. It is a purchase, so it was not made. |
| Work a move would need, even on the paid plan | The Next.js adapter for Workers; the database client changed to a driver that runs on Workers; media storage pointed at R2 (the S3 driver exists); the minute timer moved to a Cron Trigger; rendering kept elsewhere. None of it is done or tested. Estimated at days, not hours, with a risk of regressions in a working app. |

**Conclusion:** Cloudflare is not a free route for this application, and it is not the short one.

## 3. Other free capacity already authorised

- **Supabase** (the production database): stays as it is. Its timer already calls the app every minute.
- **Rendering:** `packages/creative/Dockerfile` builds the video worker. It only calls out to the app with its own token, so it can run on any machine that runs containers. A free container host can hold it; it holds no database password. It can be started only after the app has an address.

## 4. The route once Vercel answers (no purchase)

Everything here is authorised by Update 013 and is non-destructive. Nothing in it deletes the Vercel project, a
connected account or a row.

1. Confirm `/api/health` answers 200 on the present deployment (`a20bc3c`).
2. Back up production: schema and data of the application tables exported and kept outside the database.
3. Apply the 11 waiting migrations in order (all only add tables and columns; Update 013 adds none). Check row-level security and grants on the new tables.
4. Verify on a preview deployment of the branch, against the production database: sign-in, that a second account sees nothing of the first, that every connected social account still shows its last check.
5. Merge the branch into `main`; Vercel builds and promotes.
6. Smoke tests on the hosted address: sign in, Discover (paste a link), AI Content Studio opens with the reference, Edit lists what exists, Publish shows the connected accounts, a rehearsal sends nothing, `/api/health`, `node scripts/security-smoke.mjs`.
7. Rollback if anything fails: promote `a20bc3c` again in Vercel. The database needs no rollback because the migrations only add.

## 5. What will work on the first hosted day, and what will not

| | State on day one |
|---|---|
| Discover: paste a link | Works with no key |
| Discover: search YouTube | Needs the free YouTube key (10 minutes) |
| Generate: scripts, posts, carousels | Needs a model key in AI settings (OpenRouter or Claude) with a spending limit |
| Generate: videos | Needs a video worker online. Until then scripts are written and the videos wait; the screen says so |
| Edit | Works |
| Publish | Works for the accounts already connected; the first real post is the Founder's to press |
| MCP | Works: create a key in Settings → Assistant keys |

## 6. Additional cost of this update

None. No plan, key, domain or service was bought.
