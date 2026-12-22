# Open-source candidates for the AI Brain (Update 004)

Reviewed on 22 December 2026. Licences were read from each project's own licence file; release dates
come from the npm and PyPI registries. The date of the last commit could not be read in this session
(the GitHub API was not available for other people's repositories), so "maintained" below rests on
release dates and on what each project's README says.

This is an engineering review, not legal advice. Before a licence with conditions is relied on
commercially, have it checked.

## Decision in one paragraph

Nothing new was installed. The campaign runs as a state machine on the job queue the app already has,
designs and PDFs are drawn by the Chrome the video engine already drives (Playwright), videos stay on
the app's own engine (Chrome + FFmpeg), and research reads RSS feeds and official APIs. Each candidate
below would either duplicate something that exists, bring a licence that needs a decision from the
owner, or need a graphics card the product cannot assume.

## Orchestration and agents

| Project | Licence | Latest release seen | Verdict |
|---|---|---|---|
| LangGraph (`langchain-ai/langgraph`) | MIT | npm 1.8.1, 14 Dec 2026 | Not adopted. Free for commercial use. What it gives (a graph of steps that can stop and resume) the Postgres job queue already does: a campaign step is a job, every model answer is stored, and a restart continues where it stopped. |
| CrewAI (`crewAIInc/crewAI`) | MIT | PyPI 1.15.54, 19 Dec 2026 | Not adopted. Python only; the app is TypeScript. Would mean a second runtime to host for something the queue does. |
| AutoGen (`microsoft/autogen`) | Code MIT (`LICENSE-CODE`); the repository's `LICENSE` file is CC-BY-4.0 and covers the documentation | autogen-agentchat 0.7.5, Sep 2025 | Not adopted. Its README says it is in maintenance mode and points to Microsoft Agent Framework as the successor. |

## Memory and retrieval

| Project | Licence | Verdict |
|---|---|---|
| pgvector (`pgvector/pgvector`) | PostgreSQL licence (permissive) | **Candidate for the next step.** It is an extension of the database the app already uses and Supabase offers it. Needed for similarity by meaning; today's similarity is by wording only (see "What is not built"). Turning it on is a database change, so it waits for approval. |
| Qdrant (`qdrant/qdrant`) | Apache-2.0 | Not adopted. A separate service to run and pay for; pgvector covers this size. |

## Video, motion and image

| Project | Licence | Latest release seen | Verdict |
|---|---|---|---|
| Remotion (`remotion-dev/remotion`) | **Its own licence, not open source.** Free for individuals, for-profit organisations of up to 3 employees, non-profits and evaluation; larger companies need a paid company licence. Selling a derivative of Remotion itself is not allowed. | npm 4.0.551, 21 Dec 2026 | Not adopted. iGerald is meant to be sold to agencies and companies, and each customer's size would decide whether a paid licence is owed. The app's own engine does the same job (HTML scenes filmed frame by frame) with no such condition. |
| Motion Canvas (`motion-canvas/motion-canvas`) | MIT | npm, Dec 2024 | Not adopted. No release for two years; an editor-first tool. |
| Manim Community (`ManimCommunity/manim`) | MIT | — | Not adopted. Python, built for mathematics animation; diagrams are drawn by the app's engine. |
| FFmpeg | LGPL 2.1 or later; becomes GPL when built with `--enable-gpl` (x264 is GPL) | — | **Already used**, as a separate program the worker calls. It is not linked into the app. A machine that distributes a GPL build must follow the GPL for that build; the app does not ship FFmpeg. |
| ComfyUI (`comfyanonymous/ComfyUI`) | GPL-3.0 | — | Not adopted. Needs a graphics card; GPL-3.0 would matter if it were shipped with the product. Could be called as a separate service on a customer's own machine later, like any other provider. Each model it loads has its own licence. |
| node-canvas (`Automattic/node-canvas`) | MIT | — | Not adopted. Designs are HTML pages photographed by Chrome, so type, layout and the PDF come from the same source. |
| sharp (`lovell/sharp`) | Apache-2.0 | — | Not adopted now; no image processing step needs it yet. Safe to add when one does. |
| Fabric.js (`fabricjs/fabric.js`) | MIT | — | Not adopted. A browser canvas editor; would matter only if owners edit designs by hand in the app. |
| pdf-lib (`Hopding/pdf-lib`) | MIT | npm, Nov 2021 | Not adopted. No release in five years; Chrome's own PDF printing is used. |
| Playwright (`microsoft/playwright`) | Apache-2.0 | 1.66.1 in this repository | **Already used** by the video engine and the tests; now also draws carousels, graphics and PDFs. |

## Research and reading the web

| Project | Licence | Verdict |
|---|---|---|
| SearXNG (`searxng/searxng`) | AGPL-3.0 | Not adopted. AGPL: offering a modified copy as a service means publishing the changes; run unmodified as a separate service it is usable, but it queries search engines in ways their terms may not allow. Research uses feeds and official APIs instead. |
| Firecrawl (`firecrawl/firecrawl`) | AGPL-3.0 (its JavaScript client is MIT) | Not adopted. Same AGPL point; the hosted service is paid. |
| Crawl4AI (`unclecode/crawl4ai`) | Apache-2.0 with an added attribution requirement | Not adopted. Python; the app reads a business's own website with a small, capped reader that refuses private addresses and redirects. |

## What the app uses instead, and where

| Need | What does it | File |
|---|---|---|
| A campaign that survives restarts | Postgres job queue, one step per job, answers stored | `packages/core/src/campaign.ts` |
| Memory and retrieval | Postgres tables, ranking by shared wording | `packages/core/src/memory.ts`, `similarity.ts` |
| Carousels, graphics, PDFs | HTML pages photographed and printed by Chrome | `packages/creative/src/design.mjs`, `scenes/design.*` |
| Videos | HTML scenes filmed frame by frame, FFmpeg | `packages/creative` |
| Research | RSS and Atom feeds, the Hacker News API | `packages/core/src/trends.ts` |
| Reading a business's website | Capped reader behind `assertPublicHttpsUrl` | `packages/core/src/knowledge.ts` |

## What is not built

- Similarity by meaning. The check compares words and word pairs, so two pieces that say the same
  thing in different words are not caught. pgvector plus an embedding model would add that.
- Watching a video. Research stores titles, summaries and published figures; it never claims to have
  watched anything, and every record says `metadata`.
