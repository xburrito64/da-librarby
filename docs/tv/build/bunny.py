"""Mochi's bunny, built and lit in Blender: blender -b --factory-startup -P docs/tv/build/bunny.py -- OUT SCALE SAMPLES [parts]
Everybody is a formula (melted together softly), turned into a fine mesh. Each part is rendered by itself, with everybody else still
standing there for the light, once per kind of light; the page (mochi/dough.js) adds the lights up and moves the parts.
Here x is right, y is up, z comes towards us, like in the page; Blender gets (x, -z, y). The picture is 16 x 9 units at z = 0."""
import bpy, math, os, sys, json, random, hashlib, warnings, numpy as np, openvdb
warnings.filterwarnings("ignore")
from mathutils import Vector, Matrix, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else "."); SCALE = float(argv[1]) if len(argv) > 1 else .3; SAMPLES = int(argv[2]) if len(argv) > 2 else 64
WHAT = argv[3].split(",") if len(argv) > 3 else ["look"]; LIGHTS = argv[4].split(",") if len(argv) > 4 and argv[4] != "all" else ["key", "low", "sky", "tv", "lamp"]
PPU = 160 * SCALE; VW, VH, D, EY, FL = 21.6, 12.15, 20.0, 1.1, -4.02
os.makedirs(OUT, exist_ok=True); F = np.float32
V = lambda x, y, z: Vector((x, -z, y))
lin = lambda h: np.array([((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)], F)

# ---------- Formulas ----------
def el(x, y, z, a, b, c):
    k = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2); q = np.sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2) + 1e-6
    return k * (k - 1) / q
def su(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def sm(a, b, k): return -su(-a, -b, k)
def cap(x, y, z, a, b, r, r2=None):
    u = np.array(b, F) - np.array(a, F); w = (x - a[0], y - a[1], z - a[2]); h = np.clip((w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / float(u @ u), 0, 1)
    return np.sqrt((w[0] - u[0] * h) ** 2 + (w[1] - u[1] * h) ** 2 + (w[2] - u[2] * h) ** 2) - (r if r2 is None else r + (r2 - r) * h)
def rbox(x, y, a, b, r): u = np.abs(x) - a + r; v = np.abs(y) - b + r; return np.minimum(np.maximum(u, v), 0) + np.hypot(np.maximum(u, 0), np.maximum(v, 0)) - r
def st(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mixc(a, b, u): return a + (np.asarray(b, F) - a) * np.asarray(u, F)[..., None]
def turn(x, y, z, yaw=0, pitch=0, roll=0):
    """The same place, seen by something turned this way (yaw to its left, pitch nods down)."""
    c, s = math.cos(yaw), math.sin(yaw); x, z = c * x - s * z, s * x + c * z
    c, s = math.cos(pitch), math.sin(pitch); y, z = c * y + s * z, -s * y + c * z
    c, s = math.cos(roll), math.sin(roll); return c * x + s * y, -s * x + c * y, z

def shape(name, f, lo, hi, h, col=None, mat=None, extra=None, at=(0, 0, 0)):
    # Meshes are kept: a formula that gives the same answers at 4000 places is the same formula.
    r = np.random.default_rng(1).random((4000, 3)).astype(F) * (np.array(hi, F) - lo) + np.array(lo, F); key = hashlib.md5(repr((lo, hi, h)).encode() + f(*r.T).astype(F).round(4).tobytes()).hexdigest(); keep = os.path.join(os.path.dirname(OUT), "bunny-mesh"); os.makedirs(keep, exist_ok=True); keep = os.path.join(keep, f"{name}-{key}.npz"); e = h * .5
    def grad(p): return np.stack([f(*(p + o).T) - f(*(p - o).T) for o in np.eye(3, dtype=F) * e], 1) / (2 * e)
    if os.path.exists(keep): k = np.load(keep); p, q, G = k["p"], k["q"], k["G"]
    else:
        n = [int(math.ceil((hi[i] - lo[i]) / h)) + 1 for i in range(3)]; ax = [np.arange(n[i], dtype=F) * h + lo[i] for i in range(3)]
        d = np.empty(n, F)
        for i in range(0, n[0], 24): X, Y, Z = np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing="ij"); d[i:i + 24] = f(X, Y, Z)
        g = openvdb.FloatGrid(4.0); g.copyFromArray(np.clip(d, -4 * h, 4 * h)); p, q = g.convertToQuads(0.0); p = p.astype(F) * h + np.array(lo, F)
        for _ in range(4):
            G = grad(p); p -= G * np.clip(f(*p.T) / np.maximum((G * G).sum(1), .05), -h, h)[:, None]
        G = grad(p); G /= np.linalg.norm(G, axis=1)[:, None] + 1e-9; np.savez(keep, p=p, q=q, G=G)
    P = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1); me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set("co", P.ravel())
    me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32)); me.update(calc_edges=True); me.validate()
    N = np.empty(len(P) * 3, F); me.vertices.foreach_get("normal", N)
    if (N.reshape(-1, 3) * np.stack([G[:, 0], -G[:, 2], G[:, 1]], 1)).sum() < 0: me.flip_normals()
    me.shade_smooth()
    if col is not None:
        c = np.broadcast_to(np.asarray(col(*p.T) if callable(col) else col, F), (len(p), 3)); a = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.concatenate([c, np.ones((len(p), 1), F)], 1).ravel())
    if extra: a = me.attributes.new("ear", "FLOAT", "POINT"); a.data.foreach_set("value", extra(*p.T).astype(F))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = V(*at)
    if mat: me.materials.append(mat)
    return o

