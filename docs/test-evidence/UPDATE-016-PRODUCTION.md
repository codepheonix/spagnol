# Update 016: evidence from production, 26 Dec 2026

Server 5.175.233.238 (2 cores, 3.8 GB usable memory, 29 GB disk), Ubuntu 24.04.5. Times are UTC.

| Check | Result | How |
|---|---|---|
| Public address over HTTPS | pass | `/api/health` answers `ok`, database `ok`, environment `production`; certificate valid 89 days |
| Automatic deployment | pass | push to `main` (`8b8f092`), GitHub run 51991679170 green, server installed it by itself |
| Security smoke test on the live site | pass | same run, job "The live site, seen from outside" |
| Internal ports from outside | pass | 111, 2019, 2375, 2376, 3000, 5432, 5433, 6379, 6543, 8080, 9000 do not answer |
| Backup, and restore into a throw-away database | pass | 38 tables, 1,855 records, equal to production, before any change |
| Migrations | pass | 11 applied, 20 of 20 finished; 63 tables, row level security on all, no public grants |
| Records after the move | pass | 2 users, 3 workspaces, 5 posts, 4 social accounts: same as before |
| One scheduler | pass | server ran at 18:56:59; Supabase `sm-job-tick` switched off |
| Rollback and forward again | pass | `6877de6` and back to `8b8f092`, both healthy |
| Restart of the server | pass | all four services healthy within 95 seconds, records and publishing hold unchanged |
| Video worker | online | last seen 18:57:02 |
| Trial video on the server | made, not approved | 33.4 s, 1080×1920, H.264 + AAC, −14.5 LUFS, 6 min 39 s (a deployment ran at the same time). The app's own quality check did not pass it: sample storyboard, worst narration word error 0.2 |
| External publications | none | 2 publish attempts in all, the last on 22 Dec; 2 late posts still queued under the hold |

In the rehearsal with a copy of local test data (not production): sign-in with a recovery code without the old key, every main
screen on desktop and phone width, a video through the full queue (21.6 s in 297 s, peak memory 1.4 GB).

## Not proven yet
- The signed-in journey on the live site (Discover, Generate, Edit, Publish, rehearsal): needs the owner's sign-in.
- The four social accounts: they show `error` until BrightBean is connected again, because its saved key belongs to Vercel.
- SSH with a key; a copy of the backups outside the server; an outside alarm when the whole server is down.
- Twice in 56 page loads the browser reported that it redrew a page (React 418). Not reproduced in 30 more loads.
