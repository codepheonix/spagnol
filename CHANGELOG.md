# Changelog


## Faceless videos made like the trending one (28 December 2026)
- New video kind for Instagram, TikTok and YouTube: every sentence plays over a different full-screen clip from a licensed
  stock library (Pexels, Pixabay or Wikimedia Commons), with big captions and a voice. No face, nothing filmed.
- When Gemini watches a reference it now also describes how it is made: face on camera or not, the kind of pictures, seconds
  between cuts, captions, voice, music, opening device. A faceless version follows that pace and kind of pictures, never its words, footage, voice or face.
- The writer gives every line the picture behind it in plain English words; a line with no fitting clip holds the video and is named.
  With no stock library on, the piece is held and says which free key to add (Footage → Stock libraries).
- AI Content Studio and the assistant tools offer "Faceless, made like the trending video" as the first video style.

## Technical scenes keep moving (27 December 2026)
- A finished diagram no longer stands still while the voice goes on: a soft light goes from one entry to the next. Found on a real
  piece the quality check refused (7 s without a change, limit 5 s). The limit is unchanged. A new test holds every technical scene on screen for fifteen seconds.
- The narration check reads numbers up to 999,999 as words: "64.000" heard for "sessantaquattromila" is the same speech, 46.000 is not.

## Unreleased — `feature/ai-content-growth-engine`
- **Update 017 and 017-B: trends on every network, videos really watched, five destinations.**
  Discover Trends has one search and a tab per network; each network answers with its own results or its own reason.
  Gemini watches a public YouTube video by its address; what was seen is kept apart from judgements. TikTok's official
  trend server connects with one sign-in. LinkedIn personal profile and company page are two destinations with separate
  texts, and neither can receive the other's piece. Create our version: keep, pace, level, extra step, length, languages.
  Fifteen new tools for Claude and ChatGPT. Gemini's free tier writes unattended. An unclear voice line is spoken again and a
  wrong sound level is corrected without making the video again; a failed check names the scene.
- **Update 017, first part: your Claude or ChatGPT writes.** On Generate you choose who writes. A connected assistant takes each
  writing task with the business knowledge and the platform's rules and hands in its text; any other chat works by copy and paste.
  Same checks, same approval, no AI key and no cost in the app. Claude and ChatGPT connect by signing in to iGerald
  (OAuth with PKCE); such a connection can never publish.
- **Update 016, our own server**: https://social.igerald.it runs on a HostBrr VPS (site, job runner, video worker, HTTPS) with
  the existing database. A push to `main` deploys by itself and returns to the previous release when it is not healthy.
  Encrypted daily backups, a weekly restore test, server checks shown as notifications.
- **Publishing hold** on the Publish screen: nothing goes out while it is on. A post more than six hours late asks first.
- Settings and connections locked with the previous server's key say so and ask to be entered again, instead of failing.
- Vercel's storage driver, daily cron and automatic builds removed.
- **Update 013, the manual workflow** in four screens at the top of the menu: **Discover Trends** (paste a link with no key
  needed, or search YouTube with language, country, date, duration and minimum views; each result has Watch original,
  Use this video, Save reference), **AI Content Studio** (the reference with what is really known about it, "How would you
  like to create your version?", languages, seven outputs, Generate), **Edit** (tell AI what to change, edit the words,
  versions with compare and restore, regenerate, download, stop a generation) and **Publish** (every connected account
  with its own piece and time in Europe/Rome, a rehearsal that sends nothing, receipts from the network).
- The owner's own choice of pieces and languages starts the campaign engine directly; no model chooses them. In such a
  generation a recording may be shown again and closeness to the owner's own earlier piece is a note, not a stop.
- **MCP**: eight more tools (`find_videos`, `save_reference`, `references`, `generate`, `change`, `versions`, `restore`).
- **Update 011, technical videos**: ten reusable diagram scenes (`video_technical`) that draw only what a source states and
  label how they know it (measured by us, published figures, documentation, registry, conceptual). A technical piece needs
  three kinds of scene, names its sources on screen, shows a limit, and names no universal winner.
- **Recordings for a phone**: the camera goes to what was clicked and what changed, the typed text or pressed key is set
  large beside the window, cards and checklists arrive as they are spoken.
- **The finished video is measured** (word sizes, stillness, empty space, silence; rules `look-1`). A video that measures like
  one the owner rejected for its look is stopped, in every workspace of that owner. Older videos can be measured afterwards.
- **Evaluation in eleven parts** on each piece, each saying who judged it or "not judged"; the script score is labelled as a
  machine's reading, not an approval. New rejection reasons about the picture. "Write the held pieces again".
