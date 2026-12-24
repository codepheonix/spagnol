# Update 011: evidence dashboard

24 December 2026, branch `feature/ai-content-growth-engine`. Nothing was merged, deployed, published, bought or
changed in production. Business OS was not touched.

Four things are kept apart, as the directive asks. A row earns credit only for what its evidence column shows.

**Reading the status words**

- **Built and tested**: code exists and automated tests pass. This is not proof that it works on real material.
- **Ran for real**: it was executed on real inputs in the test installation, with the result on file.
- **Not built**: no code.
- "Founder" in the last column means only the Founder can do the next step.

## Summary

| | State |
|---|---|
| 1. Engineering implementation | Most of sections 2 to 9 is built and tested. Named gaps are listed. |
| 2. Real-world functional verification | Thin. The autonomous run rendered no video. The new recording layout was rendered once by the campaign engine in a separate exercise whose subject the developer chose; the technical diagram format only in a developer preview. No social source returned data. No cloud model was called. |
| 3. Production readiness | **Not ready.** The Vercel account is disabled, no cloud model key or budget exists, no render worker exists in production, no account is connected for the channel. |
| 4. Editorial quality acceptance | **Not accepted.** The autonomous run failed the acceptance test: six pieces written, six held, none approved. Only the Founder can accept creative quality; two previews were sent for that. |

## 1 and 2. Engineering and real-world verification, by section