# ---------- What they're made of ----------
def material(name, rough=.62, sss=.45, scale=.22, sheen=.35, coat=0, powder=.5, bump=.12, color=None, emit=None, power=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; b = n["Principled BSDF"]; i = b.inputs
    i["Roughness"].default_value = rough; i["Subsurface Weight"].default_value = sss; i["Subsurface Radius"].default_value = (1, .42, .34); i["Subsurface Scale"].default_value = scale
    i["Sheen Weight"].default_value = sheen; i["Sheen Roughness"].default_value = .45; i["Sheen Tint"].default_value = (1, .93, .93, 1); i["Coat Weight"].default_value = coat; i["Coat Roughness"].default_value = .1; i["Specular IOR Level"].default_value = .35
    def add(k, **kw):
        o = n.new("ShaderNode" + k)
        for a, v in kw.items(): setattr(o, a, v)
        return o
    if color is None: c = add("Attribute", attribute_name="Col").outputs["Color"]
    else: c = add("RGB"); c.outputs[0].default_value = (*color, 1); c = c.outputs[0]
    tc = add("TexCoord").outputs["Object"]
    if powder:   # rice flour: a breath of white, more of it on top
        a, d, geo, up, mu, mx = add("TexNoise"), add("TexNoise"), add("NewGeometry"), add("SeparateXYZ"), add("Math", operation="MULTIPLY"), add("Mix", data_type="RGBA")
        a.inputs["Scale"].default_value = 2.2; a.inputs["Detail"].default_value = 5; d.inputs["Scale"].default_value = 26; d.inputs["Detail"].default_value = 3
        r1, r2, r3 = (add("MapRange", interpolation_type="SMOOTHSTEP") for _ in range(3))
        for r, lo, hi, o1 in ((r1, .42, .72, 1), (r2, .5, .75, 1), (r3, -.3, .9, 1)): r.inputs[1].default_value = lo; r.inputs[2].default_value = hi; r.inputs[4].default_value = o1
        t.links.new(tc, a.inputs["Vector"]); t.links.new(tc, d.inputs["Vector"]); t.links.new(a.outputs[0], r1.inputs[0]); t.links.new(d.outputs[0], r2.inputs[0]); t.links.new(geo.outputs["Normal"], up.inputs[0]); t.links.new(up.outputs[2], r3.inputs[0])
        ad = add("Math", operation="MULTIPLY_ADD"); t.links.new(r2.outputs[0], ad.inputs[0]); ad.inputs[1].default_value = .55; t.links.new(r1.outputs[0], ad.inputs[2])
        t.links.new(ad.outputs[0], mu.inputs[0]); t.links.new(r3.outputs[0], mu.inputs[1]); m2 = add("Math", operation="MULTIPLY"); m2.inputs[1].default_value = powder * .42; t.links.new(mu.outputs[0], m2.inputs[0])
        t.links.new(m2.outputs[0], mx.inputs[0]); t.links.new(c, mx.inputs[6]); mx.inputs[7].default_value = (1, .955, .945, 1); c = mx.outputs[2]
    t.links.new(c, i["Base Color"])
    if bump:
        a, d, bp, s = add("TexNoise"), add("TexNoise"), add("Bump"), add("Math", operation="MULTIPLY_ADD"); a.inputs["Scale"].default_value = 1.3; a.inputs["Detail"].default_value = 2; d.inputs["Scale"].default_value = 38; d.inputs["Detail"].default_value = 4
        t.links.new(tc, a.inputs["Vector"]); t.links.new(tc, d.inputs["Vector"]); t.links.new(d.outputs[0], s.inputs[0]); s.inputs[1].default_value = .05; t.links.new(a.outputs[0], s.inputs[2]); t.links.new(s.outputs[0], bp.inputs["Height"]); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .25; t.links.new(bp.outputs[0], i["Normal"])
    if emit is not None: i["Emission Color"].default_value = (*emit, 1); i["Emission Strength"].default_value = power
    return m
lit = {}   # light -> the things that shine in it: a lamp, or (material, how strongly)
def shine(g, *a): lit.setdefault(g, []).extend(a)
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    c = s.cycles; c.device = "GPU"; c.samples = SAMPLES; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_use_gpu = True; c.max_bounces = 7; c.diffuse_bounces = 5; c.sample_clamp_indirect = 8; c.use_adaptive_sampling = True; c.adaptive_threshold = .012
    s.render.film_transparent = True; s.render.use_persistent_data = True; s.view_settings.view_transform = "Standard"; s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.color_depth = "16"
    s.world = bpy.data.worlds.new("w"); s.world.use_nodes = True; bg = s.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (1, 1, 1, 1); shine("sky", (bg.inputs[1], 1.0))
    k = bpy.data.cameras.new("cam"); o = bpy.data.objects.new("cam", k); s.collection.objects.link(o); o.location = (0, -D, EY); o.rotation_euler = (math.pi / 2, 0, 0); k.sensor_width = 36; k.lens = 36 * D / VW; k.shift_y = -EY / VW; k.clip_end = 200; s.camera = o
    s.render.resolution_x, s.render.resolution_y = round(VW * PPU), round(VH * PPU); s.render.resolution_percentage = 100; return s
def lamp(g, kind, at, power, size=1, to=(0, 0, 0), color=(1, 1, 1)):
    l = bpy.data.lights.new(g, kind); l.energy = power; l.color = color
    if kind == "AREA": l.size = size
    elif kind == "SUN": l.angle = math.radians(size)
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new(g, l); bpy.context.scene.collection.objects.link(o); o.location = V(*at); o.rotation_euler = (V(*to) - V(*at)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False; shine(g, o); return o

def empty(name, at=(0, 0, 0)): o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = V(*at); return o
def kid(p, *os_):
    for o in os_: o.parent = p
    return p
def bead(host, x, y, r, mat, flat=.5, z=4, sink=.25, name="bead", stretch=1.18, hf=None, face=.0, spark=False):
    """A bead pressed into a face at (x, y), lying flat on the skin. hf: the skin's formula."""
    Z = np.full(1, z, F); X, Y = np.full(1, x, F), np.full(1, y, F)
    for _ in range(400): Z = Z - np.clip(hf(X, Y, Z), -.05, 1) * .8
    e = .02; n = Vector([float((hf(X + a, Y + b, Z + c) - hf(X - a, Y - b, Z - c))[0]) for a, b, c in ((e, 0, 0), (0, e, 0), (0, 0, e))]).normalized().lerp(Vector((0, 0, 1)), face).normalized()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1); o = bpy.context.object; o.name = name; o.data.shade_smooth(); o.data.materials.append(mat)
    c = Vector((x, y, float(Z[0]))) + n * r * flat * (1 - 2 * sink); up = Vector((0, 1, 0)); up = (up - n * up.dot(n)).normalized(); rt = up.cross(n)
    B = Matrix([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]]); Mx = Matrix([[rt[i] * r, up[i] * r * stretch, n[i] * r * flat, c[i]] for i in range(3)] + [[0, 0, 0, 1]]); o.matrix_world = B @ Mx; o.parent = host; o.matrix_parent_inverse = Matrix()
    if spark:   # two sparkles
        for x, y, r2 in ((-.34, .40, .30), (.34, -.40, .15)): z = math.sqrt(1 - x * x - y * y); bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1); e = bpy.context.object; e.name = "spark"; e.data.shade_smooth(); e.data.materials.append(M["spark"]); e.parent = o; q = Vector((x, y, z)).to_track_quat("Z", "Y"); e.matrix_local = Matrix.LocRotScale(Vector((x, y, z)) * .985, q, Vector((r2 * 1.0, r2 * .92, .05)))
    return o
def line(host, pts, r, mat, hf, name="line", lift=.0):
    """A soft line drawn on a face: points (x, y), laid on the skin."""
    P = []
    for x, y in pts:
        Z = np.full(1, 4, F); X, Y = np.full(1, x, F), np.full(1, y, F)
        for _ in range(400): Z = Z - np.clip(hf(X, Y, Z), -.05, 1) * .8
        P.append(V(x, y, float(Z[0]) + lift))
    t0, t1 = (P[0] - P[1]).normalized(), (P[-1] - P[-2]).normalized(); Q = [(P[0] + t0 * r * math.sin(a), math.cos(a) + .001) for a in np.linspace(math.pi / 2, 0, 9)[:-1]] + [(q, 1) for q in P] + [(P[-1] + t1 * r * math.sin(a), math.cos(a) + .001) for a in np.linspace(0, math.pi / 2, 9)[1:]]
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 8; s = c.splines.new("POLY"); s.points.add(len(Q) - 1); s.use_smooth = True
    for q, (p, k) in zip(s.points, Q): q.co = (*p, 1); q.radius = k
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); c.materials.append(mat); o.parent = host; return o
def omega(w, cx=0, cy=0, n=26, deep=1.0): return [(cx + d * w - w * math.cos(a) , cy - w * deep * math.sin(a)) for d in (-1, 1) for a in [math.pi * k / n for k in range(n + 1)]]
def arcs(cx, cy, w, up=False, n=22): return [(cx - w * math.cos(math.pi * k / n), cy + (1 if up else -1) * w * .75 * math.sin(math.pi * k / n)) for k in range(n + 1)]

# ---------- The bunny ----------
CRE = lin("#fff0d9"); MILK, PINK, BLUSH, ROSE = lin("#fff1ee"), lin("#ff8fb8"), lin("#ffb0c8"), lin("#ff7fae")
HW, HH, CYY = 4.62, 2.62, -.06
def loaf(x, y, z):
    Y, Z = y - .0, z + .72; d = ((((np.abs(x) / 6.2) ** 3 + (np.abs(Y) / 4.0) ** 3) ** (2.2 / 3) + (np.abs(Z) / 1.95) ** 2.2) ** (1 / 2.2) - 1) * 1.8
    d = sm(d, z - .3 - .10 * np.exp(-((y - 3.7) / .5) ** 2), .75)                                   # a flat tummy, for the picture
    q = el(x, y - 3.58, z - .02, 3.05, .84, .92)                                                    # the head: its chin rests on the picture's frame
    for s in (-1, 1): q = su(q, el(x - s * 2.12, y - 3.32, z - .36, .98, .50, .56), .4)              # cheeks
    q = su(q, el(x, y - 3.34, z - .52, .56, .30, .46), .35); return su(d, q, .45)                    # and a snout
