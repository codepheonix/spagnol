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
| Local worker: queue, pause, cancel, retry, progress, resources, offline recovery | **Done** | Tested on Linux without a graphics card |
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

## Updates 004 and 005 — the AI Brain, platform agents, objectives (22 Dec 2026)

Directives: `docs/directives/UPDATE-004.md`, `docs/directives/UPDATE-005.md`. Evidence:
`docs/test-evidence/2026-12-22-update-004.md`. Nothing here is in production; the new tables exist only in
the local test database. Screens: **AI Brain** (`/director`), **Autopilot** (`/autopilot`), **Objectives and
leads** (`/objectives`).

| Requirement | State | What is true today |
|---|---|---|
| 004-1. One instruction runs a week | **Done, run for real** | "Manage my social media this week…" researched, planned ten pieces, wrote, checked and produced seven of them with a free model on the test computer, and held three back. See the evidence |
| 004-2. Knowledge per workspace | **Done** | Thirteen kinds, editable. The business's website is read into drafts; only approved items are used as fact. igerald.it was read: 28 pages, 25 drafts |
| 004-2. Memory in six kinds, used for context | **Done** | Retrieval is by shared wording. A rejection keeps its reason and wording; the next plan is told the reason and later pieces are compared with the wording |
| 004-2. Never invent customers, results, guarantees | **Done as rules** | Checked by code on every plan and every piece; a model is not asked. The rules catch wording, not every possible lie: the owner still reads before approving |
| 004-3. Six platform agents | **Done** | Different role, voice, formats, limits and "never make" list each. X, YouTube and TikTok have no publishing adapter: their pieces are exports |
| 004-3. Capability matrix against the connected provider | **Done** | Per format: publish directly or export, with the reason. Nothing is claimed that an adapter does not declare |
| 004-4. Diversity engine | **Partial** | Before planning, every slot gets its own recordings and its fitting pillars; a report compares openings, subjects, wording, scenes, footage, captions, closing lines with this week, earlier weeks and rejected work. **Similarity is by wording, not by meaning**, and pictures are not compared |
| 004-4. The 25 starting pillars | Done | Saved in the demonstration workspace's Autopilot settings, not in code (the product is not tied to one business) |
| 004-5. Formats | **Partial** | Built: five kinds of video, image carousel, PDF carousel, graphic post, story, thumbnail, written post, thread. Not built: realistic AI scenes, presenter video, UGC-style, product adverts, animated infographics, long-form article, poll |
| 004-6. Open-source review | Done | `docs/research/open-source-candidates.md`. Nothing new installed; Remotion and the AGPL tools are not adopted |
| 004-7. Daily research | **Partial** | RSS, Atom and the Hacker News API, daily, with source, dates, published figures, reliability and "metadata". Relevance and adaptation are written only for items a plan uses. No competitor tracking, no social-platform trend source, nothing is watched |
| 004-8. LinkedIn engine | **Partial** | PDF carousel designer (5 to 12 pages, cover, one idea per page, page numbers, progress bar, final action page), written posts in Italian and English. Native document publishing is documented by LinkedIn and Zernio but **not built**: the PDF is an export. No permitted source gives other people's post figures (`docs/research/linkedin-documents-and-research.md`) |
| 004-9. Autopilot settings and three modes | **Done** | Objectives, platforms, countries, languages, pieces per week, preferred and excluded subjects, creative preferences, approved providers, maximum spend, posting hours. Default: approval. Full autopilot needs a recent password and has an emergency stop |
| 004-9. The weekly loop | **Partial** | Research, plan, write, check, produce, review run. Scheduling an approved piece is built and tested against a stand-in. Performance feeding the next plan works only once metrics exist; none exist yet. **Full autopilot has never published to a real account** |
| 004-10. Model routing | **Partial** | A model per role can be set; strategy and writing are used. A small local model never approves its own claims. Zero spending is the default and is enforced |
| 004-11. Quality control before approval | **Done as rules** | 17 checks per piece (plus the design fit and the narration check on videos); a critical failure sends the piece back once, then holds it with the reason shown. "Professional Italian", "hook and storytelling" and "visual quality" are marked "for the owner to judge": no rule can decide them |
| 004-12. Sample week for iGerald | **Run; 7 of 10 pieces ready, 3 held** | Ten subjects planned. Four videos, an image carousel, a PDF carousel and an English LinkedIn post are ready for review. The Italian LinkedIn post, the Facebook post and the X thread are held: every version the model wrote broke a rule. See the evidence |
| 004-12. A genuine website transformation Reel | **Not possible yet** | There is no "before" recording of a real project. The slot became a showcase of real work and the plan says why |
| 004-13. Governance | Kept | No production deployment, no live migration, no publication, no spending, Business OS untouched |
| 005. Objective per platform and account | **Done** | Leads, followers, discovery, subscribers, local leads, authority. The objective changes the agent's brief and its closing lines |
| 005. LinkedIn content mix | Done as a brief | The 30/25/20/15/10 mix is given to the LinkedIn agent; it is not yet enforced by counting past posts |
| 005. Services and pricing; never invent prices | **Done** | A price appears only if it is an approved price; any other amount holds the piece. The demonstration has no approved prices, so no piece may state one |
| 005. Leads from messages | **Done, tested with stand-ins** | The owner's example questions are recognised in Italian and English; a suggested reply uses approved knowledge only; nothing is sent. Not run on a real inbox |
| 005. Journey from post to customer | Partial | Stages on each lead, moved by the owner. Linking a lead to the post that caused it is not built |
| 005. Dashboards per platform | Partial | One board per platform with its objective's metrics. Every number is from records; unknown is "—". No account has history yet, so they are empty |
| 005. Optimising towards the objective | Partial | The plan is given verified results when they exist. No experiment engine |
| 005. International targeting | Partial | Countries and English/Italian per piece. No German. No per-country schedule |
| 005. No purchased followers, fake engagement, spam | Kept | Nothing of the kind exists; engagement bait is a critical fault on LinkedIn |