| § | Requirement | Engineering status | Where | Test evidence | Real execution evidence | Remaining blocker | Founder? |
|---|---|---|---|---|---|---|---|
| 1 | Stop presenting higher scores as improvement | Built and tested | `packages/core/src/evaluation.ts`; item page | `update011.test.ts` | The script score is now labelled "automated review of the script … not your approval" on the item page (not screenshotted) | — | No |
| 2 | Research the six creators' techniques | Written from general knowledge only | `docs/research/update-011-video-stack.md` | — | **No footage was opened or analysed**; the document says so | Footage analysis would need permitted access to the videos | No |
| 2 | Own visual identity | Built | `scenes/tech.js`, `scenes/stage.css` | engine suite 11 of 11 | Stills of all ten scenes; one 57 s developer preview | Founder's judgement of the look | **Yes: watch the preview** |
| 2 | Evaluate the candidate technologies, licences | Done | same document | — | Licences as published; GSAP's read on 23 Dec | — | No |
| 2 | Smallest practical stack | Done: nothing new installed | same document | — | — | — | No |
| 3 | Reusable technical scenes | Built and tested: 10 scenes cover neural networks, MoE routing, architecture cards, memory, CPU/GPU and local/cloud lanes, agent loops, MCP hubs, RAG pipelines, vectors, token generation, context windows, bars for benchmarks, costs and quantisation, timelines, release cards | `packages/creative/scenes/tech.js`, `src/presets.mjs` (`checkTech`) | engine suite; `update011.test.ts` | Developer preview only. **No technical video came out of the autonomous run** | A writer that does not invent figures | Cloud model: **Yes** |
| 3 | Hermes workflows, Strata architecture | **Not built** as dedicated scenes | — | — | — | No primary source on file to draw from | No |
| 3 | Reusable by the AI Brain, not built per subject | Built and tested | `packages/core/src/technical.ts`, `campaign.ts` (`video_technical`) | `update011.test.ts`, `campaign.test.ts` | The director chose this format twice in the run; the writer's answers were refused | same | same |
| 4 | Recording layout for a phone: found controls, camera, zoom, pointer, click marks, large text panel, cropped region, subtitles, safe areas | Built and tested | `scenes/learn.js` (`demo`), `demo/focus.py` | engine suite; `update009*.test.ts` | Developer preview: typical word 33 px (rejected videos: 18 to 23), longest still stretch 3 s (rejected: 7 to 29). **Also rendered once by the campaign engine** in the separate exercise: 33 px, 5 s, all four measurements passed | Founder's judgement | **Yes: watch both** |
| 4 | Remove waits, compress repetition | Built (from Update 009), camera added | same | same | Same preview | — | No |
| 4 | Before/after states, split-screen comparison, highlighted code | **Not built** | — | — | — | — | No |
| 4 | Verify readability on a phone viewport | Built and tested as measurement | `python/look.py` (rules `look-1`) | `update011.test.ts` | Ran on 6 real files: the four rejected videos all fail, the two previews pass | Not checked on a physical phone | Founder can |
| 4 | Recorder refuses an unreadable recording | **Not built** | — | — | The readable recording was made by enlarging the program by hand | — | No |
| 5 | Technical storytelling structure | Built and tested: hook, 3 to 5 scenes of at least three kinds, a required limits scene, evidence label on every scene | `technical.ts` | `update011.test.ts` | Not shown by the pipeline | same as §3 | same |
| 6 | YouTube Data API | Built; **credentials required** | `continuous.ts` | `update010.test.ts` | Never called with a key | Key | **Yes, 10 min** |
| 6 | Reddit | Built; **approval required** | `continuous.ts` | same | Never called | Reddit's agreement; new public requests reported closed since 31 Oct 2026 | **Yes** |
| 6 | GitHub authenticated | Built and tested | `discovery.ts`, `continuous.ts` | `update011.test.ts` (state) | **No token, so never called authenticated.** Without one GitHub refused every call in the run | Token | **Yes, 3 min** |
| 6 | Hugging Face Hub | **Verified with real data** | `continuous.ts` | — | 124 results in 7 cycles, 19 new | — | No |
| 6 | Instagram professional discovery | Adapter written; **approval required** | `continuous.ts` | State test only | **Never spoke to Meta** | Meta App Review | **Yes** |
| 6 | TikTok Social MCP | **Unavailable**: no official server for discovery found; the official one is for advertising | `integration-states.ts` | — | Searched 23 Dec 2026 | None possible | No |
| 6 | TikTok approved business discovery | **Unavailable** to a commercial product | same | — | TikTok's own pages read 23 Dec | None possible | No |
| 6 | One integrations page, six states, exact steps, application texts | Built and tested | `/integrations`; `integration-states.ts` | `update011.test.ts` | Page compiled in the build; **not opened in a browser in this session** | — | No |
| 6 | Social trend discovery operational | **No** | — | — | No social source has returned a result | Keys and approvals above | **Yes** |
| 7 | Three evidence modes, labelled; published never called ours | Built and tested | `technical.ts` (`technicalChecks`), `editorial.ts` | `update011.test.ts`, `update010.test.ts` | In the run the rule "Evidence mode" refused pieces that mixed benchmark figures into an architecture analysis | — | No |
| 7 | No universal winner | Built and tested | `technicalChecks` | `update011.test.ts` | Not reached in the run | — | No |
| 7 | An advanced comparison actually produced | **No** | — | — | The one comparison attempted was held | Writer quality | Cloud model: **Yes** |
| 8 | OpenRouter and Claude, per-role models, fallbacks | Built before; seven named roles now | `routing.ts`, `campaign.ts` (`MODEL_ROLES`) | `update011.test.ts`, `update006.test.ts`, `update008.test.ts` | **No cloud call has ever been made from this branch's test installation** | Key and budget | **Yes** |
| 8 | Italian editor, English editor | Built and tested: proposes, rules accept only a change of language | `packages/core/src/language.ts`, `campaign.ts` | `update011.test.ts` | **Never reached**: no piece passed the rules before it | A piece that passes | — |
| 8 | One-click connection test per role | Built | `/api/brain/routes/test`, Autopilot settings | Type-checked and built; **no automated test, not pressed** | — | Key | **Yes** |
| 8 | Monthly, daily, per-job limits; estimate before execution; no paid call without budget | Built and tested (before this update) | `routing.ts` | `update006.test.ts`, `update008.test.ts` | Limit is $0; every answer in the run came from the local model | — | **Yes, to set a budget** |
| 9 | Eleven-part evaluation | Built and tested. Three parts are judged by a second model, five by rules or measurements, and where nothing judged a part it says "not judged" | `evaluation.ts` | `update011.test.ts` | Shown on the item page; in the run all pieces failed "Technical accuracy" by rule | — | No |
| 9 | Review of the rendered video: frames, transcription, measurements | Built and tested: word sizes, stillness, empty space, silence, voice transcribed back | `look.py`, `pipeline.mjs`, `creative.ts` (`lookChecks`) | `update011.test.ts` | Ran on the four rejected videos and two previews; **not on a video from the autonomous run, because none was rendered** | — | No |
| 9 | Tiny fonts, repetitive frames, empty space, pauses | Measured | `look.py` | same | same | Thresholds are mine; only four rejected videos calibrate them | Founder's rejections improve them |
| 9 | Unreadable interfaces, misleading visuals, incomplete demonstrations | **Not judged by any machine**; left to the Founder | — | — | — | — | **Yes** |
| 9 | Incorrect language | By rule on the text; **not** from the transcription | `qc.ts` | earlier tests | — | — | No |
| 9 | Founder's rejected examples as negative examples | Built, tested, **ran for real** | `campaign.ts`, `creative.ts` (`likeRejected`), `memory.ts` | `update011.flow.test.ts` | The four rejected videos were measured by the worker and entered through the app's reject path from the Founder's written words | — | No |
| 9 | Rejection reasons that influence production | Built and tested: three new reasons about the picture; a later video that measures the same is stopped | same | same | Ran once on a real video in the exercise and let it pass (33 px against 18 to 23). **Not yet seen stopping one** | A video that repeats the fault | — |
| 9 | A score is not acceptance | Built | item page wording; `evaluationLine` | `update011.test.ts` | — | — | No |
| 10 | Automatic language editing | Built and tested; never reached | see §8 | | | | |
| 10 | Version-aware lesson updates | **Not built** | — | — | — | — | No |
| 10 | Continuous calendar replenishment | Built (Update 010) | `editorial.ts` | `update010.test.ts` | In the run the calendar thinned to 6 entries when discovery aged; it did not invent subjects | Fresh discovery | — |
| 10 | Cloud provider routing | Built; never called | see §8 | | | Key | **Yes** |
| 10 | Publication adapters | Unchanged in this update | `packages/integrations` | earlier tests | No publication, by instruction | Connected accounts; supervised first post | **Yes** |
| 10 | Account-specific scheduling | Per-account publishing rule exists (Update 010); per-account times do not | `autonomy.ts` | `update010.test.ts` | No account connected | — | **Yes, to connect** |
| 10 | Performance analytics | Unchanged; ran on labelled test data only | `autonomy.ts` | `update010.test.ts` | No real figures exist | Published posts | **Yes** |
| 10 | Approval controls | Rejection reasons and "Write the held pieces again" added | `campaign.ts`, item page | `update011.test.ts`; rewrite action **has no automated test**, pressed twice in the run | Ran for real in the run | — | No |
| 10 | Claude MCP integration | Unchanged in this update | — | Update 009 tests | Not exercised in this update | — | No |
| 10 | Production deployment preparation | Done as a document | `docs/deploy/UPDATE-011-PRODUCTION.md` | — | Outage investigated read-only | See part 3 | **Yes** |
| 11 | Autonomous 30-day acceptance run | **Ran; failed** | `docs/test-evidence/2026-12-23-update-011-run.md` | — | 7 discovery cycles, 7 director days, 12 subjects, 6 researched, 6 pieces written, **6 held, 0 videos** | A writer that keeps to its sources | Cloud model: **Yes** |
| 11 | Previews before full rendering | Done by the developer, not by the pipeline | two files sent | — | Measured with `look-1` | — | **Yes: watch them** |
| 11 | Frozen rules; failures preserved; reruns | Done | same evidence folder | — | Three defects fixed, each with its failure file | — | No |