- **Integrations page**: every discovery source with one of six states read from its records, exact activation steps,
  costs, permissions and text prepared for the provider's form. GitHub with the owner's token. An Instagram hashtag adapter
  that waits for Meta's approval. TikTok discovery marked unavailable; Reddit waits for an agreement.
- **Models**: seven named jobs, a language editor per language that may change the language and nothing else, a one-word
  connection test per job through the same limits as real work.
- **Fixed in the acceptance run**: answer shapes a local model server can build (no limit over 240 characters, every
  scene's lengths and counts in the shape, small number ranges as lists).
- **Update 010, the continuous channel** (`/continuous`): the owner writes one sentence; discovery then runs every
  three and six hours, the editorial director works once a day and the review once a week, all through the job queue.
- **Discovery providers** with their real state: feeds, Hacker News, GitHub, Hugging Face and arXiv read without a key;
  YouTube and Reddit need the owner's credentials; Instagram and TikTok need approvals and are not built.
- **Knowledge base**: subjects and dated facts, each with its source and kind (registry record, maker's claim,
  independent measurement, community report, our own test, editorial opinion). No model is named in the code.
- **Editorial director**: proposes only what discovery found, keeps the mix of levels, numbers lessons in a series,
  counts a brief as researched on two sources (one official, a registry record or a paper), fills a 30-day calendar in
  Europe/Rome, lets breaking news take a place without losing the brief that was there, starts production within a daily limit.
- **How far each account may go**: drafts only, approval every time, automatic for named categories, fully automatic;
  pause per account; a rehearsal that says what would happen and sends nothing.
- **Learning**: figures at 24 hours, 72 hours, 7 days and 30 days; test figures are marked and change no setting.
- **Model comparisons**: experiment records with their conditions, shown side by side; no winner is named.
- **Research step**: a proposed brief is looked up in the model registry and the paper archive before the two-source rule.
- **New check, "Demonstrations that happened"**: a first-person demonstration with no recording behind it is held.
- **Roles**: technical analysis (advanced pieces and comparisons) and fact checking (the second reader) can have their own model.
- **Update 009, lessons**: a tutorial is built on a real screen recording that comes with a log of every action.
  The lesson is planned before it is written; the script may describe only recorded steps. New scenes: the
  recording with camera, highlight and click marks; a check table; a limit card; a closing card with the next lesson.
- **Recorder** (`packages/creative/demo/record.py`): operates a desktop program on a virtual screen and writes the log.
- **Educational review out of 100** (threshold 85) with faults that refuse a piece at any score; a second model
  reads the script when one is set for checking.
- **Statements about the law**: a knowledge kind with its official source and dates; such pieces always wait for a person.
- **Audiences and series**: five audiences and eleven series, kept in the Autopilot settings.
- **Update 008, one instruction instead of a weekly line-up**: "Make only what this instruction asks for" on
  Autopilot. The model reads which pieces and languages are asked for; subjects come from the research.
- **Language editions**: every concept is written once per language, the second as its own edition with the
  same facts. English narration voices.
- **Production router**: how each video is made is chosen per piece and written on it with the alternatives;
  Economy, Balanced, Premium, Custom.
- **Video understanding**: demonstration sequence, composition, spoken structure, requests to the viewer and
  the ending are measured and shown; measurements reach the planner.
- **Cloud models**: keys on the Autopilot screen (test and save), daily and per-piece limits, real spending by job.
- **Run record**: every question, answer, check, render, cost and action by a person, as a download.
- **Quality control**: a text that shows a recording may not credit an AI with what is seen; the same rule
  at planning time.
- **Blender**: a product that changes on camera (`transform.py`).
- **Updates 004 and 005, the AI Brain**: one instruction plans a whole week. New screens: AI Brain (knowledge,
  memory, research, agents, what can be published), Autopilot (settings, the week, each piece with its checks,
  approve or reject with a reason), Objectives and leads.
- **Knowledge per workspace**: read from the business's own website as drafts; only what the owner approves is used
  as fact. Thirteen kinds, including approved prices and prohibited claims.
- **Memory**: six kinds. A rejection keeps its reason and the rejected wording; later plans are told the reason
  and later pieces are compared with the wording.
- **Six platform agents** with different briefs, formats and limits, and a matrix of what can be published
  directly and what is an export.
- **Platform objectives** (leads, followers, discovery, subscribers, local leads, authority), changeable per
  platform and per account; they change what each agent writes and how it closes.
- **Quality control by rules, not by the model**: placeholders, promises, invented customers, prices, figures,
  prohibited claims, language, platform limits, engagement bait, excluded subjects, repetition. A piece that
  fails is held and cannot be approved.
- **Diversity**: every slot gets its own recordings and fitting pillars before the model plans; a report for
  each week compares openings, subjects, wording, scenes, footage, captions and closing lines.
- **Designs**: carousels, PDF document carousels, graphics, stories and thumbnails drawn as pages and saved as
  PNG and PDF by the local computer. **Five kinds of video**, with animated words and diagrams as new scenes.
- **Research**: RSS and Atom feeds and the Hacker News API, daily; each item keeps its source, dates, published
  figures and the note "metadata". Nothing is said to have been watched.
- **Leads**: inbox messages that ask for a price, a quote or a service become leads with a suggested reply built
  from approved knowledge only. Nothing is sent by the app.
- **Autopilot modes**: manual, approval then automatic publishing (default), full autopilot (recent password,
  pause, limits, stop everything).
- **Write it again** for one piece (the writer is told why the earlier version was refused) and **Check the week
  again** (today's rules and approved knowledge, no model; it can only hold a piece back).
- A week waits for the text model instead of failing, is picked up again if it stalls, and can be resumed from
  its pieces after a failure. A week's videos queue instead of hitting the two-at-a-time limit.
- The video end card shows the workspace's own name. A video can be rejected with a reason.
- A worker can be limited to some kinds of job (`IGERALD_WORKER_KINDS`).
- Not built: similarity by meaning, watching videos, realistic AI scenes, presenter and UGC video, German,
  direct publishing of LinkedIn documents, X, YouTube and TikTok publishing.
- **Update 003, real footage**: a Footage library (your own clips with a stated right to use them, stock from
  Pexels and Pixabay, AI clips), four filmed scene types, the workspace's website filmed live while it scrolls,
  automatic choice of a clip from what each scene must show, "Needs footage" instead of an unrelated picture.
- **A model on your own computer** can write the scripts (free); OpenAI added as a provider.
- **AI video providers** behind one interface (OpenRouter, Runway, Kling, Higgsfield): off by default, $0 monthly
  limit, price shown and approved for each clip. None run with a real key.
- Five picture modes in AI Video Studio. Scripts that promise a time, a price or a number of customers are sent back.
- Corrected: TikTok and Instagram do have limited official discovery routes (`docs/research/discovery-providers.md`).
- **Moving-scenes video engine, now the default**: 20 filmed scenes, Italian narration, word-timed subtitles, music and effects.
- **Viral Intelligence**: references by link or authorised file, measured analysis, original versions, YouTube search (official API).
- **Local computer**: worker with its own token; pause, cancel, retry, progress, recovery after going offline.
- **Rehearsal** in the Approval Centre: runs every publishing step except the send.
- The text template is a fallback, chosen by hand.
- AI Video Studio: brief with @tags (or a pasted storyboard) → N variants planned by the configured AI.
- Template video engine (free): 1080×1920 (and 16:9, 1:1, 4:5) MP4 with animated typography, word-by-word subtitles,
  brand, progress bar, call to action, ambient audio track, thumbnail; FFprobe-style quality check.
- Approval Centre: preview, captions, accounts, time; approve → one scheduled post per account; reject; render again; download.
- Media route answers byte ranges (iPhone/Safari playback) and `?download=1`.
- Docs: open-source review and licences, video engine, AI providers, social integrations, automation, testing, status.

## 2026-12-19
- Video for Content brain ideas through OpenRouter (price confirmed first), joined with FFmpeg.
- BrightBean token renewal fixed for one-connection pools; Claude Opus 5.5 temperature/thinking fixes; Content brain reads answers leniently.

## 22 Dec 2026 — Update 006: research by kind, creative briefs, new formats, cloud-first routing (branch feature/ai-content-growth-engine, not in production)
- **Cloud-first**: one model per job with fallbacks, a monthly limit, estimates from a public price list and a cost
  record per answer. Screens speak of workers, not of the owner's computer; the render worker has a container file.
- **Research board**: references from Hacker News, GitHub, Hugging Face, YouTube channel feeds and pasted links,
  filed as news, getting attention now, older references, creators, questions or experiments. Figures keep their
  source and the day they were read.
- **Creative briefs** checked by rules before any script: references, trend claims, experiments that were run,
  NEEDS FOOTAGE, English and Italian editions.
- **New ways to film**: a real 3D product with a configurator, recorded terminal runs side by side, charts of
  measurements, a whiteboard. English narration. Time per stage in every render report.
- **Checks**: carousel title against its pages; call to action against the format.
- Migrations `20261222210000_discovery`, `20261222220000_ai_usage`, `20261222230000_creative_brief`: local test
  database only.

