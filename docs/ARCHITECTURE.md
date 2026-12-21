# Architecture (summary)

Full diagrams: `/architecture` in the app and `docs/architecture/*.mmd` (generated from `packages/core/src/architecture/diagrams.ts`).

- **apps/web** — Next.js 16 (UI + `/api/*`), deployed on Vercel. `/api/jobs/tick` runs queue jobs (called every minute by Supabase pg_cron) and is the only function bundled with FFmpeg and the video fonts.
- **packages/core** — services: posts and queue, BrightBean, Content brain, **studio** (`studio.ts`: prompt tags → plan → variants → approval), **template engine** (`video-template.ts`), OpenRouter video (`video.ts`, `video-join.ts`).
- **packages/db** — Prisma/PostgreSQL (Supabase in production, Neon for previews). Tables added for this work: `VideoRender`, `VideoProject`, `VideoVariant` (RLS on, public roles revoked).
- **packages/media** — private storage (Supabase gateway / S3 / local), range-request playback.
- No Redis: the Postgres queue gives retries, backoff, dead-letter and recovery after restarts.

Long video work runs in queue jobs (one variant per job), never in a page request.
