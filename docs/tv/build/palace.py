"""Velvet's first TV: a picture palace the size of a sideboard, built by mice for mice. Gold arch, red velvet, a row of them in front of us
with popcorn, an usher with a torch. Every light is a picture of its own; the screen's light is also kept in 8 x 4 soft patches (as in neon.py),
and the curtain that closes between channels is rendered by itself: lit by the footlights, by the house, and by the one bulb left on at night.
  blender -b --factory-startup -P docs/tv/build/palace.py -- OUT_FOLDER 100 128 [groups | patches | curtain | look]   (then pack-palace.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import common; from common import *
import json, numpy as np, grown as G
from mathutils import Matrix, Euler
random.seed(8); D, CZ, VW, VH, MID = 24, .4, 27.0, 27.0 * 9 / 16, -1.85
s = start(cam_z=CZ, dist=D); c = s.camera.data; c.lens = 36 * D / VW; c.shift_y = (MID - CZ) / VW; s.render.resolution_x, s.render.resolution_y = 2560, 1440; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 10; s.cycles.caustics_reflective = False
def at(x, z, y): k = (y + D) / D; return x * k, y, CZ + (z - CZ) * k   # the point at depth y that shows up at (x, z) in the picture
def add(t, kind, **v):
    n = t.nodes.new("ShaderNode" + kind)
    for k, x in v.items(): setattr(n, k, x)
    return n
GOLD = mat("gold", (.83, .52, .17), .23, 1, bump=(5, .05)); OLD = mat("old", (.55, .31, .09), .38, 1, bump=(9, .05)); LAC = mat("lacquer", (.006, .020, .026), .2, coat=1, bump=(1.2, .03)); RED = mat("red", (.26, .006, .012), .22, coat=1, bump=(1.2, .03)); CREAM = mat("cream", (.72, .60, .42), .5); DARK = mat("dark", (.016, .005, .007), .35, coat=.4)
VEL = mat("velvet", (.23, .004, .014), .82, sheen=1, bump=(34, .1)); SEAT = mat("seat", (.16, .003, .010), .8, sheen=1, bump=(30, .12)); WALL = None; IVORY = mat("ivory", (.86, .76, .58), .5, emit=(1, .82, .52), strength=0); BULB = mat("bulb", (1, .8, .5), .2, emit=(1, .62, .24), strength=0)
PINK = mat("pink", (.60, .23, .20), .55, sss=.35); BLACK = mat("black", (.012, .010, .012), .34, coat=.5, sheen=.3); WHITE = mat("white", (.75, .70, .62), .7, sheen=.4, bump=(30, .1)); CORN = mat("corn", (.92, .74, .36), .6, sss=.3); LILAC = mat("lilac", (.34, .12, .30), .5, sheen=.6); COAT = mat("coat", (.34, .010, .020), .72, sheen=.8, bump=(40, .12)); BOARD = wood("board", (.012, .004, .003), (.036, .013, .007), "x", .5, .12); GREEN = mat("green", (.03, .15, .12), .6, sheen=.7); CLOTH = [GREEN, BLACK, LILAC, mat("rust", (.38, .10, .03), .7, sheen=.7), mat("navy", (.03, .05, .16), .7, sheen=.7)]
def fans(name, dark, gold, size, mix_=.75):
    """Paper with fans in rows, like the shells at the footlights."""
    n = 512; u, v = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n); out = np.zeros((n, n)); done = np.zeros((n, n), bool)
    for row in range(-2, 5):   # the lower row lies on top
        cy = row * .25; hit = np.zeros((n, n), bool); val = np.zeros((n, n))
        for k in range(-1, 3):
            cx = k * .5 + (.25 if row % 2 else 0); r = np.hypot(u - cx, v - cy); a = np.arctan2(v - cy, u - cx); q = (r < .25) & ~hit; hit |= q
            for R, w in ((.243, .007), (.20, .003), (.075, .005)): val = np.where(q, np.maximum(val, (np.abs(r - R) < w)), val)
            ray = (np.abs(((a / np.pi * 9) + .5) % 1 - .5) * r * np.pi / 9 < .0022) & (r > .075) & (r < .20); val = np.where(q, np.maximum(val, ray), val)
        out = np.where(hit & ~done, val, out); done |= hit
    im = bpy.data.images.new(name, n, n, alpha=False, float_buffer=False); im.colorspace_settings.name = "Non-Color"; px = np.ones((n, n, 4), np.float32); px[..., :3] = out[..., None]; im.pixels.foreach_set(px.ravel()); im.pack()
    m = mat(name, dark, .75, bump=(6, .06)); t = m.node_tree; b = t.nodes["Principled BSDF"]; g, mp, sp, cb, tx, mc, mm = (t.nodes.new("ShaderNode" + k) for k in ("NewGeometry", "Mapping", "SeparateXYZ", "CombineXYZ", "TexImage", "Mix", "Math")); tx.image = im; mp.inputs["Scale"].default_value = (1 / size,) * 3
    t.links.new(g.outputs["Position"], mp.inputs[0]); t.links.new(mp.outputs[0], sp.inputs[0]); t.links.new(sp.outputs[0], cb.inputs[0]); t.links.new(sp.outputs[2], cb.inputs[1]); t.links.new(cb.outputs[0], tx.inputs[0]); mc.data_type = "RGBA"; mc.inputs[6].default_value = (*dark, 1); mc.inputs[7].default_value = (*gold, 1); mm.operation = "MULTIPLY"; mm.inputs[1].default_value = mix_
    t.links.new(tx.outputs[0], mm.inputs[0]); t.links.new(mm.outputs[0], mc.inputs[0]); t.links.new(mc.outputs[2], b.inputs["Base Color"]); t.links.new(mm.outputs[0], b.inputs["Metallic"]); return m
WALL = fans("wall", (.010, .034, .042), (.62, .36, .11), 1.5)
FURS = [(.20, .135, .10), (.33, .28, .25), (.105, .075, .062), (.42, .29, .19), (.62, .53, .43)]
def coloured(name, rough=.8, sheen=.6, sss=.12):
    """Takes its colour from the points of the mesh (see paint)."""
    m = mat(name, (.5, .5, .5), rough, sheen=sheen, sss=sss, bump=(34, .12)); a = m.node_tree.nodes.new("ShaderNodeAttribute"); a.attribute_name = "col"; m.node_tree.links.new(a.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"]); return m
SKIN = coloured("skin"); HAIR = {}
def hair(c):
    if c not in HAIR: HAIR[c] = mat(f"hair{len(HAIR)}", tuple(min(1, v * 1.25) for v in c), .6, sheen=.3)
    return HAIR[c]
def paint(o, fn):
    me = o.data; P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", P); C = np.ones((len(me.vertices), 4), np.float32); C[:, :3] = fn(P.reshape(-1, 3)); me.color_attributes.new("col", "FLOAT_COLOR", "POINT").data.foreach_set("color", C.ravel())
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
class Parts:
    """Everything made while this is open hangs on one handle."""
    def __enter__(self): self.old = set(bpy.data.objects); return self
    def __exit__(self, *_):
        self.e = bpy.data.objects.new("group", None); bpy.context.scene.collection.objects.link(self.e)
        for o in [o for o in bpy.data.objects if o not in self.old and o != self.e and not o.parent]: o.parent = self.e
    def put(self, at, k=1, rot=(0, 0, 0)): self.e.location = at; self.e.scale = (k, k, k); self.e.rotation_euler = rot; bpy.context.view_layer.update(); return self.e

# ---------- The arch, the columns, the wall ----------
def drape(x0, x1, z0, z1, y, folds, depth, mt=VEL, seed=0, nx=260, nz=80, tie=None):
    v, f = [], []
    for i in range(nx + 1):
        for j in range(nz + 1):
            u, t = i / nx, j / nz; z = z0 + (z1 - z0) * t; ph = u * folds * 2 * math.pi + .55 * noise.noise(Vector((u * 5, t * 1.3, seed))) * 2.4
            d = depth * (.62 * math.sin(ph) + .3 * math.sin(ph * 2 + 1) * noise.noise(Vector((u * 9, seed, t))) * 2) * (1 - .25 * t) + .10 * noise.noise(Vector((u * 14, t * 5, seed + 3))); x = x0 + (x1 - x0) * u
            if tie: k = math.exp(-((z - tie[1]) / 1.3) ** 2) * tie[2]; x = x + (tie[0] - x) * k; d *= 1 + k * .5
            v.append((x + .05 * math.cos(ph) * depth, y - d, z))
    for i in range(nx):
        for j in range(nz): f.append((i * (nz + 1) + j, (i + 1) * (nz + 1) + j, (i + 1) * (nz + 1) + j + 1, i * (nz + 1) + j + 1))
    return mesh("drape", v, f, mt)
arch = rrect(19.0, 11.0, 1.1, cz=.25)
plate(rrect(40, 26, .1, cz=-2), [arch], 0, 1.5, WALL, .02)
plate(rrect(W + 4, H + 3, .2), [rrect(W + .16, H + .16, .28)], .12, .1, DARK, .02)
sweep(arch, [(.75, -.4), (.75, .16), (.66, .3), (.52, .34), (.42, .24), (.34, .2), (.26, .34), (.10, .42), (-.05, .34), (-.10, .16), (-.12, -.5)], GOLD, True, 0)
P2, acc = [], 0; n = len(arch); per = sum(math.dist(arch[i], arch[(i + 1) % n]) for i in range(n)); step = per / 132
for i in range(n): # a string of pearls round the arch, in the groove of the moulding
    a, b = Vector(arch[i]), Vector(arch[(i + 1) % n]); l = (b - a).length
    if l < 1e-6: continue
    t = (b - a) / l; q = -acc
    while q + step <= l + 1e-6: q += step; p = a + t * q; P2.append((p.x + t.y * .35, p.y - t.x * .35))
    acc = l - q
for p in P2: ball((p[0], -.27, p[1]), .115, GOLD, 3)
PANEL = mat("panel", (.016, .055, .062), .8, sheen=.8, bump=(30, .12))
for sx in (-1, 1): # wall panels beside the arch, with a sconce
    for (cx, cz, w, h) in ((12.15, 3.6, 2.5, 3.1),): sweep(rrect(w, h, .3, cx=sx * cx, cz=cz), [(.08, 0), (.05, .09), (-.03, .09), (-.07, 0)], OLD, True, 0); plate(rrect(w - .1, h - .1, .26, cx=sx * cx, cz=cz), [], -.03, .05, PANEL, .01)
    x = sx * 12.15; lathe([(0, .22), (.12, .2), (.2, .1), (.34, .07), (.38, 0)], (x, 0, 3.0), GOLD, 40, "y"); tube([(x, -.2, 3.0), (x, -.62, 2.82), (x, -.78, 3.2)], .055, GOLD); lathe([(0, -.08), (.09, -.05), (.05, .02), (.16, .08), (.2, .16)], (x, -.78, 3.2), GOLD, 32)
    b = lathe([(.17, 0), (.30, .16), (.34, .42), (.27, .74), (.33, .98), (.31, .98), (.25, .74), (.31, .42), (.27, .18), (.1, .04)], (x, -.78, 3.34), BULB, 48); glow("house", b, BULB, 26); lamp("house", "POINT", (x, -1.15, 3.9), (1, .56, .22), 95, .3); lamp("house", "POINT", (x, -.78, 4.7), (1, .56, .22), 40, .2)
    for q in (-1, 1): tube([(x, -.12, 3.0), (x + q * .42, -.16, 2.72), (x + q * .62, -.12, 3.08), (x + q * .44, -.14, 3.22), (x + q * .40, -.12, 3.04)], .045, GOLD, lambda u: 1 - .5 * u)
    lathe([(0, .30), (.05, .26), (.05, .05), (.11, .0), (.12, -.08), (.05, -.2), (0, -.3)], (x, -.14, 2.62), GOLD, 24)

# ---------- The boxes, with somebody in each ----------
def mousehead(x, y, z, ear=1.0, snout=1.0):
    """A mouse's head, looking at -y: cheeks, a snout that runs to a point, ears like shallow bowls that grow out of it."""
    x_ = np.abs(x); d = G.ball(x, y, z, (0, .05, .02), (.93, .88, .88)); d = G.melt(d, G.ball(x_, y, z, (.40, -.50, -.26), (.44, .42, .38)), .30); d = G.melt(d, G.limb(x, y, z, (0, -.55, -.12), (0, -1.16 * snout, -.20), .46, .19), .34)
    d = G.carve(d, G.ball(x_, y, z, (EYE[0], EYE[1] - .22, EYE[2]), (.24, .22, .25)), .16)   # room for the eyes
    ca, sa = math.cos(.30), math.sin(.30); ex, ez = x_ - .74, z - .80; q = ex * ca - ez * sa; r = ex * sa + ez * ca; e = np.sqrt(q * q + (r * .86) ** 2) - .58 * ear
    bowl = y - .20 + (q * q + r * r) * .42; e = np.maximum(e, np.abs(bowl) - .085); e = -G.melt(-e, -(np.abs(bowl) - .085), .09)
    return G.melt(d, e, .16)
