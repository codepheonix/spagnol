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

## Performance (measured)
30 s at 1080×1920: 52–82 s on 2 CPU cores locally (one render at a time). Each variant is its own job on Vercel (`/api/jobs/tick`, 300 s limit).

## Not built yet
Uploaded clips as scenes, stock footage (needs a free Pexels or Pixabay key and a check of their terms), English narration voices, voice cloning (only with proven permission), drag-and-drop editing, 4K, generated people or places.
