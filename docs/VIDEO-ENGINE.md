# Video engine

| Engine | Where | Cost | Status |
|---|---|---|---|
| **Moving scenes** (`packages/creative`) — **the default** | Filmed on the owner's computer by the local worker | Free | Implemented; full path run locally (evidence: `test-evidence/2026-12-22-footage-engine.md`) |
| Generative clips (`packages/core/src/video.ts`) | OpenRouter, from a Content brain idea | Per second, price confirmed first | Implemented; not LIVE_VERIFIED |
| Quick text video (`packages/core/src/video-template.ts`) | Our servers | Free | Implemented; fallback only, chosen by hand |
| Local AI video models (ComfyUI, Wan, LTX) | Owner's computer | Own hardware | Not built; evaluated in `LOCAL-WORKER.md` |

An engine never replaces another by itself: with no computer online a moving-scenes video waits, it does not turn into a text video or a paid one.

## Moving scenes
1. **Plan.** The AI (or a pasted storyboard) writes *beats*: a scene name from a fixed list plus narration and labels (`packages/core/src/beats.ts`). It never writes positions or code.
2. **Narration first.** Kokoro speaks each line (Italian, `if_sara` female or `im_nicola` male). faster-whisper listens back: this gives the subtitles their word times and checks the speech (a line fails when more than 10% of its letters differ).
3. **Scenes.** Each beat is an HTML scene in which every moving value is a function of the clock (`scenes/stage.js`). Chrome is stepped 30 times per second of video and photographed. `my_site_tour` / `my_site_phone` film the workspace's own website.
4. **Sound.** Music and effects are synthesised (`python/audio.py`), with effects placed by the scenes' own events. Nothing to license.
5. **Edit.** One FFmpeg pass: scene changes on the music's half beat, transitions, light grade, word-lit subtitles, music lowered under the voice, −14 LUFS.
6. **Checks.** Size, length, sound level, narration. A failed check never reaches approval.

What the scenes are: designed and animated demonstration websites, phones, chats and dashboards, labelled as demonstrations. What they are not: camera footage of people or places. That needs the owner's own clips, stock with a key, or a generative model.

Measured on 2 CPU cores without a graphics card: about 3.5 to 4.5 minutes for a 30 s video, plus about 50 s for the narration models.

## Analysing a reference (`python/analyse.py`)
Measured: scene changes, length and movement of each shot, on-screen text, speech with times, sound level, tempo. Interpretations are listed apart, each with the measurement it rests on. A new version receives numbers about structure only, never the reference's words.
Limits: a change between two nearly identical pictures is not seen; soft transitions are timed to about 0.3 s; faces are not counted with OpenCV 5.

# Quick text video

## Pipeline
1. **Brief → plan.** `parsePrompt` reads `@tags` (`@language`, `@duration`, `@format`, `@variants` ≤ 5, `@platform`, `@style`, `@goal`, `@audience`, `@voice`); the configured AI provider writes N variants as JSON (`studioPrompt`), read leniently by `parseStudioPlan`. A pasted **storyboard** in the same JSON skips the AI.
2. **Render** (`renderTemplateVideo`), one queue job per variant: animated 3-colour gradient (`gradients`), light grain, vignette, then an ASS script drawn by libass with the Poppins fonts: brand mark, progress bar, hook pop-in with underline, numbered scenes (large ghost number + badge), titles sliding in, word-by-word highlighted subtitles, call-to-action card with the website. Three colour themes (ultraviolet, deep teal, ember) — one per variant.
3. **Audio:** a generated ambient chord with fades, so every file has a real AAC track. No voice.
4. **Thumbnail:** a frame from the hook, 720 px wide JPEG.
5. **Quality check** (`probeVideo` + `qualityChecks`): full decode with no errors, exact size, length within 0.5 s, video stream, audio stream, text present and short enough. A failed check never reaches approval.
6. **Approval Centre:** preview (range requests, so iPhone/Safari play it), edit captions, pick accounts and time → one scheduled post per account through the existing queue.