### Added during the run, from what the model actually wrote
- Slots get their own recordings, fitting pillars and research before the model plans; only refused pieces are
  planned again; the owner's words for a slot are the last resort.
- "Write it again" for a piece (the writer is told why the earlier version was refused; earlier answers are
  kept) and "Check the week again" (today's rules and knowledge, no model; it can only hold a piece back,
  re-read an unreadable answer, or restart files that could not be made).
- Rules for round-the-clock and never-wrong promises, free offers, pricing talk, payback claims, and
  first-person claims that name something the business does not have.
- The worker waits for the text model instead of failing; a stalled week is picked up again; a week's videos
  queue; late files cannot make a held piece ready.

### Not built in Updates 004 and 005
Similarity by meaning (pgvector is the candidate); watching or listening to a video; competitor tracking;
realistic AI scenes, presenter and UGC video; polls and articles; German; publishing LinkedIn documents, X,
YouTube and TikTok directly; counting the LinkedIn mix; linking a lead to a post; experiments.

## Update 006 — viral research, creative intelligence, bilingual content (22 Dec 2026)

Evidence: `docs/test-evidence/2026-12-22-update-006.md`. Gap analysis: `docs/audit/update-006-gap-analysis.md`.
Nothing deployed, no hosted database changed, nothing published, nothing spent, no cloud model called.

