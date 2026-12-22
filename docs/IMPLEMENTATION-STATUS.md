# Implementation status — AI content & growth engine

Source of truth for the master prompt (v1.0). States: **Done** (built and tested), **Partial**, **Not started**.
"Tested" means automated tests; LIVE_VERIFIED needs evidence in `docs/test-evidence/`.

| Phase | Item | State | Notes |
|---|---|---|---|
| 0 | Repository inspection, baseline, branch | Done | Baseline 190 unit tests + 61 e2e green on `feature/ai-content-growth-engine` |
| 0 | Open-source review | Done | `docs/OPEN-SOURCE-LICENSES.md` |
| 1 | AI provider management (multi-provider, budgets, fallback, per-task) | Partial | One AI-drafts provider (Claude, OpenRouter, OpenAI-compatible incl. Ollama/LM Studio) + separate OpenRouter video key. No budgets, priority or fallback yet |
| 1 | Business intelligence / brand knowledge base | Not started | Studio uses workspace name + website |
| 2 | Template video engine (fallback only since Update 002) | **Done** | `docs/VIDEO-ENGINE.md`; FFprobe-checked evidence |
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

## Update 002 — Viral Content Intelligence and Video Recreation

| Item | State | Notes |
|---|---|---|
| Moving-scenes engine as the default; text template as a choice | **Done** | `packages/creative`; see `VIDEO-ENGINE.md` for what the scenes are and are not |
| Natural Italian narration, subtitles from real word times, music, effects, ducking | **Done** | Kokoro; Piper and Chatterbox evaluated (below) |
| Reference by link or authorised file | **Done** | Links keep public details only |
| Analysis of the actual video, measurements apart from interpretations | **Done** | Scene detection tested against known cut times |
| Create my version, three variants, compare | **Done** | Structure only is passed on |
| YouTube discovery (official API) | Partial | Built and tested with a stand-in; **no real call made**, it needs the owner's free key |
| TikTok, Instagram discovery | Not built | Official routes exist with limits (corrected 22 Dec 2026, see docs/research/discovery-providers.md); each needs an app the platform approves |
| Facebook discovery | Not possible | No official search for other pages' Reels was found; the page says so |
| Performance score | Done, own figures only | YouTube's policies forbid derived metrics from its data |
| "Find the 20 best … and make three" (one request) | Partial | Built; needs the YouTube key and an AI key; the whole request has not been run with real ones |
| Local worker: queue, pause, cancel, retry, progress, resources, offline recovery | **Done** | Tested on Linux without a graphics card; **not run on the BOSGAME** |
| Rehearsal publishing | **Done** | Every step except the send |
| Real footage of people and places, stock, uploaded clips | Not started | |
| Local AI video models | Not started | Evaluated only |
| Voice cloning | Not started | Only with proven permission |
| English voices, tone control | Not started | Speed is supported |
| Learning from results | Not started | Needs published videos with figures |

### Italian voices compared (same text, read back by Whisper `small`)
| Voice | Words that differ | Speed on 2 CPU cores | Licence |
|---|---|---|---|
| Kokoro `if_sara`, `im_nicola` | 6% (only the brand name) | about 0.8× real time | Apache-2.0 |
| Piper `it_IT-paola-medium` | 11% | about 9× faster than real time | engine GPL-3 |
| Piper `it_IT-riccardo-x_low` | 23% | about 16× faster | engine GPL-3 |
| Chatterbox Multilingual | not run | not measured (much larger model) | MIT, watermarks its audio |