def body(x, y, z): return sm(loaf(x, y, z), -rbox(x, y - CYY, HW + .04, HH + .04, .56), .10)
CV = np.array([(2.7, 3.42, -.35), (3.6, 3.62, -.14), (4.7, 3.56, .16), (5.68, 3.02, .40), (6.38, 2.12, .54), (6.76, 1.18, .56), (6.88, .50, .53), (6.90, .02, .50)], F)
def curve(n=121):
    P = np.vstack([2 * CV[0] - CV[1], CV, 2 * CV[-1] - CV[-2]]); o = []
    for t in np.linspace(0, len(CV) - 1 - 1e-4, n): i = int(t); u = t - i; a, b, c, d = P[i:i + 4]; o.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    o = np.array(o, F); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]); return np.stack([np.interp(np.linspace(0, d[-1], n), d, o[:, k]) for k in range(3)], 1).astype(F)   # evenly spaced
EC = curve()
def earuv(x, y, z):
    """Along the ear (0 root, 1 tip), across it, and in front of its middle."""
    X = np.abs(x); best = np.full(X.shape, 1e9, F); U = np.zeros(X.shape, F); A = np.zeros(X.shape, F); W = np.zeros(X.shape, F); n = len(EC) - 1
    for i in range(n):
        a, b = EC[i], EC[i + 1]; u = b - a; L = float(u @ u); w0, w1, w2 = X - a[0], y - a[1], z - a[2]; h = (w0 * u[0] + w1 * u[1] + w2 * u[2]) / L; h = np.clip(h, 0, 1 if i < n - 1 else 9); r0, r1, r2 = w0 - u[0] * h, w1 - u[1] * h, w2 - u[2] * h
        q = r0 * r0 + r1 * r1 + r2 * r2; m = q < best; t = u / math.sqrt(L); nx, ny = t[1], -t[0]; k = math.hypot(nx, ny); nx, ny = nx / k, ny / k
        if i == 0: T = np.where(m, np.minimum(w0 * t[0] + w1 * t[1] + w2 * t[2], 0), 0)
        elif i == 1: T = np.where(m, 0, T)
        else: T = np.where(m, 0, T)
        best = np.where(m, q, best); U = np.where(m, (i + h) / n, U); A = np.where(m, r0 * nx + r1 * ny, A); W = np.where(m, r2 - (r0 * nx + r1 * ny) * 0, W)
    return U, A, W, T
def earwide(k): return .37 + .41 * st(.03, .66, k)
def ear(x, y, z, uv=None):
    U, A, W, T = uv or earuv(x, y, z); k = np.clip(U, 0, 1); wd = earwide(k); wd = wd * np.sqrt(np.clip(1 - np.clip((k - .80) / .203, 0, 1) ** 2.0, 1e-3, 1)); th = .35 - .06 * k; th = th * np.sqrt(np.clip(1 - np.clip((k - .84) / .162, 0, 1) ** 2.0, 1e-2, 1))
    e = 2.3; r = (np.abs(A / wd) ** e + np.abs(W / th) ** e + np.abs(T / .4) ** e) ** (1 / e); d = (r - 1) * np.minimum(th, wd) * .9
    d = np.where(U > 1, np.maximum(d, (U - 1) * 2.4), d)
    dish = np.exp(-(A / (wd * .62)) ** 2) * st(.16, .34, k) * (1 - st(.84, .97, k)); return d + .085 * dish * st(-.02, .12, W)
def bunny(x, y, z): q = earuv(x, y, z); return su(body(x, y, z), ear(x, y, z, q), .06 + .32 * (1 - st(.13, .42, q[0])))
def skin(x, y, z):
    c = np.broadcast_to(MILK, (len(x), 3)).copy()
    for s in (-1, 1): c = mixc(c, BLUSH, .92 * (1 - st(.05, 1.0, np.hypot((x - s * 2.16) / .80, (y - 3.30) / .46))) * st(-.3, .1, z))
    return c
def skinE(x, y, z):
    c = skin(x, y, z); U, A, W, T = earuv(x, y, z); k = np.clip(U, 0, 1); wd = earwide(k) * np.sqrt(np.clip(1 - np.clip((k - .76) / .21, 0, 1) ** 2.0, 1e-3, 1))
    return mixc(c, PINK, .88 * (1 - st(.42, .62, np.abs(A) / wd)) * st(.24, .48, k) * (1 - st(.92, .97, k)) * st(0, .14, W))
def earw(x, y, z):
    """How much of a point belongs to the ear: it fades out into the head, so the two can be laid over each other."""
    q = earuv(x, y, z); return np.maximum(st(.14, .40, q[0]) * (1 - st(-.02, .30, ear(x, y, z, q))), st(.002, .018, body(x, y, z)))
def ring(x, y, z): r = rbox(x, y - CYY, HW + .225, HH + .225, .79); return ((np.abs(r / .30) ** 2.2 + np.abs((z - .22) / .40) ** 2.2) ** (1 / 2.2) - 1) * .30
def paw(x, y, z):
    d = el(x, y, z, .66, .47, .44); d = su(d, el(x - .42, y - .02, z - .02, .4, .42, .38), .25)
    for k in (-.16, .19): d = sm(d, -cap(x, y, z, (-.80, k * .8, .0), (-.24, k * 1.1, .45), .040), .07)
    return d
def foot(x, y, z): return su(el(x, y, z, 1.0, .72, .55), el(x, y + .12, z - .1, .8, .52, .56), .3)
def pads(x, y, z):
    d = el(x, y + .2, z - .50, .44, .32, .2)
    for a, b, r in ((-.55, .14, .135), (-.2, .36, .15), (.2, .36, .15), (.55, .14, .135)): d = np.minimum(d, el(x - a, y - b, z - .47 + .08 * (a * a + b * b), r, r * 1.12, .15))
    return d

# When it naps, the tummy is closed and a patchwork blanket comes up over it.
def tummy(x, y, z): return (((np.abs(x) / 5.05) ** 6 + (np.abs(y - CYY) / 3.05) ** 6) ** (2 / 6) + ((z + .62) / .98) ** 2 - 1) * .45 + .10 * np.exp(-((x / .16) ** 2 + ((y + .1) / .12) ** 2)) * st(0, .3, z)
PATCH = [lin(c) for c in ("#ffb3cf", "#fff0dc", "#c9b6f2", "#bfe8d3", "#ffd9a0", "#ff9cc0", "#cfe0fb")]
def quilt(x, y, z):
    S = 1.02; u, v = x / S + .5, (y + 2.78) / S; a, b = np.abs(u - np.floor(u) - .5) * 2, np.abs(v - np.floor(v) - .5) * 2; puff = np.sqrt(np.clip(1 - a ** 3.2, 0, 1) * np.clip(1 - b ** 3.2, 0, 1) + 1e-4)
    top = 1.18 + .05 * np.sin(x * 1.3 + .6) + .03 * np.sin(x * 3.1); H = .40 + .17 * puff + .05 * np.sin(x * .9 + y * 1.7) + .04 * np.sin(x * 2.3 - y); d = np.maximum((z - H) * .62, y - top); d = np.maximum(d, -(z - .05))
    return su(d, np.hypot(y - top - .02, z - .46) - .22, .10)
