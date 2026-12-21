# Evidence — AI Video Studio first vertical slice (21 Dec 2026)

Branch `feature/ai-content-growth-engine`, commit 910379f. Nothing published; production untouched.

## Demo campaign (section 17)
Topic: "Tre motivi per cui il sito della tua azienda sta perdendo clienti" · Italian · Italian SMEs · 30 s · 1080×1920 · 3 variants.
Plan: written in the development session as a **storyboard** (same JSON the in-app AI writes) — the owner's
Claude key was not decrypted. The in-app AI planning path is covered by unit tests with a stand-in AI only.

| Variant | Angle | Theme | Local render | FFprobe |
|---|---|---|---|---|
| v1 "Il tuo sito sta perdendo clienti. Ecco perché." | direct question | ultraviolet | 72.6 s | h264 1080×1920 30 fps · AAC 44.1 kHz stereo · 30.000 s · 4.32 MB |
| v2 "Tre errori che il tuo sito fa ogni giorno." | mistakes | deep teal | 81.7 s | h264 1080×1920 30 fps · AAC stereo · 30.000 s · 4.76 MB |
| v3 "Un cliente ti cerca. Trova il tuo sito. E se ne va." | mini-story | ember | 51.7 s | h264 1080×1920 30 fps · AAC stereo · 30.000 s · 3.94 MB |

FFprobe: ffprobe-static 4.0.2 (independent of the app's own checks). App quality check: all 6 checks passed for each.

## On Vercel (preview `spagnol-social-manager-5jvrrkq69…`, Neon test database)
Same storyboard sent through `POST /api/studio/projects`; jobs run by `/api/jobs/tick`:
all 3 variants rendered, passed the quality check and reached `awaiting_approval` (render 78 s, 161 s, 164 s; limit 300 s).
The preview uses throwaway per-instance storage (`/tmp`), so its files cannot be downloaded from another instance —
storage on production is the Supabase gateway.

## Automated tests
- Unit: 197 passed (studio 7 incl. real renders and approval → scheduled post with a queued publish job at the exact time; double approval refused; other owner refused).
- One-connection run: core passes with `connection_limit=1`.
- E2E (local, desktop + phone): 67 passed — Approval Centre video plays at 1080×1920 / 6 s; approve → "Scheduled: 1 post", survives reload.
