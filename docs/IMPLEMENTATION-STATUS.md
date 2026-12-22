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
| Real footage of people and places, stock, uploaded clips | See Update 003 | |
| Local AI video models | Not started | Evaluated only |
| Voice cloning | Not started | Only with proven permission |
| English voices, tone control | Not started | Speed is supported |
| Learning from results | Not started | Needs published videos with figures |

## Update 003 — real footage, real AI writing, video providers (22 Dec 2026)

Directive: `docs/directives/UPDATE-003.md`. Evidence: `docs/test-evidence/2026-12-22-update-003.md`.
Nothing here is in production; the new tables exist only in the local test database.

| Requirement | State | What is true today |
|---|---|---|
| 1. Uploaded clips | **Done** | Footage page; a right to use the clip must be stated; tested and used in the demonstration |
| 1. Website screen recordings | **Done** | The workspace's public website is filmed live while it scrolls, on a laptop or a phone; used in the demonstration |
| 1. Smartphone and computer demonstrations | **Done** | A clip plays inside a phone or a laptop and keeps its shape |
| 1. Licensed stock, Pexels and Pixabay | Built, **not run with a real key** | Search, licence record, copy into the workspace, credit; tested with stand-ins. Needs the owner's free keys |
| 1. Wikimedia Commons | Built, off | Off until the owner turns it on; not run |
| 1. Before-and-after website transformations | Partial | The staged transformation scenes of Update 002, labelled as demonstration. A real before and after needs two recordings of a real project |
| 1. Automatic B-roll from the script's meaning | Partial | The script names what each scene must show; the clip is chosen from the descriptions of the clips (words in common), then stock. Clips are not yet chosen by looking at their pictures |
| 1. Real camera footage of people and places | **Not shown** | None was available without a stock key or the owner's own clips. The demonstration uses real screen recordings |
| 2. Local OpenAI-compatible provider | **Done, run for real** | One brief produced complete storyboards and scripts with an open 8B model on the test machine. Its writing is plain and sometimes clumsy: see the evidence |
| 2. OpenAI API | Built, tested with a stand-in | Not run for real: needs the owner's key and their word to spend on it |
| 2. Claude API, OpenRouter | Built earlier, tested with stand-ins | The owner's production keys were not used for this test |
| 3. YouTube discovery | Built, **not run for real** | Needs the owner's free key |
| 3. TikTok, Instagram, Facebook data sources | Researched | `docs/research/discovery-providers.md`; corrects Update 002 |
| 3. Manual references by link or file | Done (Update 002) | Unchanged |
| 4. One provider interface | **Done** | OpenRouter, Runway, Kling, Higgsfield; off by default, $0 limit, price approved per clip; tested with stand-ins |
| 4. Provider research | Done | `docs/research/video-generators.md` |
| 4. ComfyUI, Wan 2.2, LTX-Video on this computer | Researched, **adapter not built**, not run | The build machine has no graphics card |
| 4. Five modes | Done | On my computer, stock, local AI, paid AI, everything |
| 5. Recreation from a genuine high-performing reference | **Not done** | No verifiable figures without the YouTube key, and YouTube's rules forbid downloading a video to analyse it. It needs the key and a reference file the owner may use |
| 6. Creative quality | Partial | Real moving pictures, Italian voice checked by listening back, subtitles on the spoken words, balanced sound, branded closing card. The scripts come from a small free model and read like it |
| 7. Review package | Done | Sent with this update |
| 8. Governance | Kept | No production deployment, no live migration, no publication, no spending |

### Not built in Update 003
ComfyUI adapter; choosing clips by their pictures; trimming a clip to its best moment; TikTok and Instagram discovery;
a second automatic rewrite when the voice misreads a line (the check names the line, and the owner decides).

### Italian voices compared (same text, read back by Whisper `small`)
| Voice | Words that differ | Speed on 2 CPU cores | Licence |
|---|---|---|---|
| Kokoro `if_sara`, `im_nicola` | 6% (only the brand name) | about 0.8× real time | Apache-2.0 |
| Piper `it_IT-paola-medium` | 11% | about 9× faster than real time | engine GPL-3 |
| Piper `it_IT-riccardo-x_low` | 23% | about 16× faster | engine GPL-3 |
| Chatterbox Multilingual | not run | not measured (much larger model) | MIT, watermarks its audio |
