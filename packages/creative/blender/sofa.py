"""An original modular sofa, modelled the way upholstery is built: a frame, cushions inflated by a cloth
simulation so they crease at their seams, piping along the edges and rows of stitches. Materials are scanned
CC0 textures (Poly Haven). Nothing here copies a manufacturer's design: it is a plain contemporary low sofa.
Run inside Blender's Python (bpy)."""
import bpy, bmesh, math, os
from mathutils import Vector

A = os.environ.get("IGERALD_3D_ASSETS", os.path.expanduser("~/.cache/igerald-creative/assets"))
SEAT_W, SEAT_D, BASE_H, LEG_H = 0.96, 1.05, 0.15, 0.09


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    return s


def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def grid_box(name, w, d, h, seg):
    """A box cut into a regular grid, so cloth can bend everywhere."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    for axis, size in ((0, w), (1, d), (2, h)):
        n = max(1, round(size / seg))
        for i in range(1, n):
            co = [0, 0, 0]; co[axis] = -size / 2 + size * i / n
            no = [0, 0, 0]; no[axis] = 1
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me))


def cushion(name, w, d, h, pressure=5.0, seg=0.028, frames=18, pin="bottom", shrink=-0.035, piping=True, stitch=True):
    """A cushion: a grid box inflated as cloth. Returns the cushion and its trim (piping and stitches) as objects."""
    o = grid_box(name, w, d, h, seg)
    me = o.data
    top = [v.index for v in me.vertices if abs(v.co.z - h / 2) < 1e-5 and (abs(abs(v.co.x) - w / 2) < 1e-5 or abs(abs(v.co.y) - d / 2) < 1e-5)]
    if pin:
        g = o.vertex_groups.new(name="pin")
        ids = [v.index for v in me.vertices if (pin == "bottom" and v.co.z < -h / 2 + 1e-5) or (pin == "back" and v.co.y > d / 2 - 1e-5)]
        g.add(ids, 1.0, "REPLACE")
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    m = o.modifiers.new("cloth", "CLOTH"); c = m.settings
    c.quality = 6; c.mass = 0.3; c.tension_stiffness = 22; c.compression_stiffness = 22; c.shear_stiffness = 8; c.bending_stiffness = 1.2
    c.use_pressure = True; c.uniform_pressure_force = pressure; c.shrink_min = shrink
    c.effector_weights.gravity = 0.0
    if pin: c.vertex_group_mass = "pin"
    m.collision_settings.use_self_collision = False
    sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    bpy.ops.object.modifier_apply(modifier="cloth")
    sc.frame_set(1)
    sub = o.modifiers.new("sub", "SUBSURF"); sub.levels = 1; sub.render_levels = 2
    for p in o.data.polygons: p.use_smooth = True
    o.select_set(False)
    trims = []
    if piping or stitch:
        pts = [o.data.vertices[i].co.copy() for i in top]
        cen = sum(pts, Vector()) / len(pts)
        pts.sort(key=lambda p: math.atan2(p.y - cen.y, p.x - cen.x))
        if piping: trims.append(tube(name + "_pipe", pts, 0.0042))
        if stitch:
            # the row of stitches runs 14 mm inside the piping and lies on the cushion's surface, wherever the filling pushed it
            dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); inner = []
            for i, p in enumerate(pts):
                a, b = pts[i - 1], pts[(i + 1) % len(pts)]; t = (b - a); t.z = 0
                if t.length < 1e-6: continue
                nrm = Vector((-t.y, t.x, 0)).normalized()
                if nrm.dot(Vector((cen.x - p.x, cen.y - p.y, 0))) < 0: nrm = -nrm
                q = p + nrm * 0.014
                hit, loc, _, _ = ev.ray_cast(Vector((q.x, q.y, q.z + 0.25)), Vector((0, 0, -1)))
                inner.append(Vector((q.x, q.y, (loc.z if hit else q.z) + 0.0009)))
            for _ in range(4):  # round the corners of the row, as a sewing machine does
                inner = [(inner[i - 1] + inner[i] * 2 + inner[(i + 1) % len(inner)]) / 4 for i in range(len(inner))]
            trims.append(stitches(name + "_stitch", inner))
        for t in trims: t.parent = o
    return o, trims


def tube(name, pts, radius, cyclic=True):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = radius; cu.bevel_resolution = 3
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (q.x, q.y, q.z, 1)
    sp.use_cyclic_u = cyclic; sp.order_u = 3
    return link(bpy.data.objects.new(name, cu))


def stitches(name, pts, length=0.0045, gap=0.0028, r=0.0007):
    """Thread: one short raised dash after another along a closed line."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    n = len(pts); acc = 0.0; nxt = 0.0
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]; seg = (b - a); L = seg.length
        if L < 1e-6: continue
        u = seg / L; side = Vector((-u.y, u.x, 0)).normalized() * r
        while nxt < acc + L:
            s = a + u * (nxt - acc); e = s + u * min(length, acc + L - nxt + length * 0.5)
            up = Vector((0, 0, r * 1.4))
            vs = [bm.verts.new(s - side), bm.verts.new(s + side), bm.verts.new(e + side), bm.verts.new(e - side), bm.verts.new(s + up), bm.verts.new(e + up)]
            for f in ((0, 1, 4), (3, 5, 2), (0, 4, 5, 3), (1, 2, 5, 4)): bm.faces.new([vs[k] for k in f])
            nxt += length + gap
        acc += L
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return link(bpy.data.objects.new(name, me))