def quiltc(x, y, z):
    S = 1.02; u, v = x / S + .5, (y + 2.78) / S; i, j = np.floor(u).astype(int), np.floor(v).astype(int); c = np.stack(PATCH)[(i * 2 + j * 3) % 7]; fu, fv = u - np.floor(u) - .5, v - np.floor(v) - .5; k = (i * 5 + j * 3) % 4
    q = np.minimum.reduce([np.hypot(fu - a, fv - b) for a in (-.27, 0, .27) for b in (-.27, 0, .27)]); c = mixc(c, np.array([1, .97, .95]), .8 * (1 - st(.060, .080, q)) * (k == 1))
    c = mixc(c, np.array([1, .97, .95]), .75 * (1 - st(.045, .065, np.abs(((fu + fv) * 3.0) % 1 - .5) * .33)) * (k == 3) * (np.maximum(np.abs(fu), np.abs(fv)) < .43))
    h = np.sqrt(np.minimum(np.hypot(np.abs(fu) - .11, (fv - .05)), 9)); heart = np.minimum(np.hypot(np.abs(fu) - .085, fv - .06) - .105, np.maximum(np.abs(fu) * .85 + np.abs(fv + .02) * .75 - .155, fv - .06)); c = mixc(c, ROSE, .9 * (1 - st(-.01, .012, heart)) * (k == 2))
    e = np.maximum(np.abs(fu), np.abs(fv)); st2 = ((np.where(np.abs(fu) > np.abs(fv), fv, fu) * 9) % 1) < .55; c = mixc(c, np.array([1, 1, 1]), .8 * st(.425, .435, e) * (1 - st(.445, .455, e)) * st2)
    top = 1.18 + .05 * np.sin(x * 1.3 + .6) + .03 * np.sin(x * 3.1); return mixc(c, CRE, st(-.21, -.17, y - top))

# ---------- The audience ----------
CAR = lin("#e2a56c")
def bearB(x, y, z):
    d = el(x, y - .66, z, .80, .72, .70)
    for s in (-1, 1): d = su(d, el(x - s * .52, y - .25, z - .56, .31, .29, .40), .14)
    return su(d, el(x, y - .42, z + .76, .2, .2, .18), .1)
def bearA(s): return lambda x, y, z: cap(x, y, z, (s * .66, .98, .20), (s * .30, .74, .72), .20, .175)
def bearH(x, y, z):
    d = el(x, y - .62, z, .90, .74, .74); d = su(d, el(x, y - .42, z - .1, .86, .5, .62), .3)
    for s in (-1, 1): d = su(d, sm(el(x - s * .62, y - 1.20, z + .02, .29, .29, .2), -el(x - s * .62, y - 1.20, z - .20, .19, .19, .13), .06), .12)
    return su(d, el(x, y - .42, z - .66, .34, .25, .20), .10)
def bearHc(x, y, z):
    c = np.broadcast_to(CAR, (len(x), 3)).copy(); c = mixc(c, CRE, (1 - st(.92, 1.06, np.hypot(x / .345, (y - .42) / .26))) * st(.5, .62, z))
    for s in (-1, 1): c = mixc(c, PINK, (1 - st(.13, .2, np.hypot(x - s * .62, y - 1.2))) * st(-.12, -.02, z)); c = mixc(c, ROSE, .62 * (1 - st(.03, .21, np.hypot(x - s * .56, (y - .42) * 1.25))) * st(.2, .4, z))
    return c
YEL, ORA = lin("#ffd257"), lin("#ff8f3d")
def chick(x, y, z):
    d = su(el(x, y - .34, z, .42, .36, .40), el(x, y - .60, z, .34, .32, .33), .22)
    for s in (-1, 1): d = su(d, el(x - s * .41, y - .34, z + .03, .1, .2, .22), .08)
    for a in (-.07, .0, .07): d = su(d, cap(x, y, z, (a * .4, .88, 0), (a * 1.4, 1.0 + .05 * (a == 0), -.02), .03, .018), .04)
    return d
SEA, SPOT = lin("#e9eaf6"), lin("#b9bddd")
def sealH(x, y, z):
    d = el(x, y, z, .74, .62, .66)
    for s in (-1, 1): d = su(d, el(x - s * .15, y + .16, z - .60, .20, .15, .15), .07)
    return d
def seal(hy, hp, hr=0, neck=(0, .62, .92)):
    def f(x, y, z):
        d = su(el(x, y - .52, z + .05, .92, .58, 1.18), el(x, y - .36, z + 1.15, .42, .32, .62), .5)
        for s in (-1, 1):
            d = su(d, el((x - s * .24) * .9 - s * (z + 1.75) * -.35, y - .30, z + 1.80, .19, .09, .33), .14)
            a, b = (x - s * .98) * .85 + (y - .20) * s * .52, -(x - s * .98) * s * .52 + (y - .20) * .85; d = su(d, el(a + .10, b, z - .30, .30, .11, .22), .14)
        return su(d, sealH(*turn(x - neck[0], y - neck[1], z - neck[2], hy, hp, hr)), .30)
    def c(x, y, z):
        c = np.broadcast_to(SEA, (len(x), 3)).copy()
        for a, b, r in ((.30, -.45, .17), (-.24, -.85, .13), (.02, -.05, .11), (.42, -1.0, .09), (-.45, -.25, .10)): c = mixc(c, SPOT, .8 * (1 - st(r * .7, r * 1.1, np.hypot(x - a, z - b))) * st(.5, .75, y))
        X, Y, Z = turn(x - neck[0], y - neck[1], z - neck[2], hy, hp, hr)
        for s in (-1, 1): c = mixc(c, ROSE, .55 * (1 - st(.02, .20, np.hypot(X - s * .46, (Y + .16) * 1.25))) * st(.2, .4, Z))
        return mixc(c, lin("#ffffff"), .9 * (1 - st(.8, 1.1, np.hypot(X / .36, (Y + .16) / .19))) * st(.45, .6, Z))
    return f, c, neck
def mushcap(x, y, z): return sm(el(x, y - .1, z, 1.18, .92, 1.18), -(y - .0 + .16 * np.exp(-(x * x + z * z) / .3)), .22)
def mushstem(x, y, z): return su(el(x, y - .42, z, .60, .52, .56), cap(x, y, z, (0, .5, 0), (0, 1.75, 0), .36, .30), .35)
SP = [(.0, .95, .30), (.75, .55, .42), (-.70, .62, .38), (.15, .40, .92), (-.55, .20, .85), (.85, .12, .60), (-.98, .15, .2), (.42, .9, -.3), (-.4, .8, -.5)]
def mushc(x, y, z):
    c = np.broadcast_to(lin("#ff6f9f"), (len(x), 3)).copy(); l = np.sqrt((x / 1.18) ** 2 + ((y - .1) / .92) ** 2 + (z / 1.18) ** 2) + 1e-6; q = np.stack([x / 1.18, (y - .1) / .92, z / 1.18], 1) / l[:, None]
    for i, s in enumerate(SP): v = np.array(s, F); v /= np.linalg.norm(v); r = .20 + .07 * (i % 3); c = mixc(c, CRE, 1 - st(r * .88, r * .98, np.linalg.norm(q - v, axis=1)))
    return mixc(c, CRE, 1 - st(.0, .06, y + .02))

