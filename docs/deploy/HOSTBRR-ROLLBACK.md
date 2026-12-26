# Going back to the previous release

```
igerald rollback
```
Starts the release that ran before, waits until it is healthy, and keeps the newer one from being installed again.
The database is not changed: migrations only add, so the earlier release works with it. Media is not touched.

- Automatic: a release that does not become healthy within four minutes is replaced by the previous one by itself.
- To allow a skipped commit again, remove its line from `/opt/igerald-social/shared/skip`.
- Data problem rather than a code problem: `HOSTBRR-BACKUP-RESTORE.md`.
- Back to a serverless host (last resort): stop the server's `jobs` first, then switch Supabase's `sm-job-tick` on
  (`supabase/scheduler.sql`). Two schedulers must never run together. The Vercel project still exists and is not used.