def soft_box(name, w, d, h, bevel=0.03):
    o = grid_box(name, w, d, h, max(w, d, h))
    b = o.modifiers.new("bev", "BEVEL"); b.width = bevel; b.segments = 5; b.limit_method = "ANGLE"
    s = o.modifiers.new("sub", "SUBSURF"); s.levels = 1; s.render_levels = 2
    for p in o.data.polygons: p.use_smooth = True
    return o


def leg(name, h, r0=0.016, r1=0.011):
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r1, radius2=r0, depth=h)
    o = bpy.context.active_object; o.name = name
    for p in o.data.polygons: p.use_smooth = True
    return o


def tex(path, colorspace="sRGB"):
    img = bpy.data.images.load(path, check_existing=True); img.colorspace_settings.name = colorspace
    return img


def chain(m, bsdf, tid, size=0.6, sheen=0.0, coat=0.0, bump=0.35, tint=None, rough_mul=1.0, recolor=None):
    """Wires one scanned material into a shader node. Projected from six sides, so no object needs unwrapping. size: metres one tile covers."""
    nt = m.node_tree; N = nt.nodes; L = nt.links
    tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / size,) * 3
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    d = f"{A}/tex/{tid}"
    def img(ch, cs):
        f = next((os.path.join(d, x) for x in os.listdir(d) if x.startswith(ch + ".")), None)
        if not f: return None
        n = N.new("ShaderNodeTexImage"); n.image = tex(f, cs); n.projection = "BOX"; n.projection_blend = 0.25
        L.new(mp.outputs["Vector"], n.inputs["Vector"]); return n
    col, rough, disp, ao = img("Diffuse", "sRGB"), img("Rough", "Non-Color"), img("Displacement", "Non-Color"), img("AO", "Non-Color")
    out = col.outputs["Color"]
    if recolor:  # keep the weave's light and dark, replace its colour (the scan is CC0, so it may be changed)
        bw = N.new("ShaderNodeRGBToBW"); L.new(out, bw.inputs["Color"])
        g = N.new("ShaderNodeMath"); g.operation = "MULTIPLY"; g.inputs[1].default_value = recolor[3] if len(recolor) > 3 else 2.0; L.new(bw.outputs["Val"], g.inputs[0])
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1.0
        L.new(g.outputs[0], mx.inputs["A"]); mx.inputs["B"].default_value = (*recolor[:3], 1); out = mx.outputs["Result"]
    if ao:
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 0.6
        L.new(out, mx.inputs["A"]); L.new(ao.outputs["Color"], mx.inputs["B"]); out = mx.outputs["Result"]
    if tint:
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1.0
        L.new(out, mx.inputs["A"]); mx.inputs["B"].default_value = (*tint, 1); out = mx.outputs["Result"]
    L.new(out, bsdf.inputs["Base Color"])
    if rough:
        mt = N.new("ShaderNodeMath"); mt.operation = "MULTIPLY"; mt.inputs[1].default_value = rough_mul; mt.use_clamp = True
        L.new(rough.outputs["Color"], mt.inputs[0]); L.new(mt.outputs[0], bsdf.inputs["Roughness"])
    if disp:
        b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = 0.004
        L.new(disp.outputs["Color"], b.inputs["Height"]); L.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Sheen Weight"].default_value = sheen; bsdf.inputs["Sheen Roughness"].default_value = 0.5
    bsdf.inputs["Coat Weight"].default_value = coat; bsdf.inputs["Coat Roughness"].default_value = 0.35
    return bsdf


