# Open-source review and licences

Reviewed 21 Dec 2026 for the AI content & growth engine (branch `feature/ai-content-growth-engine`).
Each repository was read with `git clone --depth 1 --sparse` (top-level files only) — not installed or run.

## Compatibility matrix

| Repository | Commit (date) | Licence | What it is | Paid dependencies | Runs on our Vercel functions? | Decision |
|---|---|---|---|---|---|---|
| sinjinbhatia-hub/marketing-content-pipeline | cf1e903 (2026-07-10) | MIT | Python multi-agent pipeline: research → footage → edit → human review → post → analytics | Apify (scrapers), Buffer, Anthropic; Whisper large-v3 (~3 GB) | No (Python, GPU-oriented, needs a public tunnel) | **Ideas only**: the state machine with a human gate and analytics feedback. No code copied. |
| gitroomhq/postiz-app | 98d02c1 (2026-12-21) | **AGPL-3.0** | Social scheduling platform | — | — | **No code copied** (AGPL). Scheduling stays our own queue; BrightBean stays the connector. |
| mifi/editly | dc46674 (2025-02-20) | MIT | Declarative video editing (Node) | none | **No**: needs `gl` (headless OpenGL) + `canvas` native builds | Not adopted now. Candidate for a local render worker later (MIT, attribution). |
| SpaceSheepBoy/veloce-batch-video-overlayer | 79fdc5c (2026-01-17) | **none (no licence file, `license: null`)** | Electron app: image overlays on videos, batch export | Google GenAI SDK | — | **Cannot reuse any code** (no licence = all rights reserved). Overlay/batch idea implemented independently. |
| FFmpeg/FFmpeg | 095f97f (2026-12-21) | LGPL-2.1+ / GPL (build-dependent) | Video processing | none | Yes, via `ffmpeg-static` 5.3.0 (FFmpeg 7.0.2 static, GPL build) | **Adopted**, run as a separate program (not linked). |
| SYSTRAN/faster-whisper | 6195942 (2026-12-21) | MIT | Fast Whisper transcription (Python, CTranslate2) | none | No (Python, model weights) | Not needed for generated videos (subtitle text and timing come from the plan). Candidate for uploaded-video subtitles on a local worker. |
| openai/whisper | 8609812 (2026-08-31) | MIT | Reference speech recognition | none | No | Same as above (alternative). |
| Comfy-Org/ComfyUI | 70507ed (2026-12-22) | **GPL-3.0** | Node-graph image/video generation | none (local GPU) | No | Phase 9 only, as a **separate service** reached over an authenticated tunnel; never imported. |
| ollama/ollama | fba754f (2026-12-21) | MIT | Local LLM server with an OpenAI-compatible API | none | Not on Vercel; reachable as an endpoint | Phase 1: use through the existing OpenAI-compatible provider option. |
| microsoft/playwright | 204ed93 (2026-12-21) | Apache-2.0 | Browser testing | none | Dev only | **Already in use** (`@playwright/test` 1.66.1). |

## Added for Update 002

| Repository | Commit | Licence | Decision |
|---|---|---|---|
| kokoro | dfb907a | Apache-2.0 | **Adopted** through kokoro-onnx (MIT) for narration |
| piper1-gpl | cb32f9b | GPL-3.0 | Not adopted: less clear Italian in our test |
| chatterbox | ab55923 | MIT | Later; not run |
| PySceneDetect | 0cf0f11 | BSD-3 | **Adopted** for hard cuts |
| opencv | b3adfa3 | Apache-2.0 | **Adopted** for measurements |
| faster-whisper | 6195942 | MIT | **Adopted** for word times and speech checks |
| PaddleOCR | 5cf9233 | Apache-2.0 | Not adopted: Tesseract (Apache-2.0) is lighter and enough here |
| Wan2.1, Wan2.2 | 9737cba, 1ea34ff | Apache-2.0 | Candidate for local AI scenes, through ComfyUI |
| LTX-Video | 50f0aef | Code Apache-2.0; LTX-2.x weights under Lightricks' licence (free below $10M yearly revenue) | Candidate; read the weights' licence first |
| CogVideo, Open-Sora | 7a1af71, 7ad6a96 | Code Apache-2.0; weights not checked | Not adopted |

## Added for Update 003

