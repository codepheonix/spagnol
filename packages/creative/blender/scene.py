"""Three visual directions for the same original sofa: A daylight living room, B studio product film, C evening room.
usage: python scene.py <A|B|C> <shot> <out.png> [--res 1080x1920] [--samples 96] [--frames a:b:step --dir folder]"""
import sys, time, math, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, sofa
from mathutils import Vector
A = sofa.A

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default

def world(hdr, strength=1.0, rot=0.0):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links
    env = N.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(f"{A}/hdr/{hdr}.hdr")
    tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (0, 0, rot)
    L.new(tc.outputs["Generated"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], env.inputs["Vector"]); L.new(env.outputs["Color"], N["Background"].inputs["Color"])
    N["Background"].inputs["Strength"].default_value = strength
    return w

def box(name, size, loc, mat):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.active_object; o.name = name; o.scale = size; o.location = loc
    bpy.ops.object.transform_apply(scale=True); sofa.assign(o, mat); return o

def prop(mid, loc, rot=0.0, scale=1.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{A}/mod/{mid}/{mid}.gltf")
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(mid + "_root", None); bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, rot); root.scale = (scale,) * 3
    return root

def light(kind, name, loc, energy, color=(1, 1, 1), size=1.0, target=None, angle=None):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    if kind == "AREA": d.size = size
    if kind == "SUN" and angle is not None: d.angle = angle
    if kind == "POINT": d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); bpy.context.scene.collection.objects.link(o); o.location = loc
    if target is not None: o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o

def camera(loc, target, lens=35, fstop=None, focus=None):
    s = bpy.context.scene; c = bpy.data.cameras.new("cam"); o = bpy.data.objects.new("cam", c); s.collection.objects.link(o); s.camera = o
    c.lens = lens; c.sensor_fit = "VERTICAL"; c.sensor_height = 36
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    return o

FABRIC = lambda: {"upholstery": sofa.pbr("cream_weave", "poly_wool_herringbone", size=0.22, sheen=0.35, bump=0.9, recolor=(0.95, 0.80, 0.58, 2.0)), "trim": sofa.pbr("cream_trim", "poly_wool_herringbone", size=0.2, sheen=0.3, recolor=(0.84, 0.69, 0.47, 2.0)), "thread": sofa.plain("thread_c", (0.55, 0.48, 0.38), 0.8)}
LEATHER = lambda: {"upholstery": sofa.pbr("brown_leather", "brown_leather", size=0.55, coat=0.12, bump=0.55, rough_mul=0.85), "trim": sofa.pbr("leather_trim", "brown_leather", size=0.4, coat=0.1, tint=(0.75, 0.72, 0.7)), "thread": sofa.plain("thread_l", (0.80, 0.62, 0.38), 0.75)}
LEGS = {"metal": lambda: sofa.plain("black_metal", (0.015, 0.015, 0.017), 0.38, 1.0), "oak": lambda: sofa.pbr("oak", "oak_veneer_01", size=0.5, coat=0.15, bump=0.1)}

