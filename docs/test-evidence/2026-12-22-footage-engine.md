# 22 Dec 2026 — Moving-scenes engine, analysis and rehearsal, run end to end

Where: the built app (`next start`) with a local test database, driven through its own screens with Chrome, and the real
worker (`packages/creative/src/worker.mjs`) connected over HTTP with a token created on the Local computer page.
Machine: Linux, 2 CPU cores, no graphics card. No production system, no real account and no paid service was used.

| Step | Result |
|---|---|
| Add a video file declared as ours, press Analyse | First attempt failed three times: OpenCV 5 ships no face-detector file. Fixed; the analysis then completed. |
| Analysis | First result was wrong (1 shot for a video built from 7 scenes). Detector replaced; it now finds the 4 visibly different changes at 10.8, 13.9, 22.1 and 27.0 s (true transition starts 10.5, 13.8, 21.9, 26.7). The other two joins were designed to be invisible. |
| Make three variants → Generate | 3 videos queued from a pasted storyboard. **The scripts were written by the assistant, not by the app's AI**: no AI key was used. |
| Worker films them | 266, 231 and 235 s each, first attempt |
| Quality check | Videos 1 and 2 passed. Video 3 was refused: the check did not know that "23 e 47" is "ventitré e quarantasette". Comparison fixed, filmed again through the app, passed. |
| Approval Centre | All three play at 1080×1920; approved as rehearsals |
| Job runner at the scheduled time | 3 rehearsals passed account, media and network-rule checks. 0 publish attempts, 0 remote ids. |

Final files (SHA-256): `d458bfa0…6849363` (30.9 s), `31b601a4…696158` (30.6 s), `f264466b…6e6186` (33.4 s). H.264 1080×1920 30 fps, AAC 48 kHz stereo, −14.3 to −14.5 LUFS.

Tests: 215 unit tests (12 new for workers, references and the rehearsal; 6 for the engine), 75 browser tests, new core tests also with one database connection, `pnpm audit --prod` clean.

Not shown by this run: YouTube search with a real key, a plan written by the AI, the BOSGAME workstation, uploads to production storage, how the voice sounds to a person (it was checked by transcription only), any real network accepting the video.
The narration check compares letters (limit 10% per line); a single wrong digit in a long line can pass it.
