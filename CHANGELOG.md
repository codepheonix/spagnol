# Changelog

## Unreleased — `feature/ai-content-growth-engine`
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