EYE = (.385, -.70, .20)
def head(fur, ear=1.0, snout=1.0, h=.035, n=52000, seed=1):
    c = np.array(FURS[fur], np.float32); o = G.shape("head", lambda x, y, z: mousehead(x, y, z, ear, snout), (-1.75, -1.6, -1.2), (1.75, 1.2, 1.85), h, SKIN)
    def look(P):
        x_, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; ex, ez = x_ - .74, z - .80; r = np.hypot(ex, ez * .9); inner = sm(.52 * ear, .42 * ear, r) * sm(.03, -.03, y - .20 + r * r * .42) * sm(.55, .75, np.hypot(x_, z)); pale = sm(.62, .30, np.hypot(x_ - .16, (z + .42) * 1.1)) * sm(-.35, -.75, y)
        C = np.repeat(c[None], len(P), 0) * (1 + .10 * np.sin(P[:, :1] * 7 + P[:, 2:] * 5)); C = C * (1 - pale[:, None]) + np.array((.70, .60, .50)) * pale[:, None]; return C * (1 - inner[:, None]) + np.array((.58, .22, .18)) * inner[:, None]
    paint(o, look)
    def long(P): x_, z = np.abs(P[:, 0]), P[:, 2]; r = np.hypot(x_ - .74, z - .80); e = sm(.62 * ear, .45 * ear, r) * sm(.5, .7, np.hypot(x_, z)); f = sm(-.95, -.6, P[:, 1]); front = sm(.03, -.03, P[:, 1] - .20 + r * r * .42); return .125 * (1 - .60 * e - .32 * e * front) * (.35 + .65 * f) * (1 - .75 * sm(.22, .10, np.hypot(x_ - EYE[0], (z - EYE[2]))) * (P[:, 1] < -.4))
    def flow(P): return np.stack([P[:, 0] * .5, np.ones(len(P)) * .9, P[:, 2] * .3 - .45], 1)
    pale = lambda P: sm(.62, .30, np.hypot(np.abs(P[:, 0]) - .16, (P[:, 2] + .42) * 1.1)) * sm(-.35, -.75, P[:, 1])
    G.fur(o, n, lambda P: long(P) * (1 - .97 * (pale(P) > .5)), flow, hair(FURS[fur]), .0085, .30, seed, .13); G.fur(o, n // 2, lambda P: long(P) * np.maximum(.02, pale(P) > .35), flow, hair((.74, .64, .54)), .0085, .30, seed + 50, .13); return o
def extras(whisk=True, eyes=False):
    ball((0, -1.36, -.17), .125, PINK, 4, (1.25, .9, .9)); tube([(0, -1.33, -.26), (0, -1.28, -.38)], .014, BLACK)
    for q in (-1, 1):
        tube([(0, -1.28, -.38), (q * .10, -1.20, -.43), (q * .20, -1.06, -.41)], .014, BLACK)
        if eyes: ball((q * EYE[0], EYE[1] + .02, EYE[2]), .135, BLACK, 4)
        if whisk:
            for i in range(3): tube([(q * .26, -1.02, -.26 - i * .05), (q * .82, -1.10, -.14 - i * .14), (q * 1.32, -.92, -.12 - i * .26)], .011, WHITE, lambda u: 1.1 - .85 * u)
def hats(hat):
    if hat == "top":
        with Parts() as p: lathe([(0, 0), (.86, 0), (.93, .05), (.90, .11), (.60, .09), (.55, .20), (.58, .80), (.55, .86), (0, .87)], (0, 0, 0), BLACK, 64); lathe([(.555, .13), (.575, .15), (.575, .34), (.555, .36)], (0, 0, 0), RED, 64)
        p.put((0, .06, .70), .92, (.05, .10, 0))
    if hat == "bow":
        with Parts() as p:
            for q in (-1, 1): o = G.shape("bow", lambda x, y, z: G.melt(G.limb(x, y, z, (0, 0, 0), (.42, 0, .10), .09, .25), G.limb(x, y, z, (0, 0, 0), (.42, 0, -.10), .09, .22), .1), (-.2, -.4, -.5), (.85, .4, .5), .03, LILAC); o.scale = (q, .8, 1)
            ball((0, -.03, 0), .12, LILAC, 4, (.9, 1, 1.1))
        p.put((0, .20, 1.04), 1.05, (-.15, 0, 0))
    if hat == "bun": o = G.shape("bun", lambda x, y, z: G.melt(G.ball(x, y, z, (0, .1, .42), (.72, .72, .60)), G.ball(x, y, z, (0, .26, 1.12), (.36, .36, .32)) + .025 * np.sin(np.arctan2(x, y - .26) * 5 + z * 14), .10), (-1, -.9, -.4), (1, 1.1, 1.7), .03, WHITE); tube([(-.42, .30, 1.02), (.40, .20, 1.24)], .022, GOLD)
def guest(x, y, z, k, fur, turn, hat=None, cloth=0, ears=.94, tilt=0, eyes=False, seed=1):
    """Somebody in the audience: head, neck and shoulders, dressed for the evening."""
    with Parts() as g:
        head(fur, ears, seed=seed, n=60000 if not eyes else 40000); extras(eyes=eyes); hats(hat)
        G.shape("body", lambda x, y, z: G.melt(G.ball(x, y, z, (0, .12, -2.0), (1.02, .78, 1.05)), G.limb(np.abs(x), y, z, (0, .1, -1.35), (.70, .1, -1.50), .34), .3), (-1.4, -1.1, -3.3), (1.4, 1.2, -.7), .05, CLOTH[cloth])
        if eyes: lathe([(.40, 0), (.50, .04), (.44, .10)], (0, -.02, -.98), WHITE, 40); [ball((q * .15, -.66, -1.16), .13, RED if hat == "top" else GOLD, 4, (1.2, .6, .8)) for q in (-1, 1)]
    return g.put((x, y, z), k, (0, tilt, turn))
for sx in (-1, 1):
    cx = sx * 12.1; plate(rrect(2.5, 3.1, 1.2, 14, cx, .3), [], -.02, .04, DARK, .01); sweep(rrect(2.55, 3.15, 1.24, 14, cx, .3), [(.16, -.1), (.14, .14), (.02, .2), (-.08, .1), (-.1, -.1)], GOLD, True, 0)
    for q in (-1, 1): drape(cx + q * 1.02, cx + q * .42, -1.2, 1.72, -.06, 3, .07, seed=q + 5, nx=80, nz=40, tie=(cx + q * 1.02, -.1, .8))
    n = 90; v, f = [], []; prof = [(-2.62, .25), (-2.55, .62), (-2.4, .8), (-2.2, .98), (-1.7, 1.2), (-1.35, 1.16), (-1.2, 1.2), (-1.12, 1.32), (-.98, 1.34), (-.92, 1.22)]
    for i in range(n + 1):
        a = math.pi * i / n; r = 1 - .035 * abs(math.sin(a * 9))
        for z, R in prof: v.append((cx - math.cos(a) * 1.55 * R / 1.2 * (r if -2.3 < z < -1.3 else 1), -math.sin(a) * 1.05 * R / 1.2 * (r if -2.3 < z < -1.3 else 1), z))
    m = len(prof)
    for i in range(n):
        for j in range(m - 1): f.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
    mesh("balcony", v, f, GOLD)
    lathe([(0, 0), (.05, .02), (.10, .10), (.05, .2), (.16, .30), (.30, .42), (.34, .56), (.25, .66), (.30, .80)], (cx, -.22, -3.2), GOLD, 40)
    b = ball((cx + sx * .95, -.95, -.72), .1, BULB, 3); lathe([(.24, 0), (.13, .26), (.1, .26)], (cx + sx * .95, -.95, -.72), LAC, 32); glow("house", b, BULB, 26); lamp("house", "POINT", (cx + sx * .7, -1.1, -.6), (1, .58, .25), 9, .1); lamp("house", "AREA", (cx, -.7, 1.5), (1, .5, .25), 7, .5, (cx, -.4, -1))
guest(-12.62, -.62, -.34, .42, 1, .30, "bun", 2, eyes=True); guest(-11.66, -.60, -.22, .44, 2, .42, "top", 1, eyes=True); guest(12.02, -.62, -.28, .45, 3, -.38, "bow", 0, eyes=True)
with Parts() as gl_:   # her opera glasses, on a stick, resting on the rail
    for q in (-.11, .11): lathe([(0, 0), (.08, .01), (.10, .16), (.085, .17), (.075, .14), (0, .14)], (q, 0, 0), GOLD, 24, "y")
    box(-.06, .06, -.12, -.03, -.02, .03, GOLD, .015, 2); tube([(.19, -.06, 0), (.30, -.05, -.14), (.36, -.03, -.34)], .018, GOLD)
gl_.put((-12.30, -1.16, -.84), 1.0, (0, 0, .25))

# ---------- The stage: valance, curtains tied back, footlights ----------
def swag(x0, x1, z0, dip, y, mt=VEL, seed=0):
    nx, nz = 90, 40; v, f = [], []
    for i in range(nx + 1):
        for j in range(nz + 1):
            u, t = i / nx, j / nz; sag = 4 * u * (1 - u); z = z0 - t * (.42 + dip * sag); w = math.sin((t * (3.2 + sag * 1.4)) * 2 * math.pi + noise.noise(Vector((u * 3, seed, 0)))) * .085 * (.3 + sag); v.append((x0 + (x1 - x0) * u, y - .12 - w - .26 * sag * math.sin(t * math.pi * .8), z))
    for i in range(nx):
        for j in range(nz): f.append((i * (nz + 1) + j, (i + 1) * (nz + 1) + j, (i + 1) * (nz + 1) + j + 1, i * (nz + 1) + j + 1))
    o = mesh("swag", v, f, mt)
    for i in range(0, nx + 1, 1): e = v[i * (nz + 1) + nz]; box(e[0] - .035, e[0] + .035, e[1] - .03, e[1] + .02, e[2] - .17, e[2] + .02, GOLD if i % 2 else OLD, .015, 1)
drape(-9.4, 9.4, 4.6, 5.9, -.42, 40, .10, seed=3, nx=700, nz=14)
for i in range(7): x = -9.3 + i * 18.6 / 7; swag(x - .1, x + 18.6 / 7 + .1, 5.62, .62, -.6 - .05 * (i % 2), seed=i)
for i in range(8):
    x = -9.3 + i * 18.6 / 7; tube([(x, -1.0, 5.7), (x, -1.0, 5.1)], .07, GOLD); lathe([(0, 0), (.13, -.04), (.11, -.14), (.07, -.18), (.12, -.24), (.16, -.6), (0, -.6)], (x, -1.0, 5.12), GOLD, 24)
for sx in (-1, 1):
    drape(sx * 9.45, sx * 8.12, -4.75, 5.2, -.34, 4, .26, seed=sx + 4, nx=240, tie=(sx * 9.35, -1.6, .62)); tube([(sx * 9.62, -.5, -1.30), (sx * 9.45, -1.0, -1.42), (sx * 9.1, -1.16, -1.62), (sx * 8.75, -.98, -1.66), (sx * 8.62, -.6, -1.56), (sx * 8.75, -.3, -1.5)], .085, GOLD, None, 8); ball((sx * 9.24, -1.2, -1.58), .15, GOLD, 4)
    for q, l in ((-.1, .55), (.13, .8)): tube([(sx * 9.24, -1.2, -1.6), (sx * (9.24 + q), -1.2, -1.75), (sx * (9.24 + q), -1.2, -1.62 - l)], .035, GOLD); lathe([(0, .1), (.10, .06), (.12, 0), (.07, -.06), (.10, -.12), (.15, -.62), (0, -.60)], (sx * (9.24 + q), -1.2, -1.66 - l), GOLD, 28)
box(-9.6, 9.6, -1.5, .4, -5.12, -4.72, BOARD, .05); box(-9.6, 9.6, -1.72, -1.44, -5.12, -4.70, OLD, .07); box(-9.9, 9.9, -1.75, .5, -7.6, -5.1, LAC, .1); sweep([(-9.9, -5.22), (9.9, -5.22)], [(-.06, 1.74), (-.05, 1.86), (.04, 1.9), (.1, 1.82), (.1, 1.7)], GOLD, False); sweep([(-9.9, -6.72), (9.9, -6.72)], [(-.06, 1.74), (-.05, 1.84), (.04, 1.86), (.1, 1.8), (.1, 1.7)], GOLD, False)
for i in range(13):
    x = -7.5 + i * 1.25; n = 24; v, f = [], []
    for a in range(n + 1):
        for j in range(9): t, q = math.pi * a / n, j / 8; rr = .40 * math.sin(q * math.pi / 2) * (1 - .06 * abs(math.sin(t * 5))); v.append((x - math.cos(t) * rr, -1.62 - .20 * (1 - q) + .02, -4.74 + math.sin(t) * rr))
    for a in range(n):
        for j in range(8): f.append((a * 9 + j, (a + 1) * 9 + j, (a + 1) * 9 + j + 1, a * 9 + j + 1))
    mesh("shell", v, f, GOLD); b = ball((x, -1.44, -4.60), .085, BULB, 3); glow("foot", b, BULB, 5); lamp("foot", "SPOT", (x, -1.35, -4.42), (1, .62, .27), 46, .12, (x, -.1, 1.4), 105)
for sx in (-1, 1): # a carved fan at each end of the stage
    for i in range(7): a = math.radians(6 + i * 28); L = .62 + .34 * math.sin(math.radians(6 + i * 28)); o = ball((0, 0, 0), 1, GOLD, 4, (L * .5, .11, .125)); o.location = (sx * 8.3 + math.cos(a) * (.18 + L * .5), -1.80, -6.22 + math.sin(a) * (.18 + L * .5)); o.rotation_euler = (0, -a, 0)
    lathe([(0, .22), (.14, .19), (.24, .08), (.26, 0)], (sx * 8.3, -1.74, -6.22), GOLD, 32, "y")
    for q in (-1, 1): tube([(sx * 8.3 + q * .2, -1.80, -6.30), (sx * 8.3 + q * .72, -1.84, -6.44), (sx * 8.3 + q * 1.18, -1.84, -6.34), (sx * 8.3 + q * 1.12, -1.84, -6.12), (sx * 8.3 + q * .92, -1.84, -6.20)], .065, GOLD, lambda u: 1.1 - .55 * u)
PX0, PX1, PZ0, PZ1 = -6.2, 6.2, -5.44, -6.24; plate(rrect(PX1 - PX0 + .3, PZ0 - PZ1 + .16, .2, 8, 0, (PZ0 + PZ1) / 2), [], -1.83, .1, DARK, .03); sweep(rrect(PX1 - PX0 + .3, PZ0 - PZ1 + .16, .2, 8, 0, (PZ0 + PZ1) / 2), [(.07, 0), (.05, .1), (-.03, .1), (-.06, 0)], GOLD, True, -1.8)

# ---------- The floor, the popcorn machine, the usher ----------
box(-20, 20, -14, .5, -9.9, -9.6, mat("carpet", (.012, .030, .036), .9, sheen=.6, bump=(18, .3)), 0)
def put(o0, x, y, z, k):
    e = bpy.data.objects.new("group", None); bpy.context.scene.collection.objects.link(e)
    for o in [o for o in bpy.data.objects if o not in o0 and o != e and not o.parent]: o.parent = e
    e.location = (x, y, z); e.scale = (k, k, k)
gl = bpy.data.materials.new("glass"); gl.use_nodes = True; t = gl.node_tree; a_, b_, c_, d_ = (t.nodes.new("ShaderNode" + k) for k in ("BsdfTransparent", "BsdfGlossy", "MixShader", "Fresnel")); b_.inputs["Roughness"].default_value = .03; d_.inputs[0].default_value = 1.35; t.links.new(d_.outputs[0], c_.inputs[0]); t.links.new(a_.outputs[0], c_.inputs[1]); t.links.new(b_.outputs[0], c_.inputs[2]); t.links.new(c_.outputs[0], t.nodes["Material Output"].inputs[0])
with Parts() as pc_:   # the popcorn cart
    box(-1.12, 1.12, -.88, .88, -2.6, -.27, RED, .09); box(-1.24, 1.24, -1, 1, -.34, -.16, GOLD, .05); box(-1.18, 1.18, -.94, .94, -2.7, -2.5, GOLD, .05)
    for x in (-1.12, 1.12):
        for y in (-.88, .88): lathe([(.055, 0), (.085, .05), (.085, .12), (.05, .18), (.05, 1.62), (.085, 1.68), (.085, 1.75), (.055, 1.8)], (x, y, -.17), GOLD, 24)
    mesh("pane", [(-1.1, -.89, -.12), (1.1, -.89, -.12), (1.1, -.89, 1.6), (-1.1, -.89, 1.6)], [(0, 1, 2, 3)], gl, False); mesh("pane", [(1.12, -.86, -.12), (1.12, .86, -.12), (1.12, .86, 1.6), (1.12, -.86, 1.6)], [(0, 1, 2, 3)], gl, False); box(-1.24, 1.24, -1, 1, 1.60, 1.74, GOLD, .05)
    # a striped roof with a scalloped edge
    N = 12
    for side, (ax, half, dep) in enumerate((("x", 1.30, 1.06), ("y", 1.06, 1.30))):
        for q in ((-1,) if side == 0 else (1, -1)):
            for i in range(N if side == 0 else 10):
                M_ = N if side == 0 else 10; u0, u1 = -1 + 2 * i / M_, -1 + 2 * (i + 1) / M_; v, f = [], []
                for j in range(9):
                    t = j / 8; w = 1 - .62 * t; zz = 1.74 + .62 * t ** .8; d = dep * (1 - .62 * t)
                    for u in (u0, u1): v.append((u * half * w, q * d, zz) if ax == "x" else (q * d, u * half * w, zz))
                for j in range(8): f.append((j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2))
                m0 = len(v); c = (u0 + u1) / 2
                for a in range(13): aa = math.pi * a / 12; uu = c + math.cos(aa) * (u1 - u0) / 2; v.append((uu * half, q * (dep + .012), 1.75 - .05 - math.sin(aa) * .13) if ax == "x" else (q * (dep + .012), uu * half, 1.75 - .05 - math.sin(aa) * .13))
                v += [(u0 * half, q * (dep + .012), 1.77), (u1 * half, q * (dep + .012), 1.77)] if ax == "x" else [(q * (dep + .012), u0 * half, 1.77), (q * (dep + .012), u1 * half, 1.77)]
                f.append(tuple(range(m0, m0 + 15))); mesh("awning", v, f, CREAM if i % 2 else RED, False)
    box(-.50, .50, -.41, .41, 2.33, 2.42, GOLD, .03); ball((0, 0, 2.54), .15, GOLD, 4)
    # the sign, hung in front of the roof on two chains
    pts = [(1.02 * math.cos(a), 2.10 + .36 * math.sin(a)) for a in [2 * math.pi * i / 60 for i in range(60)]]; plate(pts, [], -1.24, .10, RED, .03); sweep(pts, [(.06, 0), (.05, .09), (-.02, .09), (-.05, 0)], GOLD, True, -1.22)
    fc = bpy.data.curves.new("t", "FONT"); fc.body = "POP!"; fc.font = bpy.data.fonts.load("C:/Windows/Fonts/georgiab.ttf"); fc.size = .62; fc.align_x = "CENTER"; fc.extrude = .025; fc.bevel_depth = .010; ft = link(bpy.data.objects.new("t", fc), IVORY); ft.location = (0, -1.27, 1.90); ft.rotation_euler = (math.pi / 2, 0, 0); glow("corn", ft, IVORY, 1.3)
    random.seed(4)
    for i in range(430): a, r = random.random() * 6.28, math.sqrt(random.random()); x, y = math.cos(a) * r * .98, math.sin(a) * r * .74; ball((x, y, -.10 + random.random() * (.98 - r * .62)), .085 + random.random() * .035, CORN, 3, bumps=.6, freq=2.4, seed=i)
    lathe([(0, 0), (.24, .02), (.34, .14), (.36, .36), (.31, .42), (.29, .38), (0, .38)], (0, .1, 1.02), GOLD, 40); tube([(0, .1, 1.38), (0, .1, 1.62)], .035, GOLD); tube([(-.34, .1, 1.24), (-.62, .1, 1.20)], .03, GOLD); ball((-.66, .1, 1.19), .06, BLACK, 3)
    for i in range(16): a, r = random.random() * 6.28, random.random() * .24; ball((math.cos(a) * r, .1 + math.sin(a) * r, 1.42 + random.random() * .07), .075, CORN, 3, bumps=.6, freq=2.4, seed=i)
    sweep(rrect(1.7, 1.25, .12, 8, 0, -1.30), [(.05, 0), (.04, .07), (-.03, .07), (-.05, 0)], GOLD, True, -.90)
    for i in range(7): a = math.radians(i * 30); o = ball((0, 0, 0), 1, GOLD, 4, (.20, .05, .06)); o.location = (math.cos(a) * .30, -.90, -1.45 + math.sin(a) * .30); o.rotation_euler = (0, -a, 0)
    lathe([(0, .10), (.09, .08), (.13, .03), (.14, 0)], (0, -.89, -1.45), GOLD, 32, "y")
    lamp("corn", "AREA", (0, 0, 1.56), (1, .66, .28), 62, 1.2, (0, 0, 0)); lamp("corn", "AREA", (0, -1.7, 1.9), (1, .62, .26), 20, .9, (0, -4, -1))
pc_.put(at(-11.45, -6.5, -3.2), 1.0, (0, 0, .0))

# ---------- The usher ----------
class Axis:
    """A frame along a direction: for a hand closed round a stick."""
    def __init__(s, at, d, up=(0, 0, 1)): s.o = Vector(at); s.d = Vector(d).normalized(); s.r = s.d.cross(Vector(up)).normalized(); s.u = s.r.cross(s.d)
    def p(s, a, r, h): return tuple(s.o + s.d * h + (s.r * math.cos(a) + s.u * math.sin(a)) * r)
def fist(ax, r, side, mt=WHITE):
    """A glove closed round a stick of radius r; the back of the hand is at angle `side`."""
    F_ = [[ax.p(side + s * a, r + .075, -.21 + i * .14) for a in (.3, .95, 1.6, 2.25, 2.8)] for i, s in enumerate((1, 1, 1, 1))]; T_ = [ax.p(side - a, r + .08, .16 + .05 * k) for k, a in enumerate((.35, 1.0, 1.7))]; B_ = ax.p(side, r + .16, 0)
    def f(x, y, z):
        d = G.ball(x, y, z, B_, (.24, .24, .27)); 
        for L in F_:
            for a, b in zip(L, L[1:]): d = G.melt(d, G.limb(x, y, z, a, b, .078), .045)
        for a, b in zip(T_, T_[1:]): d = G.melt(d, G.limb(x, y, z, a, b, .088), .06)
        return G.melt(d, G.limb(x, y, z, T_[0], B_, .10), .1)
    c = ax.o; return G.shape("glove", f, [c[i] - .75 for i in range(3)], [c[i] + .75 for i in range(3)], .018, mt), B_
def sleeve(a, b, c, mt=COAT):
    """Shoulder, elbow, wrist."""
    A, B, C_ = map(Vector, (a, b, c)); c = tuple(C_ - (C_ - B).normalized() * .22); lo = [min(p[i] for p in (A, B, C_)) - .5 for i in range(3)]; hi = [max(p[i] for p in (A, B, C_)) + .5 for i in range(3)]
    G.shape("sleeve", lambda x, y, z: G.melt(G.limb(x, y, z, a, b, .31, .26), G.limb(x, y, z, b, c, .26, .235), .10) + .012 * np.sin(24 * (z + x * .6)) * np.exp(-((x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2) * 9), lo, hi, .026, mt)
    d = (C_ - B).normalized(); m = d.to_track_quat("Z", "Y"); o = lathe([(.20, -.20), (.262, -.18), (.272, -.02), (.262, .04), (.20, .05)], (0, 0, 0), GOLD, 40); o.location = C_; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = m
    o = lathe([(.16, .0), (.225, .04), (.235, .10), (.19, .14), (.12, .14)], (0, 0, 0), WHITE, 40); o.location = C_; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = m
ux, uy, uz = at(11.45, -5.35, -3.6)
with Parts() as us_:
    head(0, 1.02, n=90000, seed=9); extras()
    with Parts() as cap_: lathe([(.50, 0), (.56, .02), (.575, .12), (.56, .20), (.55, .50), (.52, .56), (.46, .585), (0, .60)], (0, 0, 0), COAT, 64); lathe([(.565, .02), (.60, .05), (.60, .15), (.565, .18)], (0, 0, 0), GOLD, 64); lathe([(.548, .47), (.572, .49), (.565, .53), (.53, .55)], (0, 0, 0), GOLD, 64); ball((0, 0, .62), .07, GOLD, 4); lathe([(0, .05), (.07, .04), (.10, 0)], (0, -.575, .33), GOLD, 24, "y")
    cap_.put((.0, -.10, .72), 1.05, (.16, .13, 0))
    G.shape("coat", lambda x, y, z: G.melt(G.melt(G.ball(x, y, z, (0, .08, -2.05), (.90, .72, 1.02)), G.limb(np.abs(x), y, z, (0, .05, -1.30), (.66, .05, -1.42), .32), .3), G.limb(x, y, z, (0, .08, -2.6), (0, .08, -3.15), .84, .92), .3), (-1.4, -1.2, -4.1), (1.4, 1.3, -.7), .035, COAT)
    coat_ = bpy.data.objects["coat"]; bpy.context.view_layer.update()
    def front(x, z): hit, p, *_ = coat_.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0))); return p.y if hit else -.6
    lathe([(.42, 0), (.53, .03), (.52, .17), (.44, .20)], (0, .0, -1.02), COAT, 48); lathe([(.535, .13), (.555, .16), (.53, .20)], (0, .0, -1.02), GOLD, 48); lathe([(.54, -.02), (.565, .02), (.54, .05)], (0, .0, -1.02), GOLD, 48)
    for i in range(5):
        z = -1.46 - i * .32; w = (.24, .33, .36, .35, .33)[i]
        for q in (-1, 1): ball((q * w, front(w, z) - .045, z), .078, GOLD, 4, (1, .7, 1))
        tube([(x, front(x, z) - .03, z - .05 * (1 - (x / w) ** 2)) for x in [w * (k / 4 - 1) for k in range(9)]], .026, GOLD)
    for q in (-1, 1): # epaulettes: a pad and a fringe
        with Parts() as e_:
            ball((0, 0, 0), .30, GOLD, 5, (1.05, .95, .28))
            for i in range(26): a = 2 * math.pi * i / 26; tube([(math.cos(a) * .27, math.sin(a) * .25, -.02), (math.cos(a) * .315, math.sin(a) * .29, -.09), (math.cos(a) * .315, math.sin(a) * .29, -.20)], .022, GOLD, None, 3)
        e_.put((q * .86, .04, -1.17), 1, (0, q * .30, 0))
    TD = Vector((-.80, -.56, .20)).normalized(); T0 = Vector((-.62, -1.16, -2.18)); ax = Axis(T0, TD); g_, B_ = fist(ax, .105, 2.6)
    sleeve((-.86, .02, -1.46), (-1.22, -.20, -2.30), tuple(Vector(B_) + Vector((-.16, .24, -.06)))); G.shape("wrist", lambda x, y, z: G.limb(x, y, z, tuple(Vector(B_) + Vector((-.16, .24, -.06))), B_, .15, .17), [min(B_[i], B_[i] + (-.16, .24, -.06)[i]) - .3 for i in range(3)], [max(B_[i], B_[i] + (-.16, .24, -.06)[i]) + .3 for i in range(3)], .02, WHITE)
    t0 = lathe([(0, -.42), (.10, -.42), (.125, -.38), (.105, -.34), (.105, .30), (.13, .36), (.20, .52), (.24, .56), (.24, .74), (.215, .76), (.205, .70), (0, .68)], (0, 0, 0), GOLD, 48); t0.location = T0; t0.rotation_mode = "QUATERNION"; t0.rotation_quaternion = TD.to_track_quat("Z", "Y"); lens = ball((0, 0, .70), .195, BULB, 4, (1, 1, .22)); lens.parent = t0; glow("torch", lens, BULB, 60)
    # the other hand: a strip of tickets
    ax2 = Axis((1.10, -.62, -2.72), (.25, -1, .12)); g2_, B2 = fist(ax2, .03, .55); W2 = tuple(Vector(B2) + Vector((.05, .22, .26))); sleeve((.86, .02, -1.46), (1.30, .06, -2.16), W2); G.shape("wrist2", lambda x, y, z: G.limb(x, y, z, W2, B2, .15, .17), [min(B2[i], W2[i]) - .3 for i in range(3)], [max(B2[i], W2[i]) + .3 for i in range(3)], .02, WHITE)
    v, f = [], []
    for i in range(31): u = i / 30; zz = -2.60 - u * 1.25; yy = -.80 - .16 * math.sin(u * 5) - u * .1; xx = 1.02 + .10 * math.sin(u * 4.2); half = .15 * (1 - .22 * (1 if i % 10 == 0 and 0 < i < 30 else 0)); v += [(xx - half, yy, zz), (xx + half, yy - .03, zz)]
    for i in range(30): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    mesh("tickets", v, f, CREAM)
    for i in range(3): # what is printed on them
        a = i * 10 + 2; vv = [((v[k * 2 + j][0] - v[k * 2][0]) * .0 + v[k * 2][0] * (.82 if j == 0 else .18) + v[k * 2 + 1][0] * (.18 if j == 0 else .82), v[k * 2][1] - .025, v[k * 2][2]) for k in range(a, a + 7) for j in (0, 1)]; mesh("print", vv, [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(6)], RED)
    for q in (-1, 1): G.shape("leg", lambda x, y, z: G.limb(x, y, z, (q * .42, .08, -3.0), (q * .44, .06, -4.6), .40, .34), (q * .42 - .6, -.6, -5.2), (q * .42 + .6, .7, -2.4), .05, BLACK); tube([(q * .80, .06, -3.3), (q * .78, .04, -4.8)], .03, GOLD)
    tube([(.35, .8, -3.3), (1.05, 1.05, -3.6), (1.75, .8, -3.2), (1.72, .6, -2.5), (1.46, .6, -2.2)], .085, PINK, lambda u: 1.1 - .75 * u)
