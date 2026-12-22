# Offline product rendering (Blender, Cycles)

Marketing pictures and videos of a product are rendered here, offline, at a quality the browser cannot reach.
The interactive configurator stays a separate, lighter thing (three.js). Both must show the same product.

- `fetch_assets.py` downloads the CC0 materials, props and lighting environments from Poly Haven's public
  interface and writes a manifest with each asset's authors, licence and page. `asset-manifest.json` is that list.
- `sofa.py` models an original modular sofa the way upholstery is built: a frame, cushions inflated by a cloth
  simulation so they crease at their seams, piping, rows of stitches. It copies no manufacturer's design.
- `scene.py` builds three visual directions around it (daylight room, studio film set, evening room) and
  renders stills or a short camera move.

```
pip install bpy==5.3.1            # Blender as a Python library; Python 3.13
IGERALD_3D_ASSETS=~/assets python fetch_assets.py
IGERALD_3D_ASSETS=~/assets python scene.py A hero out.png --samples 48
```
No graphics card is required, but it decides the time: see docs/research/premium-3d-visual-production.md.
The chair in `scenes/config3d.js` is an internal technical test fixture only (Update 007) and is not used for
marketing.