## Formats and sizes
9:16 1080×1920 · 16:9 1920×1080 · 1:1 1080×1080 · 4:5 1080×1350 · 5–120 s (`@duration`).

## Real footage (Update 003)
Four beats play a real clip: `hook_footage` (hook text over it), `footage` (full screen), `footage_phone`
and `footage_laptop` (the clip plays inside the device, so a screen recording keeps its shape: a wide
one is moved to the laptop and a tall one to the phone). The script gives each of them a `visual`
(what must be seen) and may name a library clip.

Where a clip comes from, in this order (`packages/core/src/footage.ts`):
1. the clip the script writer named, from the descriptions in the library;
2. the library clip whose description shares at least 40% of the scene's words;
3. in the stock and hybrid modes, a search on Pexels or Pixabay; the file is copied into the workspace with
   its page, author and licence (Wikimedia Commons is built but off until the owner turns it on, and
   accepts only public domain, CC0 and CC BY);
4. otherwise the video stops as **Needs footage**, names the scene, and continues with "Look again"
   after a clip is added. A scene is never filled with an unrelated picture.

`my_site_tour` and `my_site_phone` now film the workspace's public website live in Chrome while it
scrolls (30 pictures a second, desktop or phone size). A cookie notice is refused, never accepted.
Only a public https address is visited.

The worker downloads each clip through `/api/worker/jobs/:id/footage/:mediaId`, which serves only the
clips placed in that job. A clip that is shorter than its scene is slowed by at most a third, then
holds its last picture. A credit that a licence requires is added to the caption and is never cut off.
The label in the corner says "Scene dimostrative" when staged scenes are used and "Immagini generate
con AI" when an AI clip is.

Five modes in AI Video Studio choose the sources: on my computer, stock, local AI, paid AI, everything.
Making a video never buys a clip; see `docs/research/video-generators.md`.

## Performance (measured)
30 s at 1080×1920: 52–82 s on 2 CPU cores locally (one render at a time). Each variant is its own job on Vercel (`/api/jobs/tick`, 300 s limit).

## Not built yet
A ComfyUI adapter for local AI clips, automatic trimming to the best moment of a clip (it starts near the beginning), choosing clips by looking at their pictures (it reads their descriptions), English narration voices, voice cloning (only with proven permission), drag-and-drop editing, 4K, generated people or places.

## Updates 004 and 005 — kinds of video, new scenes, designs
Five kinds of video, each with its own scenes and brief (`TREATMENTS` in `packages/core/src/campaign.ts`):

| Kind | Opening | Body | Recordings needed |
|---|---|---|---|
| Showcase of real work | a recording | recordings only, few words | 2 |
| Before-and-after transformation | a recording | "before" recordings, then "after" | a pair whose descriptions start with `Before:` and `After:` |
| Experiment | animated words | words, a diagram, the recording as proof | 1 |
| Explainer | animated words | words and diagrams | none |
| Software demonstration | animated words | words, a diagram, the tool on a laptop or phone | 1 |

New scenes in `scenes/stage.js`: `kinetic` (two to four lines of large animated words) and `diagram` (two to
four labelled boxes joined by arrows that draw themselves). A wide recording in a full-screen scene is shown in
a window frame instead of being cropped. The end card shows the workspace's own name.

A before-and-after video is offered only when the Footage library holds a real pair. Without one the slot
becomes another kind of video and the week's plan says why.

**Designs** (`src/design.mjs`, `scenes/design.*`): carousels and PDF carousels 1080×1350, graphics 1080×1080,
stories 1080×1920, thumbnails 1280×720. Pages are HTML photographed by Chrome (PNG) and printed (PDF). Three
themes chosen by platform; the accent is the workspace's approved brand colour. Each page has one idea and,
when asked for, one of four drawn visuals: steps, versus, checklist, flow. Text that does not fit is reported
and the piece is written again.

Not built: realistic AI scenes, a human presenter, UGC-style video, animated infographics, long-form articles
as designed pages, polls. These formats appear in the agents' lists as "not built" and cannot be chosen.