| Component | Licence | Decision |
|---|---|---|
| llama.cpp, llama-cpp-python 0.3.38 | MIT | Used on the test machine as the local model server. Not shipped: the worker talks to whatever OpenAI-compatible server the owner runs |
| Ministral 3 8B Instruct 2512 (GGUF, IQ4_XS) | Apache-2.0 | Model used for the single-prompt test. Not shipped |
| Ollama, LM Studio | MIT; proprietary freeware | Supported through the same interface; **not run here** |
| ComfyUI | GPL-3.0 | Candidate, separate program over its local API; adapter not built |
| Pexels, Pixabay (services) | their own terms: free use, link back, no bulk copying, no hot-linking (Pixabay) | Adapters built; **not run with a real key** |
| Wikimedia Commons (service) | per file | Built, off by default; only public domain, CC0 and CC BY files |

## Added for Updates 004 and 005

No new component was added to the product. Eighteen candidates were reviewed for the AI Brain; the table with
each licence, the latest release seen and the decision is in `docs/research/open-source-candidates.md`.
The points that need the owner's attention:

| Component | Licence | Why it matters |
|---|---|---|
| Remotion | Its own licence, not open source: free up to 3 employees, paid company licence above | Not adopted. A product sold to agencies cannot assume its customers qualify |
| SearXNG, Firecrawl | AGPL-3.0 | Not adopted. No AGPL code is in the repository |
| ComfyUI | GPL-3.0 | Not adopted; would be a separate program on the customer's machine |
| AutoGen | MIT code, CC-BY-4.0 documentation, in maintenance mode | Not adopted |
| Crawl4AI | Apache-2.0 with an added attribution requirement | Not adopted |
| pgvector | PostgreSQL licence | Candidate for similarity by meaning; needs a database change, so it waits for approval |
| Fonts used in designs and videos (Bricolage Grotesque, Hanken Grotesk) | SIL Open Font Licence 1.1 | Already shipped; embedded in the PDFs the worker makes, which the licence allows |

## Third-party components shipped by iGerald

| Component | Version | Licence | Use |
|---|---|---|---|
| ffmpeg-static (FFmpeg 7.0.2 static build by John Van Sickle) | 5.3.0 | GPL-3.0 (binary), package MIT | Rendering, joining, thumbnails, checks — executed as a program |
| Poppins (Indian Type Foundry), from google/fonts `ofl/poppins` @ ba5b6e5 | — | SIL Open Font License 1.1 (`packages/core/assets/fonts/OFL.txt`) | Typography burned into videos |
| libass (inside the FFmpeg build) | — | ISC | Animated text and subtitles |
| Playwright | 1.66.1 | Apache-2.0 | End-to-end tests (dev) |
| Bricolage Grotesque, Hanken Grotesk | — | SIL Open Font License 1.1 (`packages/creative/scenes/fonts`) | Text in the moving scenes |
| kokoro-onnx 0.6.1, faster-whisper 1.2.1, scenedetect 0.6.7.1, OpenCV | see `packages/creative/python/requirements.txt` | MIT, MIT, BSD-3, Apache-2.0 | Local worker only; never in the hosted app |
| ffprobe-static | 3.x | MIT (binary GPL) | Independent file validation in local evidence runs only (not shipped) |

## Added in Update 006 (22 Dec 2026)

| Software | Licence | Use | Decision |
|---|---|---|---|
| three.js 0.187.0 (`three.module.js`, `three.core.js`, RoundedBoxGeometry, RoomEnvironment, OrbitControls) | MIT | The 3D product in videos and its interactive page | **Bundled** in `packages/creative/scenes/vendor/` with its licence file. The same version the web app already uses. |
| Hermes Agent 0.19.0 (Nous Research) | MIT | Tried for the agent tutorial | **Not bundled, not a dependency.** Installed in a throwaway environment from the Python package index after reading its metadata; see the evidence file for what it did. |
| Qwen2.5 0.5B and 1.5B Instruct GGUF (Qwen) | Apache-2.0 | Measured in the experiment | **Not bundled.** Downloaded for the test only. |
| llama-cpp-python 0.3.38 | MIT | Runs the measured models | Test tool only, as in Update 003. |
| The chair in the 3D scenes | Original work of this project | Demonstration product | No third-party model, texture or photograph: geometry and cloth pattern are generated in code. |


## Update 008 (23 Dec 2026)
No new component was installed. The video analyser uses more of what was already listed (OpenCV for edges
and colour clustering, Tesseract for text on screen, faster-whisper for speech). Blender (`bpy`, GPL) is still
used only as a separate program that renders pictures; none of its code is in the application.
