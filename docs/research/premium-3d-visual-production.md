# Premium 3D product visuals: what was researched, chosen and rejected (Update 007)

22 December 2026. This is the basis for replacing the rejected chair Reel. The chair generated in code stays in
the repository as an internal technical test fixture and is not used for marketing.

## How this research was done, honestly
Web pages, public interfaces and asset libraries were read. **No video was watched or analysed.** The references
below are titles, descriptions and what their own pages say about them. Nobody has uploaded footage that the app
is allowed to analyse, so "video analysis" has not happened.

## References (details only)

| What | Why it is relevant | Address |
| --- | --- | --- |
| Minotti, "Scenes of Living", campaign for the 2026 collection | Furniture shown at close range through small everyday moments; modular seating; stitched detail named as the subject | https://thelocalproject.com.au/articles/scenes-of-living-by-minotti-the-local-project/ |
| Minotti, advertising campaign pages | The product placed at the centre of the picture; light used to balance warmth and minimalism | https://www.minotti.com/en/on-air-the-new-adv-campaign-2025_3 |
| B&B Italia, "Tutte Le Bambole", film by Massimiliano Bomba | A sofa carried by short scenes rather than by a list of features | https://www.bebitalia.com/en-us/b-b-italia-unveils-tutte-le-bambole-by-director-massimiliano-bomba |
| B&B Italia, "Tufty-Time" film (Frame) | A product film for a modular sofa | https://vimeo.com/1103746919 |
| Wallpaper*, "Space Bends" for B&B Italia's Bend Sofa | A modular seating system filmed moving into different configurations | https://wallpaper.com/design/film-space-bends-with-bb-italia |
| designboom, Minotti seating-system videos | Short videos, one per sofa system; modular design that extends | https://www.designboom.com/design/minotti-seating-systems-endless-moments-of-pleasure-video-10-28-2020/ |
| Blender Guru, "How to Make a Couch in Blender" | Fabric texture maps, wrinkles, stitches and a cloth-simulated throw: the craft behind a believable sofa | https://www.blenderguru.com/posts/couch-william |
| iMeshh, sofa cushion cloth simulation | Cushions dropped, inflated and creased with the cloth simulator | https://imeshh.com/blog/blender-28-pro-sofa-modeling-guide-part-4-fabric-cushion-sim |
| Blender Artists, sofa product visualisation with animation | A sofa product film rendered in Cycles, colour changed in post | https://blenderartists.org/t/sofa-product-visualization/1331736 |
| Blender Artists, "Soft and simple" | A leather sofa in a plain modern interior, Cycles, 2048 samples | https://blenderartists.org/t/soft-and-simple/1657396 |
| Orlo sofa model, fabric and leather variants | The leather version has its own stitching, panel seams and edge detail: fabric and leather are not the same model recoloured | https://lauracatherinewhitty.artstation.com/projects/6Ll96O |

Not researched in this pass: automotive configurators, eyewear, watches, product reveal commercials, luxury
e-commerce. Section 5 of the directive (other categories) is answered below by how the pipeline is built, not by
references.

## What these references have in common (our reading, not a measurement)
- The product is large in the frame and the room is quiet, but never empty: a few real objects, real light.
- Light has a direction: a window, a lamp. Shadows fall across the product.
- The close-up shows how it is made: seams, piping, stitches, the grain of leather.
- Leather and fabric versions differ in construction, not only in colour.

## Asset libraries

| Library | Licence | What we found | Decision |
| --- | --- | --- | --- |
| Poly Haven | CC0 for every asset: any use, commercial included, no attribution required (https://polyhaven.com/license) | 522 models, 85 of them furniture. Its sofas are classical (tufted, carved). **No contemporary modular sofa.** Good scanned fabrics, leathers, woods, plasters, stone, lighting environments and small props | **Used** for materials, lighting and props: 30 assets, each listed with its authors in `packages/creative/blender/asset-manifest.json` |
| ambientCG | Public interface reachable; the site states CC0. Not verified asset by asset because none was used | Materials | Not used yet |
| BlenderKit | Needs an account and its key; licences differ per asset (royalty free or CC0) | Not searched | **Needs the Founder's account.** Each asset's licence would be checked before use |
| Sketchfab | Needs an account and its token to download; licences differ per model (many CC-BY: attribution required; some forbid commercial use) | Not searched | **Needs the Founder's account.** Same rule |
| Paid marketplaces | Royalty-free licences, a few euros to a few hundred per model | A professional modular sofa model would come from here | **Nothing bought.** A purchase needs approval |

## The sofa: where the model comes from
No free library we could reach has a contemporary modular sofa, so the sofa was **modelled for this project** in
Blender, by script, with the techniques the references use: a frame with bevelled edges, cushions inflated by a
cloth simulation so they crease at their seams, piping along the edges, and rows of stitches laid on the
cushion surface. It is original and copies no manufacturer's design. Its materials are scanned CC0 textures.
This is better than primitive shapes and it is still **not** a manufacturer-grade model: a real product needs
either the client's own CAD or a model made or bought for it.

## Two renderers, one product
- **Marketing pictures and video: Blender with Cycles, offline.** Physically based materials, light from an
  environment picture plus a sun or lamps, soft shadows where things touch, depth of field, the AgX tone curve.
- **Interactive configurator: three.js in the browser**, loading the same sofa as a GLB file. Not built yet for
  the sofa: the model has to be unwrapped and its textures baked before it can leave Blender.
- Eevee, Blender's fast renderer, needs a graphics card and was not available on the test machine. It would cut
  the time of previews greatly on a machine that has one.
- Blender runs here as a Python library (`bpy` 5.3.1), on a server with no screen and no graphics card. That
  keeps it cloud-first: the same script runs in a container.

## Other product categories (section 5)
The pipeline is a recipe with three parts: a model (the client's CAD, a licensed model or one made for the job),
scanned materials, and a scene (light, set, camera moves). The sofa is the first recipe. A kitchen, a watch or a
car needs its own model and its own scene; nothing in the code is specific to furniture except `sofa.py`.
Categories are chosen when a real model with a verified licence is in hand.
