# Readiness after Update 010 (23 December 2026)

Written from the code on `feature/ai-content-growth-engine` and from the run recorded in
`docs/test-evidence/2026-12-23-update-010.md`. A line is "works" only where something really ran; documents
earn nothing. Nothing was published, deployed, merged or bought.

## The short version

The continuous system exists and runs on its own: one sentence starts it; discovery, the director, the calendar,
production, the checks and the weekly review then run from the job queue with no browser open. **It is not ready
to be left alone with a channel**, for two reasons that are not about code:

1. **The model.** With the only model available here (an 8-billion-parameter model on two CPU cores) one piece
   in four was acceptable. The director wrote sensational titles and asked for demonstrations nobody filmed; the
   writer invented a first-person story and a statistic. The rules and checks caught these, but two of the three only after
   I added or widened a check during the run. That is the honest measure of how far the checks can be trusted alone. A larger model through an API is supported and has never been tried,
   because no key exists.
2. **The picture.** The tutorial that passes is made the way the Founder already rejected: a desktop program,
   small, inside a vertical frame. Update 010 did not change how videos look.

## By section of the directive

| § | Asked | State | Evidence or gap |
|---|---|---|---|
| 2 | Scheduled discovery every 3 h, 6 h, daily, weekly, with retries, deduplication, ownership | **Works** on the test installation | 2 cycles on the real schedule, 4 under the test clock; time buckets cannot run twice; each run recorded. Never run in production |
| 3 | The named integrations, a provider dashboard, no silent substitution | **Partly** | Feeds, Hacker News, Hugging Face, arXiv: work. GitHub: answered 2 of 9 calls without a token. YouTube and Reddit: built against the documented interfaces, **never run** (no credentials). Instagram, TikTok: **not built** (approvals not asked for). Official documentation and benchmark publications are read only as feeds. Dashboard: built |
| 4 | Knowledge base, updated automatically; nothing hard-coded as latest | **Partly** | 42 subjects, 45 registry facts, 12 from our own tests. Only dates, releases and licences are read; capabilities, sizes and context lengths are not. Most concept subjects have no fact yet |
| 5 | Research engine: kinds of source kept apart, contradictions, refresh | **Partly** | Kinds are kept apart and community posts alone never count. Look-ups in the registry and the paper archive: built; on their first day they accepted unrelated results, which was corrected and is covered by a test, but the corrected version has not yet researched a brief. Contradictions: only differing licences are noticed. Refresh before production: built, not exercised |
| 6 | Model comparison with full records; never invent | **Partly** | The record and the side-by-side with conditions: built; six real measurements on file. No new experiment was run by the system, and no comparison piece was produced |
| 7 | Editorial director and memory | **Works, with a weak model** | Proposes only from what was found; remembers covered subjects, series numbers, rejected directions. Unfinished series and "update an old lesson when a version changes": not built |
| 8 | Four depth levels, 30/25/25/20, configurable and adaptive | **Works** | Given by rule; the weekly review may move them 5 points on real figures only |
| 9 | The fourteen series, lesson sequences | **Partly** | Names and numbering exist; a series is kept only when the piece is about it. No series has more than one lesson yet |
| 10 | New kinds of technical video | **Not built** | Production is what Updates 008 and 009 built: motion graphics and a lesson on a recording. No architecture animation, split screen, benchmark animation, long YouTube form, or cutting a long video into short ones |
| 11 | Quality control and rejection, bounded retries, alternative subject | **Works, and was not enough on its own** | Three of four pieces held, two of them only after a check was added or widened during the run; a held piece frees its place and another subject takes it. Regenerating only the weak section: not built (the whole piece gets one correction) |
| 12 | Rolling 30-day calendar, buffers, Europe/Rome, replenishment, breaking news | **Works** | 103 places, daylight saving tested, replenished daily; breaking news takes a place without losing the brief (tested). Per-account schedules and holiday lists beyond "quiet days": not built |
| 13 | Automatic publishing, four modes per account, pause, limits, receipts | **Rules built and tested; never run against an account** | The test workspace has no account for these networks. Only LinkedIn text has ever been published by this product (two posts, before this update) |
| 14 | Performance learning at 24 h, 72 h, 7 d, 30 d | **Built; ran on test data only** | Labelled as test data; changed nothing |
| 15 | A model per role | **Partly** | Two roles added and wired (technical analysis, fact checking). Separate Italian and English editing models: not built |
| 16 | Autonomous acceptance test | **Ran; passed in part** | See the evidence file: one acceptable piece of four; no comparison piece |
| 17 | Delivery list | Done as far as it could be without spending | See "Still needed" |

## What is proven, in one place

- Proven live in production: LinkedIn text posts (2, before Update 010). Nothing else.
- Proven on the test installation with real provider calls: discovery from five public sources; the knowledge base; the director's days; the calendar; one two-language tutorial video end to end.
- Proven by automated tests only: publishing modes, pause, limits, breaking news, daylight saving, missed places, test-data isolation.
- Not proven at all: any cloud model; YouTube and Reddit discovery; video publishing on any network; a week of unattended running; anything in production (the site is switched off by Vercel).

## Still needed from the Founder

1. Put the Vercel account right (production has answered "Payment required" since 22 December).
2. A model key with a monthly limit, and a decision on which model directs and writes.
3. Authorisation to rent a render worker (about $20 to $50 a month).
4. A YouTube Data API key and a GitHub token (both free).
5. A decision on whether to apply for Reddit, Instagram and TikTok discovery.
6. A decision on how technical videos should look (§10), since the current look was rejected.
7. One supervised first publish per network and format before any account leaves "approval".

Costs, the deployment order and rollback are in `docs/deploy/UPDATE-010-DEPLOY.md`. The provider table is in
`docs/integrations/discovery-providers.md`.

## My recommendation

Do not launch the continuous channel yet. First connect a stronger model and run the same one-sentence test
again for a simulated month: that costs a few dollars and will show whether the weak pieces were the model's
doing. In parallel decide the look of technical videos. Keep every account on "approval" for the first weeks
after launch whatever the test shows.
