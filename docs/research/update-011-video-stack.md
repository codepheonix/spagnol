# Update 011 §2: technical video engine — techniques, stack, licences

Written 23 December 2026. Status words: **chosen**, **evaluated, not installed**, **already in use**.

## 1. What was and was not examined

No video of any creator named in the directive was opened, downloaded or analysed. What follows about them is
general knowledge of how these channels are widely described, used only to name *techniques*. It is not footage
analysis and no observation of a particular video is claimed. Nothing of their look, wording, assets or voices is copied.

| Creator | Technique widely associated with the channel | What iGerald takes from the technique |
|---|---|---|
| Fireship | Very short, dense explainers; a hook in the first seconds; code on screen; no idle time | One question in the first four seconds; no scene without new information; waits are cut |
| NetworkChuck | Hands-on tutorials on a real terminal that the viewer can follow step by step | Real recordings of real programs; each step says what is typed, pressed or clicked |
| IBM Technology | One diagram drawn and extended while it is explained | Diagrams build piece by piece on the scene's clock instead of appearing complete |
| 3Blue1Brown | Programmatic animation; the same objects transform to carry one idea | Scenes are code driven by data; a figure keeps its place while its state changes |
| Jeff Geerling | Real hardware, measured results, method and failures shown | "Measured by us" only for figures on file with their method; limits are a required scene |
| Matt Wolfe | Regular surveys of new tools with on-screen demonstrations | Dated release timelines and registry cards drawn from discovery records |

## 2. iGerald's own visual identity for technical scenes

- Ground: dark titanium ink. Strokes: hairlines. One signal colour, ultraviolet `#9d8cff`, marks what is active now;
  teal `#3fd6c8` is the second data colour; amber marks a limit. No gradients as decoration.
- Type: Bricolage Grotesque for headings, Hanken Grotesk for labels. Nothing on a 1080×1920 stage is set under 34 px.
- Layout: a phone-safe column (x 70–950). Label chip at 178, title at 252, diagram from 440, source line under the
  diagram, the whole block centred in the free area, subtitles above 1540.
- Every scene carries an evidence chip: *Conceptual illustration*, *Measured by us*, *Published figures*,
  *From the documentation* or *From the registry*. A diagram of something that cannot be observed says so.

## 3. Candidates and decision

The engine already films HTML/CSS/SVG scenes that are pure functions of a clock, frame by frame, in a headless
browser, and edits with FFmpeg. Each candidate was judged on one question: does it do something the existing
stack cannot, for the scenes the directive lists?

| Candidate | Licence (as published) | Commercial use | Decision | Why |
|---|---|---|---|---|
| SVG animation | Web standard | Yes | **Already in use, chosen** | All ten technical scenes are SVG + HTML driven by the scene clock |
| Canvas animation | Web standard | Yes | **Already in use** | Used where many marks move (token streams); same clock |
| Playwright (screen recording, filming scenes) | Apache-2.0 | Yes | **Already in use, chosen** | Films the stage and records real programs |
| FFmpeg | LGPL-2.1+; builds with GPL parts are GPL | Yes. `ffmpeg-static` ships a GPL build; it is run as a separate program and not linked into the app | **Already in use, chosen** | Editing, audio, subtitles, silence detection |
| OpenCV | Apache-2.0 | Yes | **Already in use, chosen** | Finds what changed in a recording and the control that was clicked; measures the finished video |
| Tesseract (present before this update) | Apache-2.0 | Yes | **Already in use** | Word heights for readability |
| Faster Whisper | MIT | Yes | **Already in use** (installed in an earlier update) | Listens back to the narration and gives the transcript the quality check reads |
| PySceneDetect | BSD-3-Clause | Yes | **Already in use** (installed in an earlier update) | Finds cuts in footage the owner uploads (`python/analyse.py`). Not needed for the new measurements |
| Kokoro (kokoro-onnx) | Apache-2.0 for the voice model, as its model card states | Yes | **Already in use** | Narration |
| Three.js | MIT | Yes | **Already in the web app; not added to the video engine** | The listed scenes are 2D diagrams; 3D would add render time on a 2-core machine without adding explanation |
| Motion Canvas | MIT | Yes | Evaluated, not installed | A second scene runtime with its own player; the existing clock-driven scenes already give deterministic frames |
| Manim Community | MIT | Yes | Evaluated, not installed | Python + LaTeX toolchain (hundreds of MB) for mathematics typesetting the listed scenes do not need |
| GSAP | Webflow's "Standard no-charge" licence: proprietary, free including commercial use, with prohibited uses and termination at Webflow's discretion | Yes, with conditions | Evaluated, not installed | Scenes compute their state from the clock directly; a timeline library would add a non-open licence for no new ability. Its licence restricts use in tools that let users build animations without code, which an owner-facing video product could come near |
| Blender | GPL (the program); renders are the author's | Yes | Evaluated, not installed | Minutes per frame without a GPU; no listed scene needs it |
| PaddleOCR | Apache-2.0 | Yes | Evaluated, not installed | Tesseract already measures word height; the PaddlePaddle runtime is large |

**Chosen stack (the smallest that does the work): browser-filmed HTML/SVG/Canvas scenes on a deterministic clock,
Playwright, FFmpeg, OpenCV, Tesseract, Faster Whisper, Kokoro, and PySceneDetect for uploaded footage. Everything in it
was already installed before Update 011; no new dependency was added. Motion Canvas, Manim, GSAP, Blender and PaddleOCR
were evaluated and left out.**

Licences in the table are as their projects publish them; GSAP's was read on gsap.com on 23 December 2026.
Nothing here is legal advice.

## 4. Where it is

| Part | Location |
|---|---|
| Ten reusable technical scenes | `packages/creative/scenes/tech.js`, styles in `scenes/stage.css` |
| Data rules per scene (what a scene refuses to draw) | `packages/creative/src/presets.mjs` → `checkTech`, `TECH_SAMPLE` |
| The technical format the AI Brain writes into | `packages/core/src/technical.ts` |
| Recording scene for a phone (camera, pointer, read panel) | `packages/creative/scenes/learn.js` → `SCENES.demo` |
| What changed / what was clicked in a recording | `packages/creative/demo/focus.py` |
| Measurements of the finished video, frozen rules `look-1` | `packages/creative/python/look.py` |

## 5. What the scene library does not cover yet

- Hermes workflows and Strata's inference architecture have no dedicated scene. `tech_flow` can draw either from
  boxes and arrows, but only from facts found in a primary source; none is on file, so nothing was drawn.
- Before/after and split-screen recording layouts are not built.
- Syntax-coloured code beyond the monospaced read panel is not built.
