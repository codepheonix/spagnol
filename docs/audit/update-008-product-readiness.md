# Product readiness after Update 008 (23 December 2026)

How to read this. Each area has one level, the highest that is true for its **main path**, and two
percentages. *Implementation* counts working code that tests exercise. *Real-world verification* counts
only what ran against the real thing (a real model, a real provider, a real account, real customers'
screens). Documents, plans and settings screens earn nothing. The percentages are the developer's
judgement of the listed evidence, not a measurement.

Levels: NOT STARTED · PARTIAL · IMPLEMENTED · TESTED WITH MOCKS · VERIFIED END TO END (the whole path ran in
the test environment with real inputs) · PRODUCTION VERIFIED (ran on the live service for a real account).

**Nothing in this update is PRODUCTION VERIFIED.** The live service still runs the older version on `main`.

| Area | Level | Implementation | Real-world verification |
|---|---|---|---|
| 1. Research and discovery | VERIFIED END TO END | 65% | 50% |
| 2. Video understanding | VERIFIED END TO END (own files only) | 60% | 40% |
| 3. Creative intelligence | VERIFIED END TO END (small local model) | 60% | 25% |
| 4. Script generation | VERIFIED END TO END (small local model) | 70% | 25% |
| 5. Video production | PARTIAL | 45% | 25% |
| 6. Bilingual generation | VERIFIED END TO END | 70% | 30% |
| 7. LinkedIn acquisition | PARTIAL | 40% | 5% |
| 8. Approval Centre | VERIFIED END TO END | 80% | 40% |
| 9. Scheduling | TESTED WITH MOCKS | 75% | 15% |
| 10. Automatic publishing | TESTED WITH MOCKS | 55% | 5% |
| 11. Analytics | PARTIAL | 35% | 5% |
| 12. Learning from results | PARTIAL | 30% | 5% |
| 13. Cloud infrastructure | PARTIAL | 50% | 20% |
| 14. Cost controls | TESTED WITH MOCKS | 80% | 10% |
| **Whole product (plain average)** | | **58%** | **21%** |

## What stands behind each line

1. **Research and discovery.** Sixteen public sources (Hacker News, GitHub, Hugging Face, a YouTube channel
   feed, two official LinkedIn guides) and six news feeds were read live inside the acceptance run: 13 of
   16 answered in the reported attempt (GitHub refused three release pages for lack of an account), 16 of 16
   in the attempt before it. Every figure keeps its source and date. Missing: TikTok and Instagram trends (need the
   platforms' approval), YouTube search (needs a free key), any claim about why something did well.
2. **Video understanding.** Two of the workspace's own videos were uploaded through the app, analysed by the
   worker and shown on screen: shots, frame samples, speech with times, text on screen, the first three
   seconds, shot lengths and pace, what is shown and said shot by shot, where the detail sits in each
   picture, spoken structure by rule, requests to the viewer by phrase list, the ending. Missing: a model
   that reads what pictures show; a cloud video-understanding service (none is built); other people's
   videos (the app does not download them, by design, so they stay "details only").
3. **Creative intelligence.** The model read the instruction, chose four subjects (three built on discovered
   references) and a format for each. It did this with a small model on two processor cores. No cloud model
   has ever been called, so the quality a stronger model would give is unknown.
4. **Script generation.** Eight pieces were written with no script by a person. In the first pass quality
   control passed 2 of 8. One false claim passed the rules and was caught only by reading (a rule was added).
5. **Video production.** Motion graphics and the owner's footage run from script to checked video. The
   production router records its choice and the alternatives on every video. Blender is run by hand. AI video
   (four providers) is built and tested with stand-ins only. Stock footage has never run with a key. Image
   to video is not started.
6. **Bilingual generation.** Each concept is written once per language, the second as its own edition with
   the same facts. English and Italian voices. Not verified: a native speaker's judgement of either language.
7. **LinkedIn acquisition.** Posts and document carousels are written and checked against approved knowledge;
   commercial intent in the inbox is detected by rule (tested with stand-ins). No LinkedIn account is
   connected, nothing was ever posted, no enquiry was ever received.
8. **Approval Centre.** Every piece waits there with its checks; approve, reject with a reason, write again.
   Used in this run. Not verified with a second person or on a phone by the Founder.
9. **Scheduling.** The acceptance workspace has no connected account for Instagram, TikTok, YouTube or
   LinkedIn, so its pieces could be approved but not given a time. The timed rehearsal (a post is scheduled,
   the queue picks it up at its minute, every step is checked and nothing is sent) runs in the automated
   browser tests against a stand-in network. The minute-by-minute queue runs in production for the older version.
10. **Automatic publishing.** Adapters for Meta, Telegram, Bluesky, Discord, Slack and the BrightBean gateway
    exist with stand-in tests. No post from this branch has reached a real account.
11. **Analytics.** Collection exists for accounts and posts; an absent figure stays empty. No real account has
    fed it, so there is nothing to show.
12. **Learning from results.** Rejections are remembered with their reason and change later plans (tested).
    Learning from performance needs real analytics and has none.
13. **Cloud infrastructure.** The web app, the database and the minute scheduler run in production (older
    version). This branch is not deployed. The render worker's container file is written and not built.
    The acceptance run used a test machine with 2 cores and 8 GB.
14. **Cost controls.** Monthly, daily and per-piece limits, an estimate before every paid answer, a cost
    record after it, fallback rules, default $0. Tested with stand-ins; no paid answer exists to check the
    figures against a provider's invoice.

## What would move the verification numbers most

1. One cloud model key with a small limit (areas 3, 4, 6, 14).
2. One connected test account per network and permission to publish to it (areas 9, 10, 11).
3. A worker with more memory, so writing and rendering do not have to take turns (areas 5, 13).
