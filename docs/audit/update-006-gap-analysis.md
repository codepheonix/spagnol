# Update 006: gap analysis against the repository

Written on 22 December 2026 from the code at commit 34dd4ed, before any Update 006 work. Each line says what
the directive asks, what the repository already had, and what was missing. "Had" means working code with tests,
not a plan.

## Why the Founder rejected the videos: what the code shows

| Complaint | Cause found in the code |
| --- | --- |
| Instagram, TikTok and YouTube videos look alike | Every scene type drew on one stage (`scenes/stage.html`): the same dark background, the same floor grid, the same device frames, the same grade and the same subtitle style. Platforms differed in words, not pictures. |
| They look like automated corporate presentations | 9 of 13 scene types were text or mock-interface cards. Only `clip` showed anything real, and only when the owner had uploaded a recording. |
| "Research item used: none" | Research items reached the planner only when their text matched a content pillar, and the pillars came from the website. Nothing forced an idea to rest on a reference. |
| Topics limited to igerald.it | Pillars were derived from the approved knowledge of the website; there was no editorial list independent of it. |
| No evidence of viral video analysis | The analyser existed (`python/analyse.py`: shots, speech, sound, hypotheses kept apart from measurements) but only ran on files the owner uploaded, and none had been uploaded. Discovery read RSS feeds and Hacker News top stories: news, not video performance. |
| About 4 hours of writing | One 8-billion-parameter model on 2 processor cores wrote every plan and piece (46 answers, 248 minutes). The provider layer supported cloud models; the spending limit was $0 and no key was in the test environment. |
| Checks passed content with factual problems | The checks are rules about wording (17 of them). None asked whether an experiment had been run or whether a trend claim had a reference behind it. |
| English and Italian video editions missing | A piece had one language. There was no notion of two editions of one idea. |

## Section by section

| § | Asked | Already had | Missing before this update |
| --- | --- | --- | --- |
| Correction | Cloud-first, any provider, per-job models, fallback, limits, cost estimates | Providers: Anthropic, OpenRouter, OpenAI, custom, worker model. One provider at a time. A limit that only said yes or no. Server-side answers from cloud providers. | Per-role chains with fallback; several provider keys at once; price list and estimates; a record of what each answer cost; a container for the render worker; wording that assumed the owner's computer. |
| 2 | Brand positioning, 20 pillars, editorial mix | Pillars as free text in Autopilot | The 20 pillars as defaults, the mix, the series |
| 3 | Platform objectives, independent execution | Six platform agents with objectives and formats (Update 005) | Different pictures per platform (see above) |
| 4 | Real trend discovery, kinds kept apart | RSS/Atom feeds, Hacker News top stories, YouTube search with the owner's key (untested live) | Kinds (news, social, evergreen, competitor, question, experiment); GitHub, Hugging Face, Hacker News search, YouTube channel feeds, pasted links; creator, language, duration, figures with source and day, rights |
| 5 | Video understanding for authorised material | Built in Update 003: PySceneDetect, OpenCV, faster-whisper, Tesseract when installed; measurements apart from hypotheses; only owned or licensed files | A screen that shows references and says plainly which were only read as details |
| 6 | Original adaptation | Rights on references; only structure (lengths, pace) reused | The written adaptation: observed, relevance, changed, added, why follow |
| 7 | Creative Director with separate responsibilities | Planner, writer, reviewer steps on the job queue | A brief decided before the script, checked by rules |
| 8 | Sixteen production formats; NEEDS FOOTAGE | Device-stage scenes and real clips | 3D, split-screen recorded runs, charts of measurements, whiteboard; the NEEDS FOOTAGE state |
| 9 | Original interactive 3D configurator | three.js used once in the web app (Overview) | A 3D product and a way to film it without a graphics card |
| 10 | Series; verified experiments | None | Series list; real measurements |
| 11 | English and Italian editions | Italian voice only; the listening check assumed Italian | English voice, English listening check, editions, the clash rule |
| 12 | LinkedIn commercial intelligence | PDF carousels, text posts, prices only from approved knowledge, 17 wording checks | Title-versus-pages check, call-to-action-fits-format check |
| 13 | Semantic, visual, factual checks | Wording checks; text similarity between pieces | Reference and evidence rules; picture similarity from sampled frames |
| 14 | Performance | Cached narration and filmed scenes; job queue with retries | Time per stage in the report; cost per job; brief before script |
| 15 | Learning from first-party analytics | Performance notes from the owner's own posts feed the planner | Nothing new needed until accounts publish |
| 16 | Autopilot levels 0 to 4 | Manual / approval / full, pause, stop, spending limit, audit | The five named levels |
| 17 | First acceptance package | — | All ten items |

## What cannot be done from here, and why
- **No cloud model was called.** The test environment holds no provider key and the spending limit is $0. The router, the limit, the fallback and the cost record are tested against rules and a stand-in, never against a paid provider.
- **LinkedIn, Instagram and TikTok discovery.** LinkedIn has no interface for other members' posts. Instagram hashtag search needs a professional account and Meta's app review. TikTok's research interface is for non-commercial research only. For these three, references are links the owner pastes.
- **Reddit, Product Hunt, Google Trends.** Reddit's free tier is for approved non-commercial use; Product Hunt's interface forbids commercial use; the Google Trends interface is a closed test. None is used.
- **Real workspace, hardware and presenter footage.** Formats F, G and M need a camera and a person. They are marked NEEDS FOOTAGE.
- **Hermes on a phone.** It needs a Telegram bot token, which is a credential nobody has given this project.