## 3. Production readiness

| Item | State | Evidence | Founder action |
|---|---|---|---|
| Vercel outage | **Cause located: the whole Hobby account is disabled** (402 on every project checked, no builds since 22 Dec). Which usage limit was passed could not be read | `docs/deploy/UPDATE-011-PRODUCTION.md` §1 | Open Usage in Vercel; choose the free route, Pro, or another host |
| Scheduled posts in production | **Not going out** while the account is disabled | same | same |
| Database migrations | 11 wait; all only add; none run | same §5 | Written go-ahead |
| Rollback | Written; previous deployment is a rollback candidate | same §6 | — |
| Environment | No new variable needed | same | — |
| Render worker | Does not exist in production. Measured work: about 10 hours of 2-core rendering a month at full schedule. A job runner that starts on demand (about $0) or a €6 to €12 server covers it; a $20–50 worker is not required | same §3 | Choose one |
| Monthly cost | Estimated, not measured: $20 hosting, $0–13 rendering, under $1 for a small text model at this volume | same §4 | Approve a budget |
| Connected account health | No account is connected in the test installation; production accounts not re-checked since the outage | — | Connect; re-check |
| Publishing permission checks | Every account defaults to "approval for every publication"; tested, never run against an account | `update010.test.ts` | — |
| Emergency stop | Tested; **pressed for real once** in the test installation on 23 Dec (it stopped one running campaign) | `run.log` of attempt 1 | Press it once in production after deploy |
| First publication procedure | Written | same §7 | Supervise it |
| Release checks | Core suite 323 of 323 tests in 26 files, engine 11 of 11, no known vulnerabilities; web build passes. **Not run: the browser suite and `scripts/security-smoke.mjs`** | this session | — |

## 4. Editorial quality acceptance

| Item | State |
|---|---|
| Update 009 and 010 videos | Rejected by the Founder. Now measured: typical word 18 to 23 px, 47% to 66% of words too small, still for 7 to 29 s. Stored as negative examples. |
| New recording layout | One developer preview sent. Typical word 33 px, 11% small, longest still stretch 3 s. **Awaiting the Founder.** Seen by me on a contact sheet: readable, with a band of empty dark space under the subtitles that is the area the apps cover. |
| New technical diagram format | One developer preview sent (hand-written content). Typical word 31 px, longest still stretch 5 s. **Awaiting the Founder.** |
| Videos from the autonomous run | **None exist.** |
| Video from the separate exercise (subject chosen by the developer) | One English lesson, sent. It passes the measurements and still says two things the recording does not show ("firewall settings", "green check mark"). **I would not approve it as it is.** |
| Pieces approved | **None.** |
| What the measurements cannot say | Whether a video is good. They say a word is large enough, the picture moves, the frame is used and nobody waits in silence. Four rejected videos is a small basis for the thresholds. |

## What only the Founder can unblock, in order

1. Vercel: read the Usage page and decide (free wait, Pro, or another host).
2. A cloud model key with a monthly limit, entered in the app. This is the single thing most likely to change the result of the acceptance run, and it is untested.
3. Watch the two previews and reject or accept them in words; rejections are now measured and kept.
4. YouTube key (10 minutes) and a GitHub token (3 minutes) on the Integrations page.
5. Decide whether to apply to Meta (Instagram hashtag search) and to ask Reddit.
6. Choose a render worker option.
7. Connect the channel's accounts; supervise a first post on each.
