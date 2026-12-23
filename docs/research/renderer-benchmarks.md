# Renderer benchmarks (measured 23 December 2026)

One scene, one change at a time: the leather sofa in the studio, low camera, 540×960, Blender 5.3 Cycles on
the test machine's processor (2 cores, 8 GB, **no graphics card**), denoised with OpenImageDenoise unless
said otherwise. Nothing else was running. Each line is one run, so differences of a few seconds are noise.
"Like the reference" compares the picture with a 256-sample render of the same frame (SSIM: 1 is identical;
PSNR in decibels: higher is closer). Nothing was rented, and no graphics card was available.

| Setting | Render | Whole run (with building the scene) | Like the reference |
|---|---|---|---|
| Reference: 256 samples, adaptive sampling off | 320.0 s | 351.0 s | — |
| 16 samples | 25.5 s | 34.2 s | SSIM 0.990, 44.5 dB |
| 32 samples | 51.0 s | 61.4 s | SSIM 0.992, 45.6 dB |
| 48 samples (what the stills of Update 007 used) | 71.2 s | 82.7 s | SSIM 0.993, 46.5 dB |
| 96 samples | 93.9 s | 103.7 s | SSIM 0.994, 47.3 dB |
| 48 samples, **no denoising** | 62.2 s | 71.2 s | SSIM 0.899, 37.8 dB |
| 48 samples, adaptive threshold 0.1 | 76.5 s | 86.6 s | the same picture as 48 samples |
| 48 samples, adaptive sampling off | 70.1 s | 78.8 s | the same picture as 48 samples |
| 48 samples, 1 thread instead of 2 | 105.2 s | 114.5 s | the same picture |
| Two frames at once, each on 1 thread | — | 111.9 s for both (56.0 s a frame) | the same picture |
| Eevee, drawn by software (no graphics card) | 92.6 s | about 100 s | SSIM 0.962, 30.2 dB |

Pictures side by side: `docs/research/renderer-benchmarks.jpg` (256 samples, 16, 48, 48 without denoising, Eevee).

## What the measurements say

1. **Denoising is what makes low sample counts usable.** 16 samples with denoising is closer to the
   reference (0.990) than 48 samples without it (0.899), and renders 2.8 times faster than 48 with it.
   For previews and for moving shots 16 samples is enough on this scene; for a still close-up, 48.
2. **Adaptive sampling changed nothing at 48 samples** on this scene (identical picture, same time within
   noise). It starts to save time at higher counts: 96 samples took 1.3 times as long as 48, not twice.
3. **Two frames at once is faster than one frame on two threads**: 56.0 s a frame against 82.7 s, that is
   1.48 times the output, because building the scene uses one core only.
4. **Building the scene once and keeping it** (`transform.py`, Blender's "persistent data"): the scene was
   built once in 12.8 s and each further frame cost only its render. A still pays 8 to 10 s of building
   every time.
5. **Eevee without a graphics card is not a shortcut.** It did run, through software drawing, but it was
   slower than Cycles at 16 samples and looked less like the reference (flatter light under the sofa).
   Its real speed needs a graphics card, which this machine does not have: **not measured**.
6. **Resolution.** The nine full-size stills of Update 007 (1080×1920, 48 samples, other camera positions)
   averaged 336 s each including building. That is about four times the 82.7 s measured here for a quarter
   of the pixels, as expected.

## Not measured, and why

- A graphics-card worker (Cycles on a card, Eevee on a card): no such machine; renting was not authorised.
- Parallel frames on many cores: only two cores exist here. What was measured is that two processes scale
  well on two cores.
- Baked lighting and rendering only the frames that changed: not built. They would help the shots where the
  camera stands still (the finish sweep, the legs and cushions).
- Cached material variants: the two finishes are already loaded together; switching between them costs nothing.

## One estimate, marked as an estimate

The 21-second Reel is 630 frames. At the measured full-size cost (336 s a frame) that is 59 hours on this
machine. Applying the measured factors (16 samples instead of 48: 2.8 times on the render part; two frames
at once: 1.48 times; scene built once) would bring it to roughly 14 to 16 hours **on this machine**. That
figure multiplies factors measured at 540×960 on one scene; it is an estimate, not a measurement, and it says
nothing about a larger machine.