USHER = us_.put((ux, uy, uz), .86, (0, 0, -.42)).matrix_world.copy(); TIP = USHER @ (T0 + TD * .80); tx, ty, tz = TIP
lamp("room", "AREA", (ux - 5.5, uy - 7, uz + 3), (1, .66, .44), 120, 2.2, (ux, uy, uz - .6)); lamp("house", "AREA", (ux - 4, uy - 6, uz + 4), (1, .62, .34), 130, 2.0, (ux, uy, uz - .4))
lamp("torch", "SPOT", (tx, ty, tz), (1, .80, .50), 900, .08, (1.0, -7, -8.6), 40); lamp("torch", "POINT", (tx - .1, ty - .3, tz + .2), (1, .74, .42), 14, .15)

# ---------- The front row ----------
def seat(x, z, y, k):
    X, Y, Z = at(x, z, y); arc = [(1.12 * math.cos(math.pi * i / 30), .1 + .8 * math.sin(math.pi * i / 30) ** .8) for i in range(31)]
    plate([(X + k * a, Z + k * b) for a, b in [(-1.12, -3.4), (1.12, -3.4), *arc]], [], Y, .6 * k, SEAT, .26 * k, 8); sweep([(X + k * a * 1.07, Z + k * (b * 1.03 + .02)) for a, b in arc[::-1]], [(-.05, 0), (-.03, .12), (.05, .12), (.07, 0), (.07, -.4)], OLD, False, Y + .2)
