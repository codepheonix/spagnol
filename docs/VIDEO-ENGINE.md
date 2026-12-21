# Video engine

Two ways to make a video today:

| Mode | Where | Cost | Status |
|---|---|---|---|
| **A — Template video** (`packages/core/src/video-template.ts`) | AI Video Studio → Approval Centre | Free (FFmpeg on our servers) | **Implemented**; renders verified locally and on a Vercel preview |
| **B — Generative clips** (`packages/core/src/video.ts`) | "Make video" on a Content brain idea | OpenRouter per second; price confirmed first | Implemented; not LIVE_VERIFIED (no real OpenRouter video yet) |
| C — Local generative (ComfyUI, open weights) | — | Own hardware | Not built (Phase 9) |

## Mode A pipeline
1. **Brief → plan.** `parsePrompt` reads `@tags` (`@language`, `@duration`, `@format`, `@variants` ≤ 5, `@platform`, `@style`, `@goal`, `@audience`, `@voice`); the configured AI provider writes N variants as JSON (`studioPrompt`), read leniently by `parseStudioPlan`. A pasted **storyboard** in the same JSON skips the AI.
2. **Render** (`renderTemplateVideo`), one queue job per variant: animated 3-colour gradient (`gradients`), light grain, vignette, then an ASS script drawn by libass with the Poppins fonts: brand mark, progress bar, hook pop-in with underline, numbered scenes (large ghost number + badge), titles sliding in, word-by-word highlighted subtitles, call-to-action card with the website. Three colour themes (ultraviolet, deep teal, ember) — one per variant.
3. **Audio:** a generated ambient chord with fades, so every file has a real AAC track. **No voiceover yet** (Kokoro/own voice is the next video step).
4. **Thumbnail:** a frame from the hook, 720 px wide JPEG.
5. **Quality check** (`probeVideo` + `qualityChecks`): full decode with no errors, exact size, length within 0.5 s, video stream, audio stream, text present and short enough. A failed check never reaches approval.
6. **Approval Centre:** preview (range requests, so iPhone/Safari play it), edit captions, pick accounts and time → one scheduled post per account through the existing queue.

## Formats and sizes
9:16 1080×1920 · 16:9 1920×1080 · 1:1 1080×1080 · 4:5 1080×1350 · 5–120 s (`@duration`).

## Performance (measured)
30 s at 1080×1920: 52–82 s on 2 CPU cores locally (one render at a time). Each variant is its own job on Vercel (`/api/jobs/tick`, 300 s limit).

## Not built yet
Voiceover, music library, stock footage/B-roll, uploaded photos/videos/screenshots as scenes, website-URL source, repurposing engine (variation counts 10–100), drag-and-drop editing, transitions beyond fades/slides, 4K.