| Asked | State | Notes |
| --- | --- | --- |
| Cloud-first: no dependence on a personal computer | **Done in code and wording** | Cloud providers already answer from the server. The render worker has a container file. **The image was not built or deployed** (hosting costs money). |
| A model per job, fallback, limits, cost estimates | **Done, tested with a stand-in** | 12 jobs. Estimates from OpenRouter's public price list. Every answer recorded with tokens and cost. **No paid provider was called.** |
| Several provider keys at once | **Route only** | `POST /api/settings/ai/keys` verifies and stores a key per provider. No screen for it yet. |
| 20 pillars, editorial mix, series, automation levels | **Settings and defaults** | Stored and editable in Autopilot. **The planner does not yet steer the week by the mix or the level.** |
| Discovery kept apart by kind | **Done and run** | Hacker News, GitHub search, Hugging Face, YouTube channel feeds, pasted links. GitHub releases built, failed in the run (403). |
| LinkedIn, Instagram, TikTok discovery | **Pasted links only** | No permitted search exists for other people's posts. |
| YouTube Data API | **As in Update 003** | Built, never run with a real key. |
| Video understanding | **As in Update 003** | Works for footage the owner uploads as owned or licensed. Nothing was uploaded, so nothing was analysed. |
| Reference Analysis screen | **Done** | Research board: kinds, figures with source and day, rights, "Details only" unless a file was analysed. |
| Creative brief before the script | **Done as rules and storage** | References, trend claims, experiments, NEEDS FOOTAGE, both editions. **The planner does not write briefs yet**: the three in the package were written by the developer. |
| Production formats | **9 of 16 can be filmed** | New: 3D showcase and product animation, split-screen recorded runs, software comparison, chart of measurements, whiteboard, annotated recording. Existing: device demo, website transformation, motion typography. Documentary is not built; workspace, hardware, presenter and app-tutorial formats need footage. |
| Original 3D configurator | **Done** | An original chair built in code; the same module runs as a page (`scenes/configurator.html`). Filmed without a graphics card. |
| English and Italian editions | **Engine done; app stores both hooks and scripts** | English voice and listening check added. The clash rule exists and is tested; **it is not yet wired to scheduling.** |
| LinkedIn checks | **Done** | Title against pages, call to action against format. LinkedIn pieces now use the dark theme. |
| Picture similarity | **Done as a measure** | Used in the evidence. **Not yet an automatic hold in the campaign.** |
| Time per stage, cost per job | **Done** | In each render report; `costOf` per campaign. No estimate of time remaining yet. |
| Learning from analytics | **As in Update 005** | Nothing new until accounts publish. |
| Hermes Agent tutorial | **Not shown** | Hermes ran but made no tool call with the local models. The tutorial uses a verified small agent instead and says so. |


## Update 008 — autonomous creative intelligence and scalable video production (23 Dec 2026)

Directive: `docs/directives/UPDATE-008.md`. Evidence: `docs/test-evidence/2026-12-23-update-008.md`.
Readiness by area: `docs/audit/update-008-product-readiness.md`.

| Part of the directive | State | What is true today |
|---|---|---|
| 1. Sofa preview | PARTIAL | A 10-second preview exists: finish sweep, leather close-up, layout change, legs and cushions, evening room. Small and soft; the sofa is cropped in some upright shots. No final render, nothing rented or bought. |
| 2. Scalable methods | IMPLEMENTED | Blender is kept as one method among ten. The app chooses per piece. |
| 3. Production router | IMPLEMENTED, in use | Ten methods with state, quality, time, cost, needs and alternatives; Economy, Balanced, Premium, Custom. The choice is recorded on each video. Only motion graphics and own footage have produced campaign videos. |
| 4. Renderer optimisation | MEASURED (CPU only) | Samples, denoising, adaptive sampling, threads, two processes at once and resolution were timed on one scene. Eevee and graphics-card workers could not be measured on this machine. |
| 5. Autonomous AI Brain | VERIFIED END TO END with a small local model | One instruction, no script by a person: read, research, plan, write EN and IT, check, render, present. First pass: 2 of 8 pieces passed; after one "Write again": 6 of 8 written pieces passed, 5 of 8 are ready (one video failed its listening check). The Instagram Reel was refused twice by the factual check. |
| 6. Video understanding | VERIFIED END TO END on own files | Twelve kinds of measurement on uploaded files. No picture-reading model, no cloud video service, no other people's files. |
| 7. Cloud AI configuration | IMPLEMENTED, tested with stand-ins | Keys, test, model per job, monthly, daily and per-piece limits, estimates, real spending, fallback switch. No real key was ever entered. |
| 8. Outstanding Update 007 work | PARTIAL | TikTok, YouTube and LinkedIn pieces now come from the autonomous path, in two languages, with quality control and a diversity report. Their look is the plain motion-graphics template: the improvements the Founder asked for (real apps on screen, animated charts from measurements) are not produced by the autonomous path yet. More product categories: not started. |
| 9. Acceptance test | DONE, with the limits above | Package delivered. |
| 10. Readiness report | DONE | Implementation 58%, real-world verification 21% (plain averages of 14 areas). |

Not done: publishing, deployment, any spending, any change to `main`, hosted databases or Business OS.