# ---------- The room ----------
def rug():
    """A round rug with real pile, in rings."""
    r = np.random.default_rng(3); n = 420000 if SCALE > .45 else 160000; a = r.random(n) * 2 * np.pi; q = np.sqrt(r.random(n)) * 8.7; X, Z = np.cos(a) * q, np.sin(a) * q * .62 - .9; keep = (Z > -5) & ((np.abs(X) > 2.5) | (Z > .5)); X, Z, q, a = X[keep], Z[keep], q[keep], a[keep]; n = len(X)
    band = np.floor(q / .87 + .06 * np.sin(a * 23)); L = .20 + .10 * r.random(n); L = np.where(q > 8.0, L * 1.35, L); lean = r.normal(0, .55, (n, 2)) + np.stack([np.sin(X * 1.7 + Z), np.cos(Z * 2.1 - X)], 1) * .5; P = np.empty((n, 4, 3), F)
    for k in range(4): t = k / 3; P[:, k, 0] = X + lean[:, 0] * L * t ** 1.6; P[:, k, 1] = -(Z + lean[:, 1] * L * t ** 1.6); P[:, k, 2] = FL + L * (t - .22 * t * t)
    cu = bpy.data.hair_curves.new("rug"); cu.add_curves([4] * n); cu.attributes["position"].data.foreach_set("vector", P.ravel()); rad = np.tile(np.array([.014, .013, .010, .004], F), n)
    (cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", rad); C = np.where((band % 2 == 0)[:, None], lin("#ffc3d8"), lin("#fff2ee")) * (.86 + .22 * r.random((n, 1))); at = cu.attributes.new("Col", "FLOAT_COLOR", "CURVE"); at.data.foreach_set("color", np.concatenate([C, np.ones((n, 1))], 1).astype(F).ravel())
    o = bpy.data.objects.new("rug", cu); bpy.context.scene.collection.objects.link(o); m = material("wool", .9, 0, 0, .3, 0, 0, 0); cu.materials.append(m)
    b = shape("rugbase", lambda x, y, z: el(x, y, z, 8.75, .12, 5.4), (-9, -.3, -5.6), (9, .3, 5.6), .12, lin("#ffc9da"), M["plain"], at=(0, FL, -.9)); return [o, b]
def wall():
    """Wallpaper with dots, and a floor that curves up into it."""
    P = [(6, FL)] + [(-9.5 - 4.5 * math.sin(a), FL + 4.5 * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, 24)] + [(-14, 16)]; v = [(x, -z, y) for z, y in P for x in (-30, 30)]; f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)]
    me = bpy.data.meshes.new("wall"); me.from_pydata(v, [], f); me.shade_smooth(); o = bpy.data.objects.new("wall", me); bpy.context.scene.collection.objects.link(o); m = bpy.data.materials.new("paper"); m.use_nodes = True; t = m.node_tree; n = t.nodes; b = n["Principled BSDF"]; b.inputs["Roughness"].default_value = .95; b.inputs["Specular IOR Level"].default_value = .1
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); t.links.new(g.outputs["Position"], sp.inputs[0])
    def ma(op, a, b=None, c=None):
        k = n.new("ShaderNodeMath"); k.operation = op
        for i, q in enumerate((a, b, c)):
            if q is None: continue
            if isinstance(q, (int, float)): k.inputs[i].default_value = q
            else: t.links.new(q, k.inputs[i])
        return k.outputs[0]
    S = 1.7; v2 = ma("DIVIDE", sp.outputs[2], S); row = ma("FLOOR", v2); u2 = ma("ADD", ma("DIVIDE", sp.outputs[0], S), ma("MULTIPLY", ma("FLOORED_MODULO", row, 2), .5)); fx = ma("SUBTRACT", ma("FRACT", u2), .5); fy = ma("SUBTRACT", ma("FRACT", v2), .5); r = ma("SQRT", ma("ADD", ma("MULTIPLY", fx, fx), ma("MULTIPLY", fy, fy)))
    dot = ma("SUBTRACT", 1, ma("SMOOTH_MIN", ma("MAXIMUM", ma("DIVIDE", ma("SUBTRACT", r, .15), .03), 0), 1, .1)); up = n.new("ShaderNodeMapRange"); up.interpolation_type = "SMOOTHSTEP"; up.inputs[1].default_value = FL + .5; up.inputs[2].default_value = FL + 8; t.links.new(sp.outputs[2], up.inputs[0])
    c0 = n.new("ShaderNodeMix"); c0.data_type = "RGBA"; c0.inputs[6].default_value = (*lin("#f7d3e0"), 1); c0.inputs[7].default_value = (*lin("#d3c8f8"), 1); t.links.new(up.outputs[0], c0.inputs[0]); c1 = n.new("ShaderNodeMix"); c1.data_type = "RGBA"; t.links.new(ma("MULTIPLY", dot, up.outputs[0]), c1.inputs[0]); t.links.new(c0.outputs[2], c1.inputs[6]); c1.inputs[7].default_value = (*lin("#efe9ff"), 1); t.links.new(c1.outputs[2], b.inputs["Base Color"])
    me.materials.append(m); return [o]
def hill(x, z, a, b, color, face=None, lean=0):
    f = lambda X, Y, Z: su(el(X - lean * np.clip(Y / b, 0, 1) ** 2, Y - b * .42, Z, a, b * .60, a * .8), el(X, Y - b * .18, Z, a * 1.10, b * .30, a * .88), .6); o = shape("hill", f, (-a * 1.3, -.4, -a), (a * 1.3 + abs(lean), b * 1.1, a), .11, color, M["dough"], at=(x, FL - .1, z)); out = [o]
    if face:
        fx, fy, s = face
        for d in (-1, 1): out.append(line(o, arcs(fx + d * .42 * s, fy, .15 * s), .035 * s, M["ink2"], f))
        out.append(line(o, omega(.10 * s, fx, fy - .10 * s), .028 * s, M["ink2"], f))
        for d in (-1, 1): pass
    return out
M = {}; bulbs = []
def everything():
    """Builds everybody. Returns who's who: name -> objects."""
    M.update(dough=material("dough"), bunny=(material("bunny", powder=.35)), ring=material("ring", .5, .5, .25, .3, .12, .35, .10), plain=material("plain", powder=0, bump=0), toy=material("toy", .6, .3, .14, .5, 0, .28, .14), spark=material("spark", .5, 0, 0, 0, 0, 0, 0, (1, 1, 1), (1, 1, 1), .25), ink=material("ink", .3, 0, 0, 0, .35, 0, 0, tuple(lin("#2a1626"))), ink2=material("ink2", .5, .1, .05, .1, 0, 0, 0, tuple(lin("#5a3348"))), nose=material("nose", .3, .5, .1, .1, .6, 0, 0, tuple(lin("#ff6f9f"))), jelly=material("jelly", .32, .12, .1, .1, .45, .08, 0), beak=material("beak", .4, .4, .08, .2, .3, 0, 0, tuple(ORA)), brown=material("brown", .25, .2, .05, .1, .7, 0, 0, tuple(lin("#5b3326"))), cup=material("cup", .22, .3, .1, 0, .8, 0, 0, tuple(lin("#fff6ee"))), cocoa=material("cocoa", .25, 0, 0, 0, .5, 0, 0, tuple(lin("#6b3a26"))), dark=material("dark", .9, 0, 0, 0, 0, 0, 0, tuple(lin("#5c2b49"))))
    h = .034 if SCALE > .45 else .055; W = {}; box = ((-7.9, -4.3, -2.9), (7.9, 4.5, 1.5))
    W["body"] = [shape("body", body, (-6.6, -4.3, -2.9), (6.6, 4.4, 1.2), h, skin, M["bunny"], extra=lambda x, y, z: x * 0)]
    W["ring"] = [shape("ring", ring, (-5.6, -3.7, -.35), (5.6, 3.6, .8), h, PINK, M["ring"])]; bpy.ops.mesh.primitive_plane_add(size=2); p = bpy.context.object; p.name = "back"; p.data.materials.append(M["dark"]); p.scale = (HW + .12, HH + .12, 1); p.rotation_euler = (math.pi / 2, 0, 0); p.location = V(0, CYY, .10); W["back"] = [p]
    W["tum"] = [shape("tum", tummy, (-5.2, -3.3, -.5), (5.2, 3.2, .6), h, MILK, M["dough"])]; W["quilt"] = [shape("quilt", quilt, (-4.95, -2.95, 0), (4.95, 1.6, .85), h * .8, quiltc, M["toy"])]
    W["paws"] = []
    for s in (-1, 1): o = shape("paw", lambda x, y, z: paw(x * s, y, z), (-1.1, -.7, -.7), (1.1, .7, .7), h * .7, MILK, M["dough"]); o.location = V(s * 5.30, -.52, .50); o.rotation_euler = (0, -s * .30 * -1, s * .28); W["paws"].append(o)
    W["cast"] = [shape("cast", lambda x, y, z: (lambda q: np.maximum(ear(x, y, z, q), (.35 - q[0]) * 3))(earuv(x, y, z)), (-7.9, -.9, -.5), (7.9, 4.5, 1.3), .07, MILK, M["dough"])]   # the ears by themselves, for the shadow they throw
    W["whole"] = [shape("whole", bunny, *box, h, skinE, M["bunny"], extra=earw)]
    for n, s in (("feetl", -1), ("feetr", 1)):
        o = shape("foot", foot, (-1.1, -.85, -.7), (1.1, .85, .75), h * .8, MILK, M["dough"]); q = shape("pads", pads, (-.8, -.65, .1), (.8, .7, .85), h * .5, lin("#ff9fc4"), M["jelly"]); e = kid(empty(n, (s * 4.66, FL + .58, 1.05)), o, q); e.scale = (.93,) * 3; e.rotation_euler = (-.16, s * .10, s * .10); W[n] = [e, o, q]
    # a blossom, where the ear begins
    def bloom(x, y, z):
        d = el(x, y, z, .16, .16, .12)
        for i in range(5): a = math.pi * 2 * i / 5 + .3; X, Y = x * math.cos(a) + y * math.sin(a) - .235, -x * math.sin(a) + y * math.cos(a); d = su(d, sm(el(X, Y, z - .02 - .10 * X, .185, .165, .065), -(np.hypot(X - .20, Y) - .045), .05), .035)
        return d
    fl = shape("bloom", bloom, (-.55, -.55, -.25), (.55, .55, .3), .02, lambda x, y, z: mixc(np.broadcast_to(lin("#ffb7d2"), (len(x), 3)), ROSE, 1 - st(.10, .34, np.hypot(x, y))), M["ring"]); mid = shape("mid", lambda x, y, z: el(x, y, z, .125, .125, .10), (-.2, -.2, -.2), (.2, .2, .2), .02, lin("#ffd257"), M["dough"], at=(0, 0, .10)); e = kid(empty("blossom", (3.22, 3.90, .46)), fl, mid); e.rotation_euler = (-.30, -.2, .30); e.scale = (1.12,) * 3; W["bloom"] = [e, fl, mid]
    # the face
    fh = lambda x, y, z: body(x, y, z); f0 = empty("face"); W["eyes"] = []; W["shut"] = []
    for s in (-1, 1): W["eyes"].append(bead(f0, s * 1.16, 3.62, .235, M["ink"], .5, 2, .22, "eye", 1.2, fh, .85, True)); W["shut"].append(line(f0, arcs(s * 1.16, 3.66, .24), .040, M["ink"], fh))
    W["nose"] = [bead(f0, 0, 3.50, .13, M["nose"], .7, 2, .2, "nose", .72, fh)]; W["smile"] = [line(f0, omega(.155, 0, 3.32), .034, M["ink"], fh)]; W["oh"] = [bead(f0, 0, 3.21, .13, M["dark"], .25, 2, .3, "oh", 1.1, fh)]
    return W