def pbr(name, tid, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    chain(m, m.node_tree.nodes["Principled BSDF"], tid, **kw)
    return m


def dual(name, a, b, sweep=True, soft=0.35):
    """Two finishes on one object and a control named "change". With sweep, the second finish travels across the product
    from left to right as "change" goes from -3 to 3 (metres); without it, "change" from 0 to 1 blends the whole piece."""
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    def one(spec, node):
        if "tid" in spec: chain(m, node, **spec)
        else:
            node.inputs["Base Color"].default_value = (*spec["color"], 1); node.inputs["Roughness"].default_value = spec.get("rough", 0.4); node.inputs["Metallic"].default_value = spec.get("metal", 0.0)
        return node
    n1 = one(a, N["Principled BSDF"]); n2 = one(b, N.new("ShaderNodeBsdfPrincipled"))
    v = N.new("ShaderNodeValue"); v.name = "change"; v.outputs[0].default_value = -3.0 if sweep else 0.0
    if sweep:
        geo = N.new("ShaderNodeNewGeometry"); sep = N.new("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Position"], sep.inputs["Vector"])
        sub = N.new("ShaderNodeMath"); sub.operation = "SUBTRACT"; L.new(v.outputs[0], sub.inputs[0]); L.new(sep.outputs["X"], sub.inputs[1])
        div = N.new("ShaderNodeMath"); div.operation = "DIVIDE"; div.inputs[1].default_value = soft; div.use_clamp = True; L.new(sub.outputs[0], div.inputs[0]); fac = div.outputs[0]
    else:
        cl = N.new("ShaderNodeMath"); cl.operation = "MULTIPLY"; cl.inputs[1].default_value = 1.0; cl.use_clamp = True; L.new(v.outputs[0], cl.inputs[0]); fac = cl.outputs[0]
    mix = N.new("ShaderNodeMixShader"); L.new(fac, mix.inputs["Fac"]); L.new(n1.outputs["BSDF"], mix.inputs[1]); L.new(n2.outputs["BSDF"], mix.inputs[2])
    L.new(mix.outputs["Shader"], N["Material Output"].inputs["Surface"])
    return m


def set_change(m, value):
    m.node_tree.nodes["change"].outputs[0].default_value = value