ROW = [(-7.0, 0, .62, None, .92), (-4.65, 1, .66, "top", .90), (-2.35, 2, .60, None, 1), (0, 3, .52, None, 1.12), (2.25, 1, .64, "bow", .92), (4.7, 4, .66, None, .86), (7.05, 2, .60, "bun", .92)]; HEADS = []
for i, (x, fu, k, hat, ears) in enumerate(ROW):
    z = -7.80 + {1: -.17, 3: -.10}.get(i, 0); y = -7.4; seat(x, -9.42, y - .9, .80); X, Y, Z = at(x, z, y); guest(X, Y, Z, k * .80, fu, (.12, -.2, .15, 0, -.25, .1, -.1)[i] + math.pi, hat, [0, 1, 2, 3, 2, 4, 1][i], ears, (-.05, .04, -.06, 0, .05, -.04, -.02)[i], seed=i); HEADS.append((x, z, k * .80 * 24 / 16.6))
X, Y, Z = at(3.52, -8.25, -7.6); lathe([(.24, 0), (.36, .75), (.34, .75)], (X, Y, Z - .5), WHITE, 8)
for i in range(26): a, r = random.random() * 6.28, math.sqrt(random.random()) * .3; ball((X + math.cos(a) * r, Y + math.sin(a) * r, Z + .24 + random.random() * .2 * (1 - r * 2)), .075, CORN, 2, bumps=.55, freq=2.2, seed=i)

