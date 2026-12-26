# Update 016 status: 26 Dec 2026

**Live:** https://social.igerald.it, commit `8b8f092`, on the HostBrr server. Nothing at runtime depends on Vercel.
The Vercel project still exists and is not used; its environment holds the old encryption key, unreadable to everyone.

## Done
Server secured and prepared · app, scheduler, video worker and HTTPS running · database moved forward with every record kept ·
automatic deployment, rollback, backup, restore test and restart proven (`docs/test-evidence/UPDATE-016-PRODUCTION.md`).

## Waiting for the owner
1. Sign in with a recovery code, then set up two-factor again.
2. Connect BrightBean once more; enter the AI keys again (OpenRouter, Gemini, Claude) in Settings.
3. Decide about the two late posts of 23 December, then allow publishing on the Publish screen.
4. Replace the server's root password (it was pasted into a chat).
5. Keep `backup.key` and `app.env` outside the server and choose a place for backup copies.

## Costs
Server about €50 a year (owner's figure). Supabase, GitHub and the certificate: no charge at present. No purchase was made.

## Known limits
One video at a time, roughly 12 minutes per minute of video. 30 GB of disk: a warning comes at 85%.