def build(direction, material="fabric", layout="straight", legs="metal", pillows=True, custom=None):
    s = sofa.clean()
    if custom: custom()   # the caller builds the product itself (transform.py does, to change it on camera)
    else:
        mats = {**(FABRIC() if material == "fabric" else LEATHER()), "legs": LEGS[legs]()}
        sofa.build_sofa(mats, layout)
    if direction == "A":   # a living room by day: sun through a tall window, pale walls, oak floor
        world("kloofendal_48d_partly_cloudy_puresky", 0.9, 1.2)
        box("ceiling", (10.4, 12, 0.1), (1.8, -2, 3.25), sofa.plain("ceiling", (0.9, 0.89, 0.86), 0.7))
        floor = box("floor", (14, 12, 0.1), (0, -2, -0.05), sofa.pbr("floor", "laminate_floor_02", size=2.2, coat=0.1, bump=0.15, rough_mul=0.8))
        wall = sofa.pbr("wall", "painted_plaster_wall", size=2.5, bump=0.25, recolor=(0.95, 0.92, 0.86, 2.3))
        box("back", (14, 0.2, 3.4), (0, 0.72, 1.7), wall); box("skirt", (14, 0.03, 0.09), (0, 0.61, 0.045), sofa.plain("skirt", (0.9, 0.88, 0.84), 0.5))
        x = -3.4  # the window wall on the left: piers, a sill, a lintel and slim dark frames
        box("pier1", (0.2, 1.4, 3.4), (x, 0.02, 1.7), wall); box("pier2", (0.2, 6, 3.4), (x, -6.6, 1.7), wall); box("sill", (0.2, 3.0, 0.25), (x, -2.1, 0.125), wall); box("lintel", (0.2, 3.0, 0.5), (x, -2.1, 3.15), wall)
        fr = sofa.plain("frame", (0.03, 0.03, 0.03), 0.45, 0.6)
        for y in (-3.58, -2.84, -2.1, -1.36, -0.62): box("mull", (0.05, 0.04, 2.65), (x, y, 1.575), fr)
        box("trans", (0.05, 3.0, 0.04), (x, -2.1, 2.2), fr)
        light("SUN", "sun", (-12.1, -5.5, 8.6), 9.0, (1.0, 0.93, 0.82), target=(-0.5, -0.3, 0.6), angle=0.012)
        light("AREA", "bounce", (1.5, -5.5, 2.4), 260, (1.0, 0.97, 0.93), 5, target=(0, -0.4, 0.6))
        rug = box("rug", (3.9, 2.6, 0.012), (0.15, -1.25, 0.006), sofa.pbr("rug", "poly_wool_herringbone", size=0.35, sheen=0.3, bump=1.0, recolor=(0.50, 0.42, 0.34, 2.0)))
        prop("modern_coffee_table_01", (0.35, -1.55, 0.012), 0.5); prop("ceramic_vase_03", (0.3, -1.5, 0.44), 0.3)
        prop("potted_plant_04", (3.2, 0.15, 0), 0.6, 1.7); prop("side_table_01", (-2.1, -0.1, 0), 0.2); prop("ceramic_vase_01", (-2.1, -0.1, 0.56), 0)
        box("shelf", (2.7, 0.24, 0.035), (-0.2, 0.5, 1.72), sofa.pbr("shelf_oak", "oak_veneer_01", size=0.8, coat=0.1, bump=0.1))
        prop("ceramic_vase_01", (-1.15, 0.5, 1.7375), 0.4); prop("ceramic_vase_03", (-0.75, 0.5, 1.7375), 1.2); prop("potted_plant_01", (0.75, 0.5, 1.7375), 0.3, 0.8)
    elif direction == "B":  # a product film set: one seamless backdrop, a soft key and a rim light
        world("studio_small_08", 0.12, 2.4)
        bd = sofa.plain("backdrop", (0.085, 0.075, 0.068), 0.55)
        import bmesh
        me = bpy.data.meshes.new("cove"); bm = bmesh.new(); R = 2.2; n = 18; prof = [(-14, 0.0)] + [(2.4 + R * math.sin(math.pi / 2 * i / n), R - R * math.cos(math.pi / 2 * i / n)) for i in range(n + 1)] + [(2.4 + R, 9)]
        rows = [[bm.verts.new((xx, y, z)) for (y, z) in prof] for xx in (-15, 15)]
        for i in range(len(prof) - 1): bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
        bm.to_mesh(me); bm.free(); cove = bpy.data.objects.new("cove", me); s.collection.objects.link(cove); sofa.assign(cove, bd)
        for p in me.polygons: p.use_smooth = True
        light("AREA", "key", (-2.6, -2.6, 3.8), 1500, (1.0, 0.95, 0.88), 2.6, target=(0, -0.1, 0.5))
        light("AREA", "rim", (3.2, 1.9, 2.3), 900, (1.0, 0.86, 0.7), 1.2, target=(0.4, 0, 0.6))
        light("AREA", "fill", (3.0, -4.5, 1.0), 110, (0.85, 0.92, 1.0), 4, target=(0, 0, 0.5))
        light("AREA", "wash", (0, 1.2, 0.3), 220, (1.0, 0.8, 0.6), 3.5, target=(0, 4, 2.2))
    else:  # evening: stone floor, a wall of dark wood, a warm lamp, the last light from the window side
        world("belfast_sunset_puresky", 0.2, 0.4)
        box("ceilingC", (14, 12, 0.1), (0, -2, 3.25), sofa.plain("ceilingC", (0.5, 0.47, 0.43), 0.7))
        box("floorC", (14, 12, 0.1), (0, -2, -0.05), sofa.pbr("stone", "marble_01", size=1.8, coat=0.25, bump=0.2, rough_mul=0.7, tint=(0.55, 0.5, 0.45)))
        wood = sofa.pbr("panel", "walnut_veneer_02", size=1.4, coat=0.2, bump=0.12, tint=(0.11, 0.07, 0.048), rough_mul=0.9)
        box("backC", (14, 0.2, 3.4), (0, 0.76, 1.7), wood)
        for i in range(-12, 13): box("groove", (0.012, 0.012, 3.4), (i * 0.58, 0.655, 1.7), sofa.plain("groove", (0.02, 0.015, 0.012), 0.6))
        light("AREA", "window", (-5.5, -2.8, 2.0), 700, (1.0, 0.66, 0.42), 2.6, target=(0.2, -0.3, 0.6))
        brass = sofa.plain("brass", (0.55, 0.38, 0.16), 0.3, 1.0)
        box("lampstem", (0.016, 0.016, 1.5), (3.1, 0.3, 0.75), brass); box("lampfoot", (0.3, 0.3, 0.02), (3.1, 0.3, 0.01), brass)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.16, location=(3.1, 0.3, 1.6)); sh = bpy.context.active_object
        gm = bpy.data.materials.new("glow"); gm.use_nodes = True; e = gm.node_tree.nodes.new("ShaderNodeEmission"); e.inputs["Color"].default_value = (1.0, 0.72, 0.42, 1); e.inputs["Strength"].default_value = 14
        gm.node_tree.links.new(e.outputs[0], gm.node_tree.nodes["Material Output"].inputs["Surface"]); sofa.assign(sh, gm)
        light("POINT", "lamp", (3.1, 0.3, 1.6), 260, (1.0, 0.74, 0.46), 0.17)
        light("AREA", "ceil", (0.5, -2.6, 3.1), 60, (1.0, 0.84, 0.68), 4, target=(0, -0.6, 0.4))
        prop("modern_coffee_table_01", (0.35, -1.55, 0), 0.5); prop("ceramic_vase_01", (0.3, -1.5, 0.43), 0); prop("potted_plant_04", (-2.4, 0.15, 0), 0.6, 1.7)
    return s

