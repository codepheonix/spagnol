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

## A product that changes on camera (`transform.py`)

`transform.py` builds the sofa with two finishes on every material and moves four controls over time:
`finish` (a sweep from fabric to leather across the product), `layout` (an arm unit slides away and a chaise
slides in, so the straight sofa becomes an L), `legs` (metal to oak) and `pillows` (two cushions scale in).
The same four controls serve any product built from parts that have two finishes.

```
python transform.py B frames/            # studio: segments S1 to S5
python transform.py C frames/            # evening room: segment S6
python transform.py B frames/ --only S4  # one segment again
```

It renders small frames (432×768, 20 samples) for a preview. Measured on the test machine (2 processor
cores, no graphics card): 12 to 25 seconds a frame in the studio, 21 to 45 in the room, 132 frames in all.
The frames are joined with FFmpeg (frame blending from 10 to 30 pictures a second, short fades between
segments). This is a preview: the picture is soft, and in an upright frame the three-seat sofa is cropped
in some shots. A final render is not started without the Founder's decision.
