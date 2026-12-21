# Social integrations

Primary connector: **BrightBean Platform** (OAuth + MCP), four accounts connected live (Instagram, LinkedIn personal,
YouTube, TikTok). Full capability table and limits: `docs/integrations/provider-capabilities.md`.

| Capability | BrightBean | Notes |
|---|---|---|
| Account listing | Yes | Synchronize accounts |
| Media upload (video) | Yes | Presigned upload in 64 MiB parts |
| Publish now / scheduled | Yes | Scheduling authority is iGerald's own queue (pg_cron every minute) |
| Publication status | Yes | Reconciled before any re-send |
| Analytics | Yes | Source "brightbean" on every metric |
| Comments, DMs | **No** | Needs native Meta connection (Facebook Page) |
| Webhooks | No | Polling instead |
| Token renewal | Yes | Serialized (fixed 19 Dec: renewal no longer stalls with one DB connection) |

Provider abstraction: `packages/integrations/src/contract.ts` (native, zernio, brightbean backends).