def plain(name, color, rough=0.4, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m


def assign(o, mat):
    if o.type in ("MESH", "CURVE"):
        o.data.materials.clear(); o.data.materials.append(mat)


def module(name, kind, mats, loc=(0, 0, 0), rot=0.0, back=True, arm=None):
    """One piece of the sofa. kind: seat (with a back), corner (backs on two sides), chaise (longer, no back at the end), pouf."""
    root = bpy.data.objects.new(name, None); link(root)
    parts = {"upholstery": [], "trim": [], "legs": [], "thread": []}
    depth = SEAT_D * (1.55 if kind == "chaise" else 1.0)
    base = soft_box(name + "_base", SEAT_W, depth, BASE_H, 0.035); base.location = (0, -(depth - SEAT_D) / 2, LEG_H + BASE_H / 2); parts["upholstery"].append(base)
    back_t = 0.2
    sd = depth - (back_t + 0.02 if back and kind != "pouf" else 0.0)
    vary = 1 + 0.14 * math.sin(sum(map(ord, name)) * 1.7)   # no two cushions are filled quite alike
    seat, tr = cushion(name + "_seat", SEAT_W - 0.012, sd - 0.012, 0.21, pressure=4.2 * vary, pin="bottom", shrink=-0.035 - 0.012 * vary)
    seat.location = (0, -(depth - SEAT_D) / 2 - (depth - sd) / 2, LEG_H + BASE_H + 0.1 - 0.012); parts["upholstery"].append(seat)
    parts["trim"].append(tr[0]); parts["thread"].append(tr[1])
    if back and kind != "pouf":
        rail = soft_box(name + "_rail", SEAT_W, back_t, 0.44, 0.045); rail.location = (0, SEAT_D / 2 - back_t / 2, LEG_H + BASE_H + 0.22); parts["upholstery"].append(rail)
        bc, tr = cushion(name + "_back", SEAT_W - 0.05, 0.52, 0.19, pressure=6.5 / vary, pin=None, shrink=-0.05 - 0.01 * vary, stitch=False)
        bc.rotation_euler = (math.radians(78), 0, 0); bc.location = (0, SEAT_D / 2 - back_t - 0.125, LEG_H + BASE_H + 0.2 + 0.235); parts["upholstery"].append(bc); parts["trim"].append(tr[0])
    if kind == "corner":
        rail = soft_box(name + "_rail2", back_t, SEAT_D - back_t, 0.44, 0.045); rail.location = (-(SEAT_W / 2 - back_t / 2), -back_t / 2, LEG_H + BASE_H + 0.22); parts["upholstery"].append(rail)
    if arm:
        k = 1 if arm == "right" else -1
        a, tr = cushion(name + "_arm", 0.17, depth - 0.01, 0.36, pressure=1.1, pin="bottom", shrink=-0.015, stitch=True)
        a.location = (k * (SEAT_W / 2 + 0.1), -(depth - SEAT_D) / 2, LEG_H + BASE_H + 0.18 - 0.012); parts["upholstery"].append(a); parts["trim"].append(tr[0]); parts["thread"].append(tr[1])
        ab = soft_box(name + "_armbase", 0.2, depth, BASE_H, 0.035); ab.location = (k * (SEAT_W / 2 + 0.1), -(depth - SEAT_D) / 2, LEG_H + BASE_H / 2); parts["upholstery"].append(ab)
    x0, x1 = -SEAT_W / 2 + 0.07 - (0.2 if arm == "left" else 0), SEAT_W / 2 - 0.07 + (0.2 if arm == "right" else 0)
    for i, (x, y) in enumerate(((x0, SEAT_D / 2 - 0.08), (x1, SEAT_D / 2 - 0.08), (x0, SEAT_D / 2 - depth + 0.08), (x1, SEAT_D / 2 - depth + 0.08))):
        g = leg(f"{name}_leg{i}", LEG_H); g.location = (x, y, LEG_H / 2); parts["legs"].append(g)
    for k, mat in (("upholstery", mats["upholstery"]), ("trim", mats["trim"]), ("legs", mats["legs"]), ("thread", mats["thread"])):
        for o in parts[k]:
            assign(o, mat)
            if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, rot)
    return root, parts


def arm_unit(name, mats, loc, depth=SEAT_D, side=1):
    """An end arm that stands on its own feet, so it can leave or arrive when the layout changes."""
    root = bpy.data.objects.new(name, None); link(root)
    a, tr = cushion(name + "_arm", 0.17, depth - 0.01, 0.36, pressure=1.1, pin="bottom", shrink=-0.015, stitch=True)
    a.location = (0, -(depth - SEAT_D) / 2, LEG_H + BASE_H + 0.18 - 0.012)
    ab = soft_box(name + "_armbase", 0.2, depth, BASE_H, 0.035); ab.location = (0, -(depth - SEAT_D) / 2, LEG_H + BASE_H / 2)
    legs = []
    for i, y in enumerate((SEAT_D / 2 - 0.08, SEAT_D / 2 - depth + 0.08)):
        g = leg(f"{name}_leg{i}", LEG_H); g.location = (side * 0.04, y, LEG_H / 2); legs.append(g)
    for o, k in ((a, "upholstery"), (ab, "upholstery"), (tr[0], "trim"), (tr[1], "thread"), *((g, "legs") for g in legs)):
        assign(o, mats[k])
        if o.parent is None: o.parent = root
    root.location = loc
    return root


def build_sofa(mats, layout="straight"):
    """straight: arm, three seats, arm. l_shape: the same with the right end turned into a corner and a chaise coming forward."""
    mods = []
    xs = [-SEAT_W, 0, SEAT_W]
    mods.append(module("m1", "seat", mats, (xs[0], 0, 0), arm="left"))
    mods.append(module("m2", "seat", mats, (xs[1], 0, 0)))
    if layout == "straight":
        mods.append(module("m3", "seat", mats, (xs[2], 0, 0), arm="right"))
    else:
        mods.append(module("m3", "seat", mats, (xs[2], 0, 0)))
        mods.append(module("m4", "chaise", mats, (xs[2] + SEAT_W, 0, 0), arm="right"))
    return mods
