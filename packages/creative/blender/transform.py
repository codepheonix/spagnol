"""A product that changes on camera: its finish sweeps across it, a module arrives and the layout becomes an L,
the legs change, cushions are added. The same controls serve any product built from parts with two finishes.
usage: python transform.py <B|C> <frames folder> [--res 432x768] [--samples 20] [--only S4]"""
import sys, os, math, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, sofa, scene
from mathutils import Vector

FAB = dict(tid="poly_wool_herringbone", size=0.22, sheen=0.35, bump=0.9, recolor=(0.95, 0.80, 0.58, 2.0))
LEA = dict(tid="brown_leather", size=0.55, coat=0.12, bump=0.55, rough_mul=0.85)
R = {}

def product():
    up = sofa.dual("upholstery", FAB, LEA); trim = sofa.dual("trim", {**FAB, "size": 0.2, "recolor": (0.84, 0.69, 0.47, 2.0)}, {**LEA, "size": 0.4, "tint": (0.75, 0.72, 0.7)})
    thread = sofa.dual("thread", dict(color=(0.55, 0.48, 0.38), rough=0.8), dict(color=(0.80, 0.62, 0.38), rough=0.75))
    legs = sofa.dual("legs", dict(color=(0.015, 0.015, 0.017), rough=0.38, metal=1.0), dict(tid="oak_veneer_01", size=0.5, coat=0.15, bump=0.1), sweep=False)
    mats = {"upholstery": up, "trim": trim, "thread": thread, "legs": legs}; W = sofa.SEAT_W
    sofa.module("m1", "seat", mats, (-W, 0, 0), arm="left"); sofa.module("m2", "seat", mats, (0, 0, 0)); sofa.module("m3", "seat", mats, (W, 0, 0))
    R["arm"] = sofa.arm_unit("armR", mats, (W + W / 2 + 0.1, 0, 0)); R["arm_x"] = W + W / 2 + 0.1
    R["chaise"], _ = sofa.module("m4", "chaise", mats, (2 * W, 0, 0), arm="right")
    acc = sofa.pbr("accent", "poly_wool_herringbone", size=0.2, sheen=0.4, bump=0.9, recolor=(0.62, 0.27, 0.12, 2.0)); R["pillows"] = []
    for i, (x, rz) in enumerate(((-W - 0.2, 0.25), (-W + 0.22, -0.2))):
        p, tr = sofa.cushion(f"pillow{i}", 0.44, 0.44, 0.1, pressure=7, pin=None, shrink=-0.06, stitch=False)
        sofa.assign(p, acc if i == 0 else up); sofa.assign(tr[0], trim)
        p.rotation_euler = (math.radians(70), 0, rz); p.location = (x, -0.06, sofa.LEG_H + sofa.BASE_H + 0.2 + 0.2); R["pillows"].append(p)
    R["sweep"] = [up, trim, thread]; R["legs"] = legs

ease = lambda u: u * u * (3 - 2 * u)
clamp = lambda x: max(0.0, min(1.0, x))
def apply(st):
    """st: finish (-3 fabric … 3 leather, in metres across the product), layout 0 straight … 1 L, legs 0 metal … 1 oak, pillows 0 … 1."""
    for m in R["sweep"]: sofa.set_change(m, st["finish"])
    sofa.set_change(R["legs"], st["legs"])
    a = ease(clamp(st["layout"] / 0.45)); R["arm"].location.x = R["arm_x"] + 4.5 * a; R["arm"].hide_render = a >= 1
    c = ease(clamp((st["layout"] - 0.3) / 0.7)); R["chaise"].location.y = -3.6 * (1 - c); R["chaise"].location.z = 0.0
    for o in [R["chaise"], *R["chaise"].children_recursive]: o.hide_render = st["layout"] <= 0.3
    for o in [R["arm"], *R["arm"].children_recursive]: o.hide_render = a >= 1
    for i, p in enumerate(R["pillows"]):
        k = ease(clamp(st["pillows"] * 1.6 - i * 0.6)); p.scale = (max(k, 1e-4),) * 3
        for o in [p, *p.children_recursive]: o.hide_render = k <= 0.001

# name, direction, frames, camera from, camera to, target, lens, f-stop, what changes while it plays
SEGMENTS = [
    ("S1", "B", 18, (3.3, -3.7, 0.62), (2.9, -3.35, 0.62), (0.05, -0.2, 0.66), 37, None, lambda u: dict(finish=-3, layout=0, legs=0, pillows=0)),
    ("S2", "B", 24, (1.7, -4.7, 1.0), (0.7, -4.8, 1.0), (0.0, -0.1, 0.62), 38, None, lambda u: dict(finish=-2.3 + 4.9 * u, layout=0, legs=0, pillows=0)),
    ("S3", "B", 14, (-0.52, -1.3, 0.80), (-0.40, -1.27, 0.78), (-0.78, -0.47, 0.475), 85, 4.0, lambda u: dict(finish=3, layout=0, legs=0, pillows=0)),
    ("S4", "B", 30, (-2.5, -5.0, 2.4), (-2.1, -5.0, 2.25), (0.5, -0.75, 0.45), 31, None, lambda u: dict(finish=3, layout=clamp(u * 1.15), legs=0, pillows=0)),
    ("S5", "B", 22, (0.6, -3.1, 0.5), (0.0, -3.0, 0.62), (-0.75, -0.3, 0.55), 34, None, lambda u: dict(finish=3, layout=1, legs=clamp(u * 2.2), pillows=clamp(u * 2 - 0.8))),
    ("S6", "C", 24, (3.0, -4.3, 1.05), (2.6, -3.8, 1.0), (0.45, -0.5, 0.8), 32, None, lambda u: dict(finish=3, layout=1, legs=1, pillows=1)),
]

if __name__ == "__main__":
    direction, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    res = tuple(int(x) for x in scene.arg("--res", "432x768").split("x")); only = scene.arg("--only"); still = scene.arg("--still")
    t = time.time(); s = scene.build(direction, custom=product); scene.setup(s, res, int(scene.arg("--samples", "20")))
    s.render.use_persistent_data = True   # the scene is kept in memory between frames: only what moved is rebuilt
    cam = scene.camera((0, -5, 1), (0, 0, 0.6), 35); print("built", round(time.time() - t, 1), "s", flush=True)
    n0 = 0
    for name, d, n, a, b, tgt, lens, fstop, state in SEGMENTS:
        if d == direction and (not only or only == name):
            cam.data.lens = lens; cam.data.dof.use_dof = bool(fstop)
            if fstop: cam.data.dof.aperture_fstop = fstop
            for i in ([int(float(still) * (n - 1))] if still else range(n)):
                u = i / max(1, n - 1); apply(state(u))
                cam.location = Vector(a).lerp(Vector(b), ease(u)); cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
                if fstop: cam.data.dof.focus_distance = (Vector(tgt) - cam.location).length
                s.render.filepath = f"{out}/{name}_{i:03d}.png" if still else f"{out}/f{n0 + i:04d}.png"
                t1 = time.time(); bpy.ops.render.render(write_still=True); print(name, i, round(time.time() - t1, 1), "s", flush=True)
        n0 += n