SHOTS = {  # where the camera stands, what it looks at, the lens, and for close-ups the aperture
    "hero": ((3.3, -4.5, 1.1), (0.05, -0.5, 0.86), 40, None),
    "evening": ((3.0, -4.1, 1.0), (0.1, -0.4, 0.8), 40, None),
    "low": ((3.3, -3.7, 0.62), (0.05, -0.2, 0.66), 37, None),
    "macro": ((-0.52, -1.3, 0.80), (-0.78, -0.47, 0.475), 85, 4.0),
    "weave": ((-0.62, -0.92, 0.70), (-0.8, -0.47, 0.475), 85, 5.6),
    "high": ((-2.75, -4.9, 2.4), (0.3, -0.55, 0.55), 24, None),
}

def setup(s, res, samples):
    s.render.engine = "CYCLES"; c = s.cycles; c.device = "CPU"; c.samples = samples; c.use_adaptive_sampling = arg("--adaptive", "0.03") != "off"; c.adaptive_threshold = float(arg("--adaptive", "0.03")) if arg("--adaptive", "0.03") != "off" else 0.01
    c.use_denoising = arg("--denoise", "yes") == "yes"; c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 4; c.caustics_reflective = False; c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y = res; s.render.threads_mode = "FIXED"; s.render.threads = int(arg("--threads", "2"))
    s.render.image_settings.file_format = "PNG"
    if arg("--engine"): s.render.engine = arg("--engine")
    try: s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    except Exception as e: print("look:", e)

if __name__ == "__main__":
    direction, shot, out = sys.argv[1], sys.argv[2], sys.argv[3]
    res = tuple(int(x) for x in arg("--res", "1080x1920").split("x")); samples = int(arg("--samples", "96"))
    t = time.time()
    s = build(direction, arg("--material", "fabric"), arg("--layout", "straight"), arg("--legs", "metal"), pillows=arg("--pillows", "yes") == "yes")
    loc, tgt, lens, fstop = SHOTS[shot]; cam = camera(loc, tgt, lens, fstop)
    s.view_settings.exposure = float(arg("--exposure", "0"))
    setup(s, res, samples); print("built", round(time.time() - t, 1), "s")
    fr = arg("--frames")
    if fr:  # a slow move towards the subject: the camera travels along the line to its target
        a, b, n = (float(x) for x in fr.split(":")); n = int(n); d = arg("--dir"); os.makedirs(d, exist_ok=True)
        for i in range(n):
            k = a + (b - a) * (i / max(1, n - 1)); ease = k * k * (3 - 2 * k)
            cam.location = Vector(loc) + (Vector(tgt) - Vector(loc)) * 0.22 * ease + Vector((-0.5 * ease, 0, 0.05 * ease))
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
            s.render.filepath = f"{d}/f{i:04d}.png"; t1 = time.time(); bpy.ops.render.render(write_still=True); print("frame", i, round(time.time() - t1, 1), "s", flush=True)
    else:
        s.render.filepath = out; t1 = time.time(); bpy.ops.render.render(write_still=True); print("rendered", round(time.time() - t1, 1), "s")