# ---------- Light ----------
lamp("room", "AREA", (0, -20, 10), (1, .42, .34), 700, 12, (0, 0, -2)); lamp("room", "AREA", (-15, -14, 2), (.62, .34, .9), 260, 6, (-6, 0, -3)); lamp("room", "AREA", (15, -14, 2), (.62, .34, .9), 260, 6, (6, 0, -3))
lamp("house", "AREA", (0, -8, 11), (1, .55, .26), 1500, 7, (0, 0, -1)); lamp("house", "AREA", (0, -14, 5), (1, .5, .24), 420, 6, (0, -4, -8))
NX, NZ = 8, 4; m = mat("screen", (0, 0, 0), .5, emit=(1, 1, 1), strength=1); SCR = plate(rrect(W + .1, H + .1, .3), [], .2, .05, m, .01); t = m.node_tree; b = t.nodes["Principled BSDF"]; g = add(t, "NewGeometry"); sp = add(t, "SeparateXYZ"); t.links.new(g.outputs["Position"], sp.inputs[0]); knobs = {}
def tent(out, key, step, first, last):
    """1 at the knob, falling to 0 one step away; the outer ones stay 1 up to the edge."""
    v = add(t, "Value"); knobs[key] = v.outputs[0]; cl = add(t, "Clamp"); cl.inputs[1].default_value, cl.inputs[2].default_value = min(first, last), max(first, last); t.links.new(sp.outputs[out], cl.inputs[0]); su = add(t, "Math", operation="SUBTRACT"); t.links.new(cl.outputs[0], su.inputs[0]); t.links.new(v.outputs[0], su.inputs[1])
    ab = add(t, "Math", operation="ABSOLUTE"); t.links.new(su.outputs[0], ab.inputs[0]); di = add(t, "Math", operation="DIVIDE"); t.links.new(ab.outputs[0], di.inputs[0]); di.inputs[1].default_value = step; on = add(t, "Math", operation="SUBTRACT"); on.inputs[0].default_value = 1; t.links.new(di.outputs[0], on.inputs[1]); mx = add(t, "Math", operation="MAXIMUM"); t.links.new(on.outputs[0], mx.inputs[0]); mx.inputs[1].default_value = 0; return mx.outputs[0]
