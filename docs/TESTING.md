# Testing

| Layer | Command | What it covers |
|---|---|---|
| Unit + database | `pnpm test` | 197 tests: security, integrations (stand-in providers), core services incl. studio (real FFmpeg renders), video (stand-in OpenRouter) |
| One-connection run | `DATABASE_URL="…&connection_limit=1" pnpm --filter @sm/core test` | Same as production's pool; catches nested-query deadlocks (also in CI) |
| End-to-end | `cd apps/web && pnpm exec playwright test` | 67 tests, desktop + phone: every page, sign-in with 2FA, studio, Approval Centre (video plays at 1080×1920, approve → scheduled) |
| Live / preview | `E2E_BASE_URL=… pnpm exec playwright test` | Same suite against a deployment (seed-only tests skip) |
| Security smoke | `node scripts/security-smoke.mjs <url>` | 51 checks |
| Video files | FFprobe (`ffprobe-static`) | Resolution, duration, streams, size — see `docs/test-evidence/` |

Stand-in providers prove our logic, never a provider's acceptance.
