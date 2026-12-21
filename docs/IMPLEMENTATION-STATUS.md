# Implementation status — AI content & growth engine

Source of truth for the master prompt (v1.0). States: **Done** (built and tested), **Partial**, **Not started**.
"Tested" means automated tests; LIVE_VERIFIED needs evidence in `docs/test-evidence/`.

| Phase | Item | State | Notes |
|---|---|---|---|
| 0 | Repository inspection, baseline, branch | Done | Baseline 190 unit tests + 61 e2e green on `feature/ai-content-growth-engine` |
| 0 | Open-source review | Done | `docs/OPEN-SOURCE-LICENSES.md` |
| 1 | AI provider management (multi-provider, budgets, fallback, per-task) | Partial | One AI-drafts provider (Claude, OpenRouter, OpenAI-compatible incl. Ollama/LM Studio) + separate OpenRouter video key. No budgets, priority or fallback yet |
| 1 | Business intelligence / brand knowledge base | Not started | Studio uses workspace name + website |
| 2 | Template video engine (Mode A) | **Done** | `docs/VIDEO-ENGINE.md`; FFprobe-checked evidence |
| 2 | Generative video (Mode B) | Partial | OpenRouter clips per idea; not live-verified |
| 3 | Approval Centre + Media library | **Done (first slice)** | Preview, captions edit, accounts, time, approve/reject/render again, download MP4/thumbnail |
| 4 | Approved → automatic publishing | **Done (scheduling)** | Approval creates scheduled posts; the existing queue publishes through BrightBean at that time |
| 5 | Trend discovery and campaign planning | Partial | Content brain (weekly research with sources); no campaign calendar generator |
| 6 | Repurposing engine | Not started | |
| 7 | Performance analytics and learning loop | Partial | BrightBean analytics read; no recommendations from results yet |
| 8 | Inbox and reply automation | Partial | Comment→DM rule engine exists for native Meta only; BrightBean cannot read comments/DMs |
| 9 | Local generative video, MCP | Not started | |
| 10 | Production readiness | Ongoing | Security tracker, CI, e2e |
| — | Automation modes (manual / approval-then-autopublish / full) + emergency stop | Partial | Approval-then-autopublish is how the studio works; no full-automation mode or global stop yet |
| — | Prompt tags | Done | `@language @duration @format @variants @platform @style @goal @audience @voice` |
| — | Saved prompt templates | Not started | |
