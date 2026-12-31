"""Shared pieces for building the TVs in Blender. The screen is 16 x 9 units around the origin and the camera looks
at it dead straight, so it's always the same rectangle in the picture: the middle 16/28.8 of it.
Each lamp group is rendered by itself: the page adds them up, so they can flicker or take the colour of what's on."""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, noise
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "."
SCALE = int(argv[1]) if len(argv) > 1 else 25
SAMPLES = int(argv[2]) if len(argv) > 2 else 48
ONLY = argv[3].split(",") if len(argv) > 3 else None
W, H, VW, VH = 16.0, 9.0, 28.8, 16.2
groups = {}

def start(cam_z=1.6, dist=40):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"; s.cycles.samples = SAMPLES; s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"; s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 2880, 1620, SCALE
    s.view_settings.view_transform = "Standard"
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
    c = bpy.data.cameras.new("cam"); o = bpy.data.objects.new("cam", c); s.collection.objects.link(o)
    o.location = (0, -dist, cam_z); o.rotation_euler = (math.pi / 2, 0, 0)
    c.lens = 36 * dist / VW; c.shift_y = -cam_z / VW; c.clip_end = 500
    s.camera = o
    return s

def link(o, mat=None):
    if o.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(o)
    if mat: o.data.materials.append(mat)
    return o

def smooth(o, angle=40):
    for p in o.data.polygons: p.use_smooth = True
    m = o.modifiers.new("ws", "WEIGHTED_NORMAL"); m.keep_sharp = True
    return o

def mesh(name, verts, faces, mat=None, sm=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = link(bpy.data.objects.new(name, me), mat)
    if sm:
        for p in me.polygons: p.use_smooth = True
    return o

def box(x0, x1, y0, y1, z0, z1, mat=None, bevel=.08, seg=4):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh("box", v, f, mat)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.harden_normals = False
        o.modifiers.new("w", "WEIGHTED_NORMAL")
    return o

def rrect(w, h, r, n=14, cx=0, cz=0):
    """Rounded rectangle, w x h, as a list of (x, z)."""
    p = []
    for (sx, sz, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            p.append((cx + sx * (w / 2 - r) + r * math.cos(a), cz + sz * (h / 2 - r) + r * math.sin(a)))
    return p

def plate(outer, holes, y, depth, mat=None, bevel=.06, res=4):
    """A flat piece cut out along `outer` with `holes`, front at y, going back by depth."""
    c = bpy.data.curves.new("plate", "CURVE"); c.dimensions = "2D"; c.fill_mode = "BOTH"
    for pts in [outer, *holes]:
        s = c.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for q, (x, z) in zip(s.points, pts): q.co = (x, z, 0, 1)
    c.extrude = depth / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = res; c.offset = -bevel
    o = link(bpy.data.objects.new("plate", c), mat)
    o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y + depth / 2, 0)
    return o

def sweep(path, profile, mat=None, closed=True, y=0):
    """A moulding: `profile` [(out, forward)] carried round `path` [(x, z)]."""
    n, m = len(path), len(profile); v = []; f = []
    for i, (x, z) in enumerate(path):
        a = Vector(path[(i - 1) % n] if closed or i else path[i]); b = Vector(path[(i + 1) % n] if closed or i < n - 1 else path[i])
        t = (b - a).normalized(); nrm = Vector((t.y, -t.x))
        for (o, d) in profile: v.append((x + nrm.x * o, y - d, z + nrm.y * o))
    for i in range(n if closed else n - 1):
        for j in range(m - 1):
            f.append((i * m + j, i * m + j + 1, ((i + 1) % n) * m + j + 1, ((i + 1) % n) * m + j))
    o = mesh("sweep", v, f, mat)
    o.modifiers.new("w", "WEIGHTED_NORMAL")
    return o

def lathe(profile, at=(0, 0, 0), mat=None, n=48, axis="z", scale=1):
    """`profile` [(radius, height)] turned round the z axis (or pointing at us, axis "y")."""
    v, f, m = [], [], len(profile)
    for i in range(n):
        a = 2 * math.pi * i / n
        for (r, h) in profile:
            p = (r * math.cos(a), r * math.sin(a), h) if axis == "z" else (r * math.cos(a), -h, r * math.sin(a))
            v.append([at[k] + p[k] * scale for k in range(3)])
    for i in range(n):
        for j in range(m - 1): f.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + j + 1, i * m + j + 1))
    return mesh("lathe", v, f, mat)

