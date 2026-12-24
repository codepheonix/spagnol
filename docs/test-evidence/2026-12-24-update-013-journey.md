# Update 013 §11: the journey, run in the local test installation

24 December 2026. Code `6e0ea55` and the commit that adds this file. Files: `docs/test-evidence/update-013-journey/`.
**Run locally, not on a hosted address: no host is available (see `docs/deploy/UPDATE-013-DEPLOYMENT.md`).**
The writer was the local 8B model; no paid call was made. Nothing was published anywhere.

| # | Step | Result | Evidence |
|---|---|---|---|
| 1 | Log in | Done, as the owner with two-factor sign-in | `journey.log` |
| 2 | Open Discover Trends | Done | screenshot kept outside the repository (it shows other creators' thumbnails) |
| 3 | Search a technology topic | **Refused honestly:** "Add a free YouTube API key first." | `journey.log` |
| 4 | Display real reference results | **Not shown for search** (no YouTube key). Shown for pasted links: real titles, creators and thumbnails from YouTube | `journey.log` |
| 5 | Paste a video URL | Done twice: "host ALL your AI locally" (NetworkChuck), "What is Retrieval-Augmented Generation (RAG)?" (IBM Technology). Titles and creators only; neither was watched | `journey.log` |
| 6 | Select a reference | Done: *Use this video* opened the studio, which showed "Metadata only" and nine aspects as "Not known" | — |
| 7 | Generate an original video | Done at the second attempt: Instagram Reel, English, recorded lesson. Two defects found and fixed first (below) | `journey.log` |
| 8 | Play it | Served 200 `video/mp4`, 10.1 MB. Typical word 34 px, longest still stretch 2 s | `journey.log` |
| 9 | Modify it through a prompt | "Make the introduction more engaging and say in the first sentence what the viewer will be able to check at the end." | `journey.log` |
| 10 | Revised version | Made and playable (12.9 MB). The opening changed as asked | `versions.txt` |
| 11 | Restore a previous version | Version 1 restored, checked and produced again; versions 1 and 2 remain on file | `versions.txt`, `journey.log` |
| 12 | Alternative platform edition | TikTok edition generated from the same reference: 71 s, typical word 34 px, longest still stretch 4 s | `journey.log` |
| 13 | Select connected accounts | **With test rows only.** No real account is connected in the test installation; two rows named "TEST ROW (no real … account)" were inserted in the test database | `publish.png` |
| 14 | Different posts for different networks | Board shows each account with only the pieces made for its network | `publish.png` |
| 15 | Rehearse scheduling and publication | Instagram row "would go" on 26 Dec 09:30 UTC with its caption and files; TikTok row refused: "This piece was made for instagram; the account is tiktok." | `rehearse.json` |
| 16 | Verify nothing was sent | sent 0, created 0; posts in the workspace 0 before and after; post targets 0 | `journey.log` |
| 17 | Deploy | **Not done.** Vercel still answers 402; Cloudflare's free plan cannot run the app | deployment document |
| 18 | Smoke tests on the hosted URL | **Not done** | — |

## Defects found by the journey and fixed

1. "Recorded lesson" was chosen and the piece was planned as a diagram video, because the only recording had been shown before. A hand-made generation may now show a recording again.
2. There was no way to stop a generation from its screen. *Stop this generation* added.
3. The lesson was held for being 70% the wording of the lesson made from the same recording the day before. In a hand-made generation this is now a note; closeness to a piece the owner rejected still stops it.
4. The Versions list could not show a lesson's words. It now shows the words of every format.
5. Search and date fields were unstyled.

## What this does not show

- Search results: no YouTube key exists.
- A real connected account, a real schedule, a real publication, a receipt from a network.
- A video explained with diagrams made by the pipeline: with the local model every such piece has been held for invented figures. The journey used the recorded lesson, which is grounded in the recording's log.
- The four screens on a phone, with a keyboard only, or with a screen reader.
- The eight new MCP tools called by a real assistant (they are tested through the tool registry only).
- Anything on a hosted address.

## Checks on the final code

Core 335 of 335 tests in 28 files; engine 11 of 11; web type check and production build pass; no known vulnerabilities in production dependencies. Not run: the browser suite, `scripts/security-smoke.mjs`.