dx, dz = W / NX, H / NZ; xs = [-W / 2 + dx * (i + .5) for i in range(NX)]; zs = [H / 2 - dz * (j + .5) for j in range(NZ)]
mu = add(t, "Math", operation="MULTIPLY"); t.links.new(tent(0, "x", dx, xs[0], xs[-1]), mu.inputs[0]); t.links.new(tent(2, "z", dz, zs[-1], zs[0]), mu.inputs[1]); al = add(t, "Math", operation="MAXIMUM"); t.links.new(mu.outputs[0], al.inputs[0]); pw = add(t, "Math", operation="MULTIPLY"); t.links.new(al.outputs[0], pw.inputs[0]); lp = add(t, "LightPath"); iv = add(t, "Math", operation="SUBTRACT"); iv.inputs[0].default_value = 1; t.links.new(lp.outputs["Is Camera Ray"], iv.inputs[1]); fin = add(t, "Math", operation="MULTIPLY"); t.links.new(pw.outputs[0], fin.inputs[0]); t.links.new(iv.outputs[0], fin.inputs[1]); t.links.new(fin.outputs[0], b.inputs["Emission Strength"])
def only(g, patch=None):
    for k, things in groups.items():
        for q in things:
            if isinstance(q, tuple): q[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0
            else: q.hide_render = k != g
    for q in groups.get(g, []):
        if isinstance(q, tuple): q[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = q[1]
    pw.inputs[1].default_value = 3.0 if g == "screen" else 0; al.inputs[1].default_value = 0 if patch else 1
    if patch: knobs["x"].default_value, knobs["z"].default_value = patch
s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_depth = "16"; pct = s.render.resolution_percentage
def shoot(name): s.render.filepath = os.path.join(OUT, name + ".exr"); bpy.ops.render.render(write_still=True)
# The curtain, closed, and the one bulb that stays on at night. Neither is there in the other pictures.
CUR = [drape(-8.25, 8.25, -4.72, 4.9, -.30, 15, .34, seed=12, nx=1000, nz=110), drape(-8.25, 8.25, -4.72, -4.36, -.36, 15, .34, GOLD, 12, 1000, 8)]
GH = [lathe([(0, 0), (.62, 0), (.62, .06), (.2, .14), (.05, .22), (.04, 3.5), (.07, 3.56), (.07, 3.7), (0, 3.7)], (0, -1.0, -4.72), OLD, 40), ball((0, -1.0, -.80), .17, BULB, 4, (1, 1, 1.25))]
for i in range(6): a = math.pi * i / 6; GH.append(tube([(math.cos(a) * r, -1.0 + math.sin(a) * r, z) for r, z in [(.08, -1.05), (.30, -.92), (.34, -.68), (.18, -.42), (0, -.38), (-.18, -.42), (-.34, -.68), (-.30, -.92), (-.08, -1.05)]], .013, OLD))
lamp("ghost", "POINT", (0, -1.35, -.78), (1, .60, .26), 260, .14); groups["ghost"].append((BULB, 0)); lamp("room", "AREA", (7, -13, -2), (1, .62, .5), 60, 3, (10.6, -3.6, -5.5))
for o in CUR + GH: o.hide_render = True
BG = [o for o in bpy.data.objects if o.type in {"MESH", "CURVE", "FONT"} and o not in CUR and o not in GH]
CROP = os.environ.get("CROP")   # x0,y0,x1,y1 of the picture, from the top left: only that piece
if CROP: q = [float(v) for v in CROP.split(",")]; s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = q[0], q[2], 1 - q[3], 1 - q[1]
if ONLY == ["look"]: # everything at once, to see how it's coming along
    for things in groups.values():
        for q in things:
            if isinstance(q, tuple): q[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = q[1]
            else: q.hide_render = q in [z for z in groups["ghost"] if not isinstance(z, tuple)]
    pw.inputs[1].default_value = 1.6; al.inputs[1].default_value = 1; shoot("look")
for g in ["room", "screen", "house", "foot", "corn", "torch", "ghost"]:
    if ONLY and g not in ONLY: continue
    only(g)
    for o in CUR + GH: o.hide_render = g != "ghost"
    if g == "ghost": BULB.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0
    shoot(g)
    for o in CUR + GH: o.hide_render = True
if not ONLY or "curtain" in ONLY:
    s.render.use_border = s.render.use_crop_to_border = True; q = lambda x, z: ((x + VW / 2) / VW, 1 - (MID + VH / 2 - z) / VH); (s.render.border_min_x, s.render.border_min_y), (s.render.border_max_x, s.render.border_max_y) = q(-W / 2, -H / 2), q(W / 2, H / 2)
    for o in CUR: o.hide_render = False
    for g in ("foot", "house"): only(g); shoot("curtain-" + g)
    for o in GH: o.hide_render = False
    only("ghost"); em = BULB.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]; em.default_value = 40; shoot("curtain-ghost"); em.default_value = 0
    for o in CUR + GH: o.hide_render = True
    s.render.use_border = False
if not ONLY or "patches" in ONLY:
    s.render.resolution_percentage = max(8, pct // 4)
    for j, z in enumerate(zs):
        for i, x in enumerate(xs): only("screen", (x, z)); shoot(f"patch-{j * NX + i:02d}")
frame = lambda x, z: [round((x + VW / 2) / VW, 5), round((MID + VH / 2 - z) / VH, 5)]
json.dump({"tv": [*frame(-W / 2, H / 2), *frame(W / 2, -H / 2)], "panel": [*frame(*seen(PX0, -1.9, PZ0)), *frame(*seen(PX1, -1.9, PZ1))], "eyes": [frame(*seen(*(USHER @ Vector((q * EYE[0], EYE[1], EYE[2]))))) for q in (-1, 1)], "torch": frame(*seen(tx, ty, tz)), "corn": frame(-11.45, -5.75), "heads": [[*frame(x, z), round(k / VW, 5)] for x, z, k in HEADS]}, open(os.path.join(OUT, "palace.json"), "w"))