def tube(pts, r, mat=None, taper=None, res=6, closed=False):
    c = bpy.data.curves.new("tube", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True
    s = c.splines.new("NURBS"); s.points.add(len(pts) - 1); s.order_u = min(4, len(pts)); s.use_endpoint_u = not closed; s.use_cyclic_u = closed; s.resolution_u = 10
    for i, (q, p) in enumerate(zip(s.points, pts)): q.co = (*p, 1); q.radius = taper(i / max(1, len(pts) - 1)) if taper else 1
    return link(bpy.data.objects.new("tube", c), mat)

def ball(at, r, mat=None, sub=5, squash=(1, 1, 1), bumps=0, freq=1, seed=0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        k = 1 + (bumps * noise.noise(v.co * freq + Vector((seed, 0, 0))) if bumps else 0)
        v.co = Vector((v.co.x * r * squash[0] * k, v.co.y * r * squash[1] * k, v.co.z * r * squash[2] * k))
    me = bpy.data.meshes.new("ball"); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new("ball", me), mat); o.location = at
    for p in me.polygons: p.use_smooth = True
    return o

# ---------- What things are made of ----------
def mat(name, color=(.5, .5, .5), rough=.5, metal=0, coat=0, sss=0, emit=None, strength=0, sheen=0, bump=None, trans=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n["Principled BSDF"]; i = b.inputs
    i["Base Color"].default_value = (*color, 1); i["Roughness"].default_value = rough; i["Metallic"].default_value = metal
    i["Coat Weight"].default_value = coat; i["Coat Roughness"].default_value = .12
    if sss: i["Subsurface Weight"].default_value = sss; i["Subsurface Radius"].default_value = (1, .45, .25); i["Subsurface Scale"].default_value = .35
    if sheen: i["Sheen Weight"].default_value = sheen; i["Sheen Roughness"].default_value = .4
    if trans: i["Transmission Weight"].default_value = trans
    if emit: i["Emission Color"].default_value = (*emit, 1); i["Emission Strength"].default_value = strength
    if bump:
        scale, amount = bump; t = m.node_tree
        tc, nz, bp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeBump")
        nz.inputs["Scale"].default_value = scale; nz.inputs["Detail"].default_value = 6; bp.inputs["Strength"].default_value = amount; bp.inputs["Distance"].default_value = .1
        t.links.new(tc.outputs["Object"], nz.inputs["Vector"]); t.links.new(nz.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], i["Normal"])
    return m

def wood(name, dark, light, along="x", rough=.38, coat=.35, scale=1.0, bump=.25):
    """Grain that runs along x or z; `along` is in the world, so it carries on from piece to piece."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; b = n["Principled BSDF"]
    geo, mp, a, fine, ramp, bp, mix = (n.new("ShaderNode" + k) for k in ("NewGeometry", "Mapping", "TexNoise", "TexNoise", "ValToRGB", "Bump", "Mix"))
    s = (.16, .9, 1.5) if along == "x" else (1.5, .9, .16)
    mp.inputs["Scale"].default_value = [k * scale for k in s]
    a.inputs["Scale"].default_value = 1.6; a.inputs["Detail"].default_value = 9; a.inputs["Roughness"].default_value = .62; a.inputs["Distortion"].default_value = 1.7
    fine.inputs["Scale"].default_value = 17; fine.inputs["Detail"].default_value = 4
    ramp.color_ramp.elements[0].position = .32; ramp.color_ramp.elements[0].color = (*dark, 1)
    ramp.color_ramp.elements[1].position = .7; ramp.color_ramp.elements[1].color = (*light, 1)
    mix.data_type = "FLOAT"; mix.inputs[0].default_value = .35
    t.links.new(geo.outputs["Position"], mp.inputs["Vector"])
    for k in (a, fine): t.links.new(mp.outputs[0], k.inputs["Vector"])
    t.links.new(a.outputs[0], mix.inputs[2]); t.links.new(fine.outputs[0], mix.inputs[3]); t.links.new(mix.outputs[0], ramp.inputs[0])
    t.links.new(ramp.outputs[0], b.inputs["Base Color"]); t.links.new(mix.outputs[0], bp.inputs["Height"])
    bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .06; t.links.new(bp.outputs[0], b.inputs["Normal"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .18
    return m

# ---------- Light ----------
def lamp(group, kind, at, color, power, size=1, to=None, spread=None):
    l = bpy.data.lights.new("l", kind); l.color = color; l.energy = power
    if kind == "AREA": l.size = size
    elif kind != "SUN": l.shadow_soft_size = size
    if kind == "SPOT": l.spot_size = math.radians(spread or 50); l.spot_blend = .6
    if kind == "SUN": l.angle = math.radians(size)
    o = link(bpy.data.objects.new("lamp", l)); o.location = at
    if to is not None: o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    groups.setdefault(group, []).append(o); return o

def glow(group, o, m, strength):
    """A thing that shines by itself; dark while another group is rendered."""
    groups.setdefault(group, []).append((m, strength)); return o

def screen(radius=.5, y=.25, power=5.0):
    """The glass, and the light the picture throws. Black to the camera: the page puts the picture there."""
    m = mat("screen", (0, 0, 0), .5, emit=(1, 1, 1), strength=power)
    o = plate(rrect(W + .3, H + .3, radius), [], y, .1, m, .01); o.visible_camera = True
    n = m.node_tree.nodes; lp, mx = n.new("ShaderNodeLightPath"), n.new("ShaderNodeMath"); mx.operation = "MULTIPLY"; mx.inputs[1].default_value = power
    inv = n.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1
    m.node_tree.links.new(lp.outputs["Is Camera Ray"], inv.inputs[1]); m.node_tree.links.new(inv.outputs[0], mx.inputs[0]); m.node_tree.links.new(mx.outputs[0], n["Principled BSDF"].inputs["Emission Strength"])
    groups.setdefault("screen", []).append((mx, power)); return o

def seen(x, y, z):
    """Where a point lands in the picture, in screen units from its middle."""
    c = bpy.context.scene.camera.location; f = -c.y / (y - c.y); return round(x * f, 3), round(c.z + (z - c.z) * f, 3)

def render(name):
    s = bpy.context.scene
    for g in list(groups):
        if ONLY and g not in ONLY: continue
        for k, things in groups.items():
            for t in things:
                if isinstance(t, tuple):
                    v = t[1] if k == g else 0
                    if hasattr(t[0], "operation"): t[0].inputs[1].default_value = v
                    else: t[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = v
                else: t.hide_render = k != g
        s.render.filepath = os.path.join(OUT, f"{name}-{g}.png"); bpy.ops.render.render(write_still=True)