BEAR, SEAL = (-6.64, FL, 1.0), (7.02, FL, 1.5)
def cylinder(prof, mat, name, n=64):
    v = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), h) for i in range(n) for r, h in prof]; k = len(prof); f = [(i * k + j, (i + 1) % n * k + j, (i + 1) % n * k + j + 1, i * k + j + 1) for i in range(n) for j in range(k - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.shade_smooth(); me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def audience(W):
    h = .026 if SCALE > .45 else .045
    root = empty("bear", BEAR); root.rotation_euler = (0, 0, .62); root.scale = (1.13,) * 3; b = shape("bearB", bearB, (-1.1, -.15, -1.1), (1.1, 1.6, 1.2), h, lambda x, y, z: mixc(np.broadcast_to(CAR, (len(x), 3)), CRE, .95 * (1 - st(.42, .56, np.hypot(x, (y - .66) * .9))) * st(.2, .5, z)), M["toy"]); parts = [b]
    for s in (-1, 1): parts.append(shape("arm", bearA(s), (-1.1, .3, -.3), (1.1, 1.4, 1.1), h, CAR, M["toy"])); parts.append(shape("sole", lambda x, y, z: el(x - s * .54, y - .27, z - .93, .17, .17, .08), (-.9, 0, .7), (.9, .6, 1.1), h * .6, PINK, M["jelly"]))
    mug = cylinder([(0, -.19), (.19, -.19), (.215, -.16), (.225, .15), (.215, .19), (.195, .175), (.185, -.1), (0, -.1)], M["cup"], "mug"); mug.location = V(0, .80, .84); co = cylinder([(.19, .12), (0, .13)], M["cocoa"], "cocoa"); co.location = V(0, .80, .84); parts += [mug, co]
    kid(root, *parts); head = empty("bearhead", (0, 1.14, .06)); head.parent = root; hm = shape("bearH", bearH, (-1.2, -.3, -1), (1.2, 1.7, 1.1), h, bearHc, M["toy"]); hm.parent = head; W["bear"] = [root, *parts, hm]; W["bearopen"], W["bearshut"] = [], []
    for s in (-1, 1): W["bearopen"].append(bead(head, s * .33, .70, .088, M["ink"], .6, 2, .2, "beye", 1.2, bearH, .2, True)); W["bearshut"].append(line(head, arcs(s * .33, .71, .10), .022, M["ink"], bearH))
    W["bear"] += [bead(head, 0, .535, .085, M["brown"], .6, 2, .1, "bnose", .72, bearH), line(head, omega(.065, 0, .435), .017, M["ink"], bearH)]
    # the chick, on top of the bear's head
    cr = empty("chick", (0, 1.32, -.02)); cr.parent = head; c = shape("chick", chick, (-.7, -.1, -.6), (.7, 1.2, .7), h * .8, lambda x, y, z: mixc(np.broadcast_to(YEL, (len(x), 3)), ROSE, .6 * (1 - st(.02, .11, np.hypot(np.abs(x) - .215, (y - .52) * 1.2))) * st(.1, .2, z)), M["toy"]); c.parent = cr; W["chick"] = [cr, c]; W["chickopen"], W["chickshut"] = [], []
    for s in (-1, 1): W["chickopen"].append(bead(cr, s * .145, .655, .046, M["ink"], .6, 2, .2, "ceye", 1.2, chick, .1, True)); W["chickshut"].append(line(cr, arcs(s * .145, .66, .05), .013, M["ink"], chick))
    W["chick"].append(bead(cr, 0, .575, .072, M["beak"], 1.1, 2, .3, "cbeak", .62, chick))
def sealpose(W, yaw=.45, pitch=-.12, roll=.05, spin=0):
    for k in ("seal", "sealopen", "sealshut"):
        for o in W.get(k, []): bpy.data.objects.remove(o, do_unlink=True)
    h = .03 if SCALE > .45 else .05; f, c, n = seal(yaw, pitch, roll); root = empty("seal", SEAL); root.rotation_euler = (0, 0, -.74); root.scale = (1.14,) * 3; tw = empty("spin", (0, .52, 0)); tw.parent = root; tw.rotation_euler = (0, spin, 0); o = shape("sealm", f, (-1.7, -.2, -2.4), (1.7, 1.7, 2.0), h, c, M["toy"]); o.parent = tw; o.location = V(0, -.52, 0)
    hd = empty("sealhead"); hd.parent = o; hd.location = V(*n); hd.rotation_euler = Euler((pitch, roll, yaw), "XYZ"); W["seal"] = [root, tw, o, hd]; W["sealopen"], W["sealshut"] = [], []
    for s in (-1, 1): W["sealopen"].append(bead(hd, s * .29, .06, .105, M["ink"], .6, 2, .2, "seye", 1.18, sealH, .2, True)); W["sealshut"].append(line(hd, arcs(s * .29, .07, .11), .024, M["ink"], sealH))
    W["seal"] += [bead(hd, 0, -.07, .072, M["brown"], .6, 2, .15, "snose", .72, sealH), line(hd, omega(.055, 0, -.15), .015, M["ink"], sealH)]
def room(W):
    W["room"] = wall() + rug()
    for a in ((-9.2, -5.4, 2.1, 3.9, lin("#ffd0de")), (-12.2, -7.6, 3.0, 6.2, lin("#bfe6d2"), (-.35, 3.9, 1.6)), (9.9, -5.8, 2.3, 4.6, lin("#c4d8fa")), (12.9, -7.8, 3.1, 6.8, lin("#ffdcae"), (.35, 4.1, 1.7)), (-6.4, -8.4, 2.7, 5.4, lin("#cfe6fb")), (6.6, -8.6, 2.6, 5.2, lin("#e6cbf5")), (-18, -9, 3.6, 8.5, lin("#ffcabc")), (18.5, -9, 3.6, 8, lin("#d8c9f6"))): W["room"] += hill(*a)
    # the lamp: a mushroom that glows from inside
    m = material("cap", .5, .5, .3, .3, .1, .25, .1); m2 = material("stem", .6, .5, .2, .3, 0, .3, .1); b = m.node_tree.nodes["Principled BSDF"]; c = b.inputs["Base Color"].links[0].from_socket; m.node_tree.links.new(c, b.inputs["Emission Color"]); shine("lamp", (b.inputs["Emission Strength"], 2.6)); b2 = m2.node_tree.nodes["Principled BSDF"]; b2.inputs["Emission Color"].default_value = (*lin("#ffcf9a"), 1); shine("lamp", (b2.inputs["Emission Strength"], .5))
    for x, z, s in ((7.35, -1.9, 1.12), (-10.2, -2.2, .9)):
        r = empty("lamp", (x, FL, z)); r.scale = (s,) * 3; r.rotation_euler = (0, .05, 0); cp = shape("cap", mushcap, (-1.4, -.4, -1.4), (1.4, 1.2, 1.4), .02, mushc, m, at=(0, 1.72, 0)); s2 = shape("stem", mushstem, (-.8, -.2, -.8), (.8, 2.2, .8), .04, CRE, m2); kid(r, cp, s2); W["room"] += [cp, s2]
        for d in (-1, 1): W["room"].append(line(r, arcs(d * .16 - .07, 1.42, .065), .02, M["ink2"], mushstem))
        W["room"].append(line(r, omega(.042, -.07, 1.35), .016, M["ink2"], mushstem)); l = lamp("lamp", "POINT", (x, FL + 1.35 * s, z), 26 * s, .3, color=(1, .62, .36)); 
    # a string of little lights along the wall
    wire = material("wire", .7, 0, 0, .2, 0, 0, 0, tuple(lin("#a86f97"))); bulb = material("bulb", .4, 0, 0, 0, 0, 0, 0, tuple(lin("#fff0d8")), tuple(lin("#ffc27a")), 1); shine("lamp", (bulb.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"], 16)); pts = []; posts = [(-17, 6.2), (-11.2, 5.2), (-4.6, 6.0), (4.6, 6.0), (11.2, 5.2), (17, 6.2)]
    for (a, ya), (b1, yb) in zip(posts, posts[1:]): pts += [(a + (b1 - a) * u, ya + (yb - ya) * u - 1.5 * 4 * u * (1 - u) * .8, -7.2) for u in np.linspace(0, 1, 40)[:-1]]
    c = bpy.data.curves.new("wire", "CURVE"); c.dimensions = "3D"; c.bevel_depth = .022; s = c.splines.new("POLY"); s.points.add(len(pts) - 1); c.materials.append(wire); o = bpy.data.objects.new("wire", c); bpy.context.scene.collection.objects.link(o); W["room"].append(o); bulbs.clear()
    for q, p in zip(s.points, pts): q.co = (*V(*p), 1)
    for i in range(3, len(pts), 6): bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.13, location=V(pts[i][0], pts[i][1] - .17, pts[i][2])); e = bpy.context.object; e.scale = (1, 1, 1.25); e.data.shade_smooth(); e.data.materials.append(bulb); W["room"].append(e); bulbs.append([float(k) for k in pts[i]])
def lights():
    lamp("key", "AREA", (-8, 11, 13), 2300, 9, (0, -1, 0)); lamp("lamp", "AREA", (-6, 7, 13), 300, 7, (0, -1, 0), (1, .66, .42)); lamp("low", "SUN", (-9, 3.4, 5.2), 3.0, 9, (0, 0, 0))
    bpy.ops.mesh.primitive_plane_add(size=2); p = bpy.context.object; p.name = "tv"; p.scale = (HW - .05, HH - .05, 1); p.rotation_euler = (math.pi / 2, 0, 0); p.location = V(0, CYY, .14); p.visible_camera = False; p.visible_shadow = False; m = material("tvlight", 1, 0, 0, 0, 0, 0, 0, (0, 0, 0), (1, 1, 1), 1); p.data.materials.append(m); shine("tv", (m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"], 1.6))
def switch(g):
    for k, things in lit.items():
        for t in things:
            if isinstance(t, tuple): t[0].default_value = t[1] * (g[k] if isinstance(g, dict) else float(k == g))
            else: t.hide_render = not (k in g if isinstance(g, dict) else k == g); 
            if isinstance(g, dict) and not isinstance(t, tuple): t.data["base"] = t.data.get("base", t.data.energy); t.data.energy = t.data["base"] * g.get(k, 0)
def show(W, *names, gone=()):
    """Only these are seen; the rest still stands in the light, except those who are gone."""
    for k, os_ in W.items():
        for o in [q for o in os_ for q in (o, *(c for c in o.children if c.name.startswith("spark")))]: o.visible_camera = k in names; o.hide_render = k in gone
def render(name, crop=None):
    r = bpy.context.scene.render; r.use_border = bool(crop); r.use_crop_to_border = bool(crop)
    if crop: x0, y0, x1, y1 = crop; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0 / VW + .5, x1 / VW + .5, y0 / VH + .5, y1 / VH + .5
    r.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)

# ---------- Go ----------
random.seed(5); S = start(); lights(); W = everything()
if "look" in WHAT:
    crop = next((tuple(float(k) for k in w[5:].split("_")) for w in WHAT if w.startswith("crop=")), None); tag = next((w[4:] for w in WHAT if w.startswith("tag=")), ""); WHAT = [w for w in WHAT if "=" not in w]
    parts = WHAT[1:] or ["bear", "seal", "room"]
    if "bear" in parts: audience(W)
    if "seal" in parts: sealpose(W)
    if "room" in parts: room(W)
    hide = ["body", "cast", *(("quilt", "tum") if "nap" not in WHAT else ("back",)), "shut", "oh", "bearshut", "chickshut", "sealshut"]; show(W, *[k for k in W if k not in hide], gone=hide); S.render.film_transparent = "room" not in parts; S.view_settings.view_transform = "Khronos PBR Neutral"; S.render.image_settings.file_format = "PNG"
    for n, g in (("day", dict(key=1, sky=.42, tv=.5, lamp=.0)), ("night", dict(key=.05, sky=.05, tv=.7, lamp=1))):
        if n in LIGHTS or len(argv) < 5: switch(g); render(f"look-{n}{tag}.png", crop)

# Everything the page needs. Crops are in picture units; every part says where it goes in bunny.json.
ALL = lambda *no: [k for k in W if k not in no]
def lights_of(name, crop=None, who=LIGHTS):
    for g in who: switch(g); render(f"{name}-{g}.exr", crop)
def flat(kind):
    """A material that shows a number instead of light: how near something is, or how much of it is ear."""
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; n = t.nodes; n.clear(); e = n.new("ShaderNodeEmission"); o = n.new("ShaderNodeOutputMaterial"); t.links.new(e.outputs[0], o.inputs[0])
    if kind == "ear": a = n.new("ShaderNodeAttribute"); a.attribute_name = "ear"; t.links.new(a.outputs["Fac"], e.inputs[0]); return m
    g = n.new("ShaderNodeNewGeometry"); sp = n.new("ShaderNodeSeparateXYZ"); a = n.new("ShaderNodeMapRange"); a.inputs[1].default_value = 16; a.inputs[2].default_value = -4; t.links.new(g.outputs["Position"], sp.inputs[0]); t.links.new(sp.outputs[1], a.inputs[0]); t.links.new(a.outputs[0], e.inputs[0]); return m
def number(name, kind, crop=None):
    v = bpy.context.view_layer; v.material_override = flat(kind); switch(None); c = S.cycles; o = (c.samples, c.use_denoising, c.sample_clamp_indirect); c.samples, c.use_denoising = 32, False; render(name + ".exr", crop); c.samples, c.use_denoising, _ = o; v.material_override = None
def scale(k): S.render.resolution_x, S.render.resolution_y = round(VW * PPU * k), round(VH * PPU * k)
def seen(o):
    bpy.context.view_layer.update(); p = o.matrix_world.translation; k = (D + p.y) / D; return [round(p.x / k, 4), round(EY + (p.z - EY) / k, 4), round(-p.y, 3)]
def note(k, v):
    f = os.path.join(OUT, f"note-{k}.json"); json.dump(v, open(f, "w"))
OPEN = ("shut", "oh", "bearshut", "chickshut", "sealshut"); FACE = ("eyes", "shut", "nose", "smile", "oh"); CROWD = ("bear", "bearopen", "bearshut", "chick", "chickopen", "chickshut", "seal", "sealopen", "sealshut"); EAR = 5.6
CROP = dict(bloom=(2.6, 3.3, 4.1, 4.75), eyel=(-1.67, 3.3, -.77, 4.2), eyer=(.77, 3.3, 1.67, 4.2), shutl=(-1.67, 3.3, -.77, 4.2), shutr=(.77, 3.3, 1.67, 4.2), nose=(-.4, 3.35, .4, 3.95), smile=(-.5, 3.05, .5, 3.75), oh=(-.5, 3.05, .5, 3.75), dango=(-.46, -4.72, .46, -3.62), tum=(-4.75, -2.8, 4.75, 2.7), body=(-6.6, -4.5, 6.6, 4.65), earl=(-8.0, -.9, -2.6, 4.4), earr=(2.6, -.9, 8.0, 4.4), feetl=(-6.3, -4.75, -3.6, -2.6), feetr=(3.6, -4.75, 6.3, -2.6), bear=(-8.75, -4.75, -5.45, -.75), chick=(-7.8, -2.05, -6.2, -.20), seal=(5.1, -4.95, 9.5, -1.75))
if "plate" in WHAT:
    room(W); show(W, "room", gone=("tum", "quilt", "whole", *OPEN)); scale(.8); S.render.film_transparent = False; lights_of("plate"); scale(.15); number("plate-deep", "deep"); note("bulbs", [[round(p[0] / ((D - p[2]) / D), 3), round(EY + (p[1] - .17 - EY) / ((D - p[2]) / D), 3)] for p in bulbs])
    S.cycles.samples = 256; scale(.2); lights_of("plate0"); audience(W); sealpose(W, -.15); show(W, "room", gone=("tum", "quilt", "whole", *OPEN)); lights_of("plate1")
if "body" in WHAT:
    W["back"][0].is_holdout = True; show(W, "body", "ring", "paws", "back", gone=("tum", "quilt", "whole", "cast", *FACE)); lights_of("body", CROP["body"]); scale(.2); number("body-deep", "deep", CROP["body"])
    S.cycles.samples = 256; scale(.25); lights_of("body0", CROP["body"]); audience(W); sealpose(W, -.15); show(W, "body", "ring", "paws", gone=("tum", "quilt", "whole", *FACE, *OPEN)); lights_of("body1", CROP["body"])
if "bits" in WHAT:
    for o in W["ring"]: o.is_holdout = True   # what's behind the frame stays behind it
    for n in ("earl", "earr"): show(W, "whole", "ring", gone=("tum", "quilt", "body", "cast", *FACE)); lights_of(n, CROP[n]); number(n + "-ear", "ear", CROP[n])
    for o in W["ring"]: o.is_holdout = False
    if "ears" in WHAT: sys.exit()
    for n in ("feetl", "feetr"): show(W, n, gone=("tum", "quilt", "whole", *FACE)); lights_of(n, CROP[n]); note(n, seen(W[n][0]))
    for n, part in (("eyel", "eyes"), ("eyer", "eyes"), ("shutl", "shut"), ("shutr", "shut"), ("nose", "nose"), ("smile", "smile"), ("oh", "oh")):
        c = CROP[n]
        show(W, part, gone=("tum", "quilt", "whole", *[f for f in FACE if f != part])); lights_of(n, c)
    show(W, "bloom", gone=("tum", "quilt", "whole", *FACE)); lights_of("bloom", CROP["bloom"])
    # three dumplings, one caterpillar (it looks right, then left)
    for i, c in enumerate(("#ff9cc0", "#fff4e4", "#a9d98f")):
        for side in ((1, -1) if i == 0 else (0,)):
            hf = lambda x, y, z: el(x, y, z, .31, .30, .30); o = shape("dango", hf, (-.4,) * 3, (.4,) * 3, .02, lin(c), M["dough"]); r = empty("dango", (0, FL + .44, 2.3)); o.parent = r; W["dango"] = [r, o]
            if side:
                r.rotation_euler = (0, 0, side * .75)
                for s in (-1, 1): W["dango"].append(bead(r, s * .10, .05, .034, M["ink"], .6, 2, .2, "deye", 1.2, hf, .1, True))
                W["dango"].append(line(r, omega(.026, 0, -.02), .009, M["ink"], hf))
            show(W, "dango", gone=("tum", "quilt", "whole", *OPEN)); lights_of(f"dango{i}{'l' if side < 0 else ''}", CROP["dango"]); note("dango", seen(r))
            for k in W.pop("dango"):
                for q in (k, *k.children): q.hide_render = True
if "tum" in WHAT:
    for n in ("tum", "quilt"): show(W, n, gone=("back", "whole", *OPEN, *(["quilt"] if n == "tum" else []))); bpy.data.objects["tv"].hide_render = True; lights_of(n, CROP["tum"], [g for g in LIGHTS if g != "tv"])
if "bear" in WHAT or "chick" in WHAT:
    audience(W); head = W["bearH"] if "bearH" in W else [o for o in bpy.data.objects if o.name == "bearhead"][0]; cr = W["chick"][0]; feet = {}
    def pose(yaw, pitch, roll=0): head.rotation_euler = Euler((pitch, roll, yaw), "XYZ")
    P = [(.34 - .64 * (i / 7), -.13 + .06 * i / 7, 0, 0) for i in range(8)]; P += [(*P[0][:3], 1), (*P[7][:3], 1), (.12, .30, .20, 1)]
    for i, (a, b, c, shut) in enumerate(P):
        pose(a, b, c); feet[i] = seen(cr)
        if "bear" in WHAT: show(W, "bear", "bearshut" if shut else "bearopen", gone=("tum", "quilt", "whole", "oh", "shut", "bearopen" if shut else "bearshut", "chick", "chickopen", "chickshut")); lights_of(f"bear{i:02}", CROP["bear"])
    if "bear" in WHAT: note("bear", feet)
    if "chick" in WHAT:
        pose(*P[0][:3])
        for i in range(20):
            cr.rotation_euler = (0, 0, 2 * math.pi * i / 18 if i < 18 else 0); shut = i > 17; show(W, "chick", "chickshut" if shut else "chickopen", gone=("tum", "quilt", "whole", "oh", "shut", "bear", "bearopen", "bearshut", "chickopen" if shut else "chickshut"))
            lights_of(f"chick{i:02}", CROP["chick"])
if "seal" in WHAT:
    P = [(-.18 + .72 * i / 7, -.16 + .06 * i / 7, .05, 0, 0) for i in range(8)]; P += [(*P[0][:3], 0, 1), (*P[7][:3], 0, 1), (.42, .04, .14, 0, 1)] + [(-.18, -.10, .05, 2 * math.pi * i / 24, 0) for i in range(1, 24)]
    for i, (a, b, c, sp, shut) in enumerate(P):
        if i % 2 != ("odd" in WHAT) and ("odd" in WHAT or "even" in WHAT): continue
        sealpose(W, a, b, c, -sp); show(W, "seal", "sealshut" if shut else "sealopen", gone=("tum", "quilt", "whole", "oh", "shut", "sealopen" if shut else "sealshut")); lights_of(f"seal{i:02}", CROP["seal"])
note("crop", CROP)
