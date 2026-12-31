"""Neon: a back alley in the rain. A huge screen stands on the wet ground, between a sign, a drinks machine and two small sets, and a
robot in a raincoat watches with you. Every light is a picture of its own; the big screen's light is also kept in 8 x 4 soft patches,
so the street takes the colours of whatever is on, where it's on.
  blender -b --factory-startup -P docs/tv/build/neon.py -- OUT_FOLDER 100 128          (then docs/tv/build/pack-neon.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import common; from common import *
import json, numpy as np, grown as G3
random.seed(12); D, CZ, VW, VH, MID = 20, .8, 27.0, 27.0 * 9 / 16, -1.85
s = start(cam_z=CZ, dist=D); c = s.camera.data; c.lens = 36 * D / VW; c.shift_y = (MID - CZ) / VW; s.render.resolution_x, s.render.resolution_y = 2560, 1440; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 12; s.cycles.caustics_reflective = False
G = -5.85   # the ground

def nodes(m): t = m.node_tree; return t, t.nodes, t.nodes["Principled BSDF"]
def add(t, kind, **v):
    n = t.nodes.new("ShaderNode" + kind)
    for k, x in v.items(): setattr(n, k, x)
    return n
def ramp(t, src, stops):
    r = add(t, "ValToRGB"); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (p, col) in zip(e, stops): q.position = p; q.color = (*col, 1) if len(col) == 3 else col
    t.links.new(src, r.inputs[0]); return r
def worn(name, col, dirt, rough=.45, metal=0, coat=0, scale=1.6, bump=.25):
    """Paint that's been outside for years: darker streaks running down, chips, uneven shine."""
    m = mat(name, col, rough, metal, coat=coat); t, n, b = nodes(m); g = add(t, "NewGeometry"); mp = add(t, "Mapping"); mp.inputs["Scale"].default_value = (scale * 1.6, scale, scale * .35); nz = add(t, "TexNoise"); nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .65; fine = add(t, "TexNoise"); fine.inputs["Scale"].default_value = 14; fine.inputs["Detail"].default_value = 5
    t.links.new(g.outputs["Position"], mp.inputs[0]); t.links.new(mp.outputs[0], nz.inputs["Vector"]); t.links.new(g.outputs["Position"], fine.inputs["Vector"]); r = ramp(t, nz.outputs[0], [(.36, dirt), (.6, col)]); t.links.new(r.outputs[0], b.inputs["Base Color"]); q = ramp(t, fine.outputs[0], [(.3, (rough * .6,) * 3), (.72, (min(1, rough * 1.5),) * 3)]); t.links.new(q.outputs[0], b.inputs["Roughness"])
    bp = add(t, "Bump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .03; t.links.new(fine.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], b.inputs["Normal"]); return m

# ---------- What it's all made of ----------
CASE = worn("case", (.034, .03, .052), (.016, .014, .026), .34, .5, .3, bump=.10); RIM = worn("rim", (.07, .065, .1), (.035, .031, .05), .3, .8, bump=.05); STEEL = worn("steel", (.16, .16, .2), (.05, .04, .055), .35, .9); RUBBER = mat("rubber", (.012, .012, .016), .5, bump=(20, .1)); BLACK = mat("void", (.002, .002, .003), .8)
def wall():
    m = mat("bricks", (.1, .07, .12), .7); t, n, b = nodes(m); g = add(t, "NewGeometry"); sp = add(t, "SeparateXYZ"); cb = add(t, "CombineXYZ"); br = add(t, "TexBrick"); nz = add(t, "TexNoise"); nz.inputs["Scale"].default_value = .55; nz.inputs["Detail"].default_value = 8; f = add(t, "TexNoise"); f.inputs["Scale"].default_value = 9; f.inputs["Detail"].default_value = 6
    t.links.new(g.outputs["Position"], sp.inputs[0]); t.links.new(sp.outputs[0], cb.inputs[0]); t.links.new(sp.outputs[2], cb.inputs[1]); t.links.new(cb.outputs[0], br.inputs["Vector"]); t.links.new(g.outputs["Position"], nz.inputs["Vector"]); t.links.new(g.outputs["Position"], f.inputs["Vector"])
    for k, v in (("Scale", 1.0), ("Mortar Size", .028), ("Mortar Smooth", .4), ("Brick Width", .92), ("Row Height", .33), ("Bias", -.1)): br.inputs[k].default_value = v
    br.inputs["Color1"].default_value = (.115, .075, .12, 1); br.inputs["Color2"].default_value = (.05, .036, .066, 1); br.inputs["Mortar"].default_value = (.02, .017, .028, 1)
    mx = add(t, "Mix", data_type="RGBA", blend_type="MULTIPLY"); mx.inputs[0].default_value = 1; r = ramp(t, nz.outputs[0], [(.3, (.35, .33, .42)), (.65, (1, 1, 1))]); cs = [i for i in mx.inputs if i.type == "RGBA"]; t.links.new(br.outputs[0], cs[0]); t.links.new(r.outputs[0], cs[1]); t.links.new([o for o in mx.outputs if o.type == "RGBA"][0], b.inputs["Base Color"])
    wet = ramp(t, nz.outputs[0], [(.34, (.22,) * 3), (.6, (.75,) * 3)]); t.links.new(wet.outputs[0], b.inputs["Roughness"])
    ma = add(t, "Math", operation="MULTIPLY_ADD"); ma.inputs[1].default_value = -1; mb = add(t, "Math", operation="MULTIPLY"); mb.inputs[1].default_value = .35; t.links.new(f.outputs[0], mb.inputs[0]); t.links.new(br.outputs[1], ma.inputs[0]); t.links.new(mb.outputs[0], ma.inputs[2]); bp = add(t, "Bump"); bp.inputs["Strength"].default_value = .8; bp.inputs["Distance"].default_value = .06; t.links.new(ma.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], b.inputs["Normal"]); return m
def street():
    """Asphalt with water standing in it: a mirror with a clean edge, a wet rim round it, small stones everywhere else."""
    m = mat("street", (.02, .02, .027), .4); t, n, b = nodes(m); g = add(t, "NewGeometry"); mp = add(t, "Mapping"); mp.inputs["Scale"].default_value = (.17, .34, 1); mp.inputs["Location"].default_value = (3.1, .4, 0); nz = add(t, "TexNoise"); nz.inputs["Scale"].default_value = 1.25; nz.inputs["Detail"].default_value = 1.6; nz.inputs["Roughness"].default_value = .38
    st = add(t, "TexVoronoi"); st.inputs["Scale"].default_value = 26; f = add(t, "TexNoise"); f.inputs["Scale"].default_value = 1.1; f.inputs["Detail"].default_value = 7
    t.links.new(g.outputs["Position"], mp.inputs[0]); t.links.new(mp.outputs[0], nz.inputs["Vector"]); t.links.new(g.outputs["Position"], st.inputs["Vector"]); t.links.new(g.outputs["Position"], f.inputs["Vector"])
    dry = ramp(t, nz.outputs[0], [(.498, (0, 0, 0)), (.510, (1, 1, 1))]); rim = ramp(t, nz.outputs[0], [(.50, (0, 0, 0)), (.60, (1, 1, 1))])
    ro = ramp(t, rim.outputs[0], [(0, (.24,) * 3), (1, (.44,) * 3)]); mr = add(t, "Math", operation="MULTIPLY"); t.links.new(dry.outputs[0], mr.inputs[0]); t.links.new(ro.outputs[0], mr.inputs[1]); mm = add(t, "Math", operation="MAXIMUM"); mm.inputs[1].default_value = .02; t.links.new(mr.outputs[0], mm.inputs[0]); t.links.new(mm.outputs[0], b.inputs["Roughness"])
    tone = ramp(t, st.outputs["Color"], [(0, (.014, .014, .02)), (1, (.05, .047, .06))]); worn2 = ramp(t, f.outputs[0], [(.3, (.45, .45, .5)), (.7, (1, 1, 1))])
    def mult(x, y):
        q = add(t, "Mix", data_type="RGBA", blend_type="MULTIPLY"); q.inputs[0].default_value = 1; c2 = [k for k in q.inputs if k.type == "RGBA"]; t.links.new(x, c2[0]); t.links.new(y, c2[1]); return [k for k in q.outputs if k.type == "RGBA"][0]
    damp = ramp(t, rim.outputs[0], [(0, (.34, .34, .40)), (1, (1, 1, 1))]); t.links.new(mult(mult(tone.outputs[0], worn2.outputs[0]), damp.outputs[0]), b.inputs["Base Color"]); b.inputs["Specular IOR Level"].default_value = .75
    h = add(t, "Math", operation="MULTIPLY"); t.links.new(dry.outputs[0], h.inputs[0]); t.links.new(st.outputs["Distance"], h.inputs[1]); bp = add(t, "Bump"); bp.invert = True; bp.inputs["Strength"].default_value = .32; bp.inputs["Distance"].default_value = .022; t.links.new(h.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], b.inputs["Normal"]); return m
class Parts:
    """Everything made while this is open hangs on one handle."""
    def __enter__(self): self.old = set(bpy.data.objects); return self
    def __exit__(self, *_):
        self.e = bpy.data.objects.new("group", None); bpy.context.scene.collection.objects.link(self.e)
        for o in [o for o in bpy.data.objects if o not in self.old and o != self.e and not o.parent]: o.parent = self.e
    def put(self, at, turn=0, tip=0): self.e.location = at; self.e.rotation_euler = (tip, 0, turn); bpy.context.view_layer.update(); self.at = self.e.matrix_world.copy(); return self
def neon(name, col, power): m = mat(name, col, .3, emit=col, strength=power); return m

# ---------- The alley ----------
box(-40, 40, 3.2, 3.6, -8, 14, wall(), 0); mesh("street", [(-40, -30, G), (40, -30, G), (40, 3.4, G), (-40, 3.4, G)], [(0, 1, 2, 3)], street(), False)
box(-40, 40, 2.5, 3.3, G - .2, G + .22, worn("kerb", (.1, .095, .12), (.03, .03, .04), .5), .05)
for x, r in ((-13.1, .2), (-9.35, .13), (9.35, .16), (13.25, .24)):
    tube([(x, 2.85, -8), (x, 2.85, 0), (x, 2.85, 12)], r, STEEL)
    for z in (-4.4, -1.4, 1.7, 4.8): lathe([(r * 1.35, -.09), (r * 1.35, .09), (r, .12)], (x, 2.85, z), STEEL, 24)
tube([(-30, 2.8, 5.35), (0, 2.8, 5.35), (30, 2.8, 5.35)], .14, STEEL)
for z, x0 in ((-5.05, -9.35), (1.1, 9.35)): tube([(x0, 2.85, z), (x0 * 1.2, 2.85, z), (x0 * 1.44, 2.85, z)], .1, STEEL)
# (a drain across the street, that steams)
box(3.6, 6.6, -3.5, -2.7, G - .05, G + .012, BLACK, 0)
for i in range(16): box(3.6 + i * .2, 3.69 + i * .2, -3.5, -2.7, G - .02, G + .035, STEEL, .01)
for y in (-3.58, -2.68): box(3.5, 6.72, y, y + .1, G - .02, G + .04, STEEL, .01)
def cable(pts, r=.05, m=RUBBER): return tube(pts, r, m, res=4)
# ---------- The big screen ----------
CW, TOPZ, BOTZ = 9.0, 5.22, G + .1
outer = rrect(2 * CW, TOPZ - BOTZ, .75, 14, 0, (TOPZ + BOTZ) / 2)
plate(outer, [rrect(W + .72, H + .72, .55)], -.5, 2.6, CASE, .1); plate(outer, [], 1.9, .3, BLACK, .02)
sweep(rrect(W + .72, H + .72, .55), [(.44, .5), (.44, .74), (.34, .84), (.12, .84), (.04, .74), (0, .5), (-.02, .2)], RIM); sweep(rrect(W + .34, H + .34, .42), [(.2, -.3), (.2, .16), (.1, .2), (-.04, .12), (-.06, -.3)], RUBBER)
EDGE = mat("edge", (.1, .1, .1), .3, emit=(1, 1, 1), strength=1); t, n, b = nodes(EDGE); g = add(t, "NewGeometry"); sp = add(t, "SeparateXYZ"); mr = add(t, "MapRange"); mr.inputs[1].default_value = -8; mr.inputs[2].default_value = 8; t.links.new(g.outputs["Position"], sp.inputs[0]); t.links.new(sp.outputs[0], mr.inputs[0]); t.links.new(ramp(t, mr.outputs[0], [(.12, (1, .03, .5)), (.5, (.36, .08, 1)), (.88, (.02, .62, 1))]).outputs[0], b.inputs["Emission Color"])
glow("edge", tube([(x, -.34, z) for x, z in rrect(W + .53, H + .53, .5, 6)], .045, EDGE, closed=True), EDGE, 7)
box(-6.3, 6.3, -.66, -.4, G + .06, -4.96, RIM, .07); box(-6.12, 6.12, -.69, -.6, G + .14, -5.04, BLACK, .03)
for sx in (-1, 1):
    for i in range(5): box(sx * 7.55 - .75, sx * 7.55 + .75, -.56, -.45, G + .34 + i * .12, G + .4 + i * .12, BLACK, .015)
    for z in (TOPZ - .3, 1.4, -2.2, BOTZ + .28): lathe([(0, .1), (.07, .1), (.1, .06), (.11, 0)], (sx * (CW - .26), -.5, z), STEEL, 6, "y")
    box(sx * 5.4 - 1.1, sx * 5.4 + 1.1, -.8, 1.8, G - .1, G + .14, RUBBER, .05)
    box(sx * 8.62 - .5, sx * 8.62 + .5, .1, 1.3, TOPZ - .1, TOPZ + .16, CASE, .05)
# ---------- Two small sets on a bracket ----------
MINI = mat("mini", (0, 0, 0), .4, emit=(.5, .75, 1), strength=1); minis = []
def small(cx, cz, w, m, turn=0):
    h = w * 9 / 16; plate(rrect(w + .5, h + .62, .2, 8, cx, cz - .07), [rrect(w + .1, h + .1, .14, 8, cx, cz)], .1, 1.9, m, .06); sweep(rrect(w + .1, h + .1, .14, 8, cx, cz), [(.1, -.1), (.1, .06), (.02, .08), (-.03, -.02), (-.04, -.3)], RUBBER)
    p = plate(rrect(w + .04, h + .04, .1, 6, cx, cz), [], .22, .08, MINI, .01); glow("mini", p, MINI, 1.5); minis.append([*seen(cx, .22, cz), round(w * D / (D + .22), 3)])
    for i in range(3): ball((cx + w / 2 - .1 - i * .2, .06, cz - h / 2 - .2), .045, STEEL, 2)
small(-11.25, .42, 2.95, worn("grey", (.3, .29, .3), (.1, .09, .1), .5)); small(-11.05, -1.95, 2.95, worn("plum", (.12, .03, .1), (.04, .012, .04), .4, coat=.3))
for z in (-3.12, -.72): box(-12.95, -9.4, .2, 3.2, z - .1, z, STEEL, .03)
for x in (-12.6, -9.7): tube([(x, 3, -4.1), (x, 1.6, -3.6), (x, .5, -3.2)], .07, STEEL)
for k, (a, b2) in enumerate((((-9.75, 1.2, .4), (-8.9, 1.2, -.6)), ((-9.6, 1.4, -2.1), (-8.9, 1.2, -2.9)), ((-12.7, 1.5, .4), (-13.1, 2.6, -3)))): cable([a, ((a[0] + b2[0]) / 2, 1.2, min(a[2], b2[2]) - .7), b2], .05)
cable([(-11.4, 2.8, 2.2), (-10.2, 2.4, 1.6), (-9.6, 2.4, 1.9), (-9, 2, 3.4)], .045); cable([(11.2, 2.8, 1.6), (9.8, 2.4, .8), (9.3, 2.0, 1.2), (8.8, 1.8, 2.6)], .045)
# ---------- Signs ----------
PINK = neon("pink", (1, .025, .42), 1); CYAN = neon("cyan", (.015, .62, 1), 1); PALE = neon("pale", (.5, .8, 1), 1); PLATE = worn("plate", (.03, .024, .045), (.012, .01, .018), .4, .5)
def line(group, m, pts, power, y=2.05, r=.06, straight=True):
    """A glass tube, standing off its plate on little clips."""
    q = []; m = bpy.data.materials.get(f"{m.name}-{group}") or (lambda k: (setattr(k, "name", f"{m.name}-{group}"), k)[1])(m.copy())
    if straight:
        for i, p in enumerate(pts):
            if 0 < i < len(pts) - 1:
                a, v, w2 = Vector(pts[i - 1]), Vector(p), Vector(pts[i + 1]); q += [v + (a - v).normalized() * .1, v, v + (w2 - v).normalized() * .1]
            else: q.append(Vector(p))
        z = []
        for a, b3 in zip(q, q[1:]): z += [a.lerp(b3, k / 3) for k in range(3)]
        q = z + [q[-1]]
    else: q = [Vector(p) for p in pts]
    glow(group, tube([(p[0], y, p[1]) for p in q], r, m, res=5), m, power)
    for p in (q[0], q[-1]): tube([(p[0], y, p[1]), (p[0], y + .16, p[1]), (p[0], 2.4, p[1])], r * 1.15, RUBBER, res=3)
plate(rrect(3.9, 2.75, .3, 8, -12.35, 3.42), [], 2.3, .3, PLATE, .05); sx, sz, lh, lw = -13.87, 2.75, 1.7, .86
line("pink", PINK, [(sx, sz + lh), (sx + lw, sz + lh), (sx, sz), (sx + lw, sz)], 9); a0 = sx + 1.13; line("pink", PINK, [(a0, sz), (a0 + lw / 2, sz + lh), (a0 + lw, sz)], 9); line("pink", PINK, [(a0 + .2, sz + .55), (a0 + lw - .2, sz + .55)], 9); p0 = a0 + 1.16
line("pink", PINK, [(p0, sz), (p0, sz + lh), (p0 + .5, sz + lh), (p0 + .8, sz + lh - .3), (p0 + .8, sz + lh - .62), (p0 + .5, sz + lh - .92), (p0, sz + lh - .92)], 9); line("bolt", CYAN, [(-14.0, 2.36), (-12.65, 2.36), (-12.35, 2.56), (-12.15, 2.2), (-11.85, 2.36), (-10.7, 2.36)], 7, r=.045)
cx, cz = 12.3, 2.55; plate([(cx + 2.0 * math.cos(math.pi * i / 24), cz + .1 + 2.6 * math.sin(math.pi * i / 24)) for i in range(25)] + [(cx - 2.0 + .1, cz - .9), (cx - .9, cz - 1.55), (cx + .9, cz - 1.55), (cx + 1.9, cz - .9)], [], 2.3, .3, PLATE, .05)
line("cyan", CYAN, [(cx - 1.45, cz + .1), (cx + 1.45, cz + .1)], 8, r=.065); line("cyan", CYAN, [(cx + 1.42 * math.cos(math.pi + math.pi * i / 16), cz - .02 + 1.2 * math.sin(math.pi + math.pi * i / 16)) for i in range(17)], 8, r=.065, straight=False); line("cyan", CYAN, [(cx - .55, cz - 1.34), (cx + .55, cz - 1.34)], 8, r=.065)
line("pink2", PINK, [(cx + .1, cz + .26), (cx + 1.5, cz + 1.45)], 8, y=2.0, r=.05); line("pink2", PINK, [(cx + .42, cz + .26), (cx + 1.7, cz + 1.2)], 8, y=2.0, r=.05)
for k, x in enumerate((-.95, -.45, .05)): line(f"steam{k}", PALE, [(cx + x + .13 * math.sin(i * .9), cz + .42 + i * .15) for i in range(9 + (k == 1) * 2)], 5, r=.042, straight=False)
# ---------- The drinks machine ----------
VR = worn("vend", (.32, .02, .07), (.12, .01, .03), .3, coat=.5); VX0, VX1, VT = 9.75, 12.85, .55; wx0, wx1, wz0, wz1 = VX0 + .24, VX1 - .98, -3.85, -.72
plate([(VX0, G + .06), (VX1, G + .06), (VX1, VT), (VX0, VT)], [[(wx0, wz0), (wx1, wz0), (wx1, wz1), (wx0, wz1)]], -.3, 2.6, VR, .1); box(VX0 + .1, VX1 - .1, .75, .9, G + .3, VT - .2, mat("inside", (.75, .75, .8), .6), 0)
WHITE = neon("white", (1, .86, .7), 1); FACE = mat("face", (.9, .85, .8), .4, emit=(1, .62, .42), strength=1); glow("vend", plate(rrect(VX1 - VX0 - .4, .82, .1, 6, (VX0 + VX1) / 2, .02), [], -.36, .1, FACE, .02), FACE, .75)
def letters(word, x, z, h, m, y, r):
    F = {"F": [[(1, 1), (0, 1), (0, 0)], [(0, .52), (.8, .52)]], "I": [[(.5, 1), (.5, 0)]], "Z": [[(0, 1), (1, 1), (0, 0), (1, 0)]]}
    for ch in word:
        w = h * (.24 if ch == "I" else .62)
        for st in F[ch]: tube([(x + px * w, y, z + pz * h) for a, b4 in zip(st, st[1:]) for px, pz in [(a[0] + (b4[0] - a[0]) * k / 4, a[1] + (b4[1] - a[1]) * k / 4) for k in range(5)]], r, m, res=4); [ball((x + a * w, y, z + b4 * h), r, m, 3) for a, b4 in (st[0], st[-1])]
        x += w + h * .27
letters("FIZZ", (VX0 + VX1) / 2 - .728, -.23, .5, mat("ink", (.035, .0, .012), .5), -.4, .064)
for x in (wx0 + .10, wx1 - .02): glow("vend", tube([(x, .0, wz0 + .1), (x, .0, (wz0 + wz1) / 2), (x, .0, wz1 - .1)], .035, WHITE), WHITE, 7)
CANS = [mat("can" + str(i), c2, .25, .55, coat=.5) for i, c2 in enumerate(((.9, .05, .25), (.05, .55, .9), (.95, .7, .05), (.25, .8, .25), (.5, .15, .85), (.95, .95, .95)))]; TIN = mat("tin", (.8, .8, .85), .25, 1); BAND = mat("band", (.9, .88, .84), .3, .1, coat=.5)
def can(at, k, lying=None, size=1, band=True):
    """A drinks can: a waist at both ends, a band, a lid with its ring."""
    with Parts() as q:
        lathe([(0, .02), (.10, .015), (.115, 0), (.15, .05), (.15, .47), (.115, .55)], (0, 0, 0), CANS[k], 32); lathe([(.115, .55), (.118, .565), (.105, .565), (.10, .545), (0, .545)], (0, 0, 0), TIN, 32); ball((0, -.03, .552), .035, TIN, 2, (1, 1.5, .25))
        if band: lathe([(.151, .20), (.1525, .21), (.1525, .33), (.151, .34)], (0, 0, 0), BAND, 32)
        else: ball((0, -.146, .27), .085, BAND, 3, (1, .12, 1))
    q.put(at); q.e.scale = (size,) * 3
    if lying is not None: q.e.rotation_euler = (math.pi / 2, .7, lying)
    bpy.context.view_layer.update(); return q.e
for r2 in range(4):
    z = wz0 + .06 + r2 * .79; box(wx0, wx1, -.12, .75, z - .06, z, STEEL, .01); box(wx0, wx1, -.16, -.12, z - .1, z + .04, WHITE if False else STEEL, .01)
    for i in range(4): can((wx0 + .45 + i * (wx1 - wx0 - .80) / 3, .06, z), (i * 2 + r2 * 3 + (i == 3)) % 6, size=1.02, band=False)
glass = mat("pane", (1, 1, 1), .02, trans=1); nodes(glass)[2].inputs["IOR"].default_value = 1.02
KEY = neon("key", (.2, 1, .55), 1); kx = VX1 - .5
for i in range(6): glow("vend", box(kx - .22 + (i % 2) * .26, kx - .04 + (i % 2) * .26, -.36, -.28, -1.5 - (i // 2) * .28, -1.34 - (i // 2) * .28, KEY, .02), KEY, 1.6)
box(kx - .26, kx + .26, -.37, -.28, -2.75, -2.45, BLACK, .02); box(kx - .02, kx + .03, -.4, -.3, -3.3, -3.05, STEEL, .01); box(wx0 + .1, wx1 - .1, -.38, -.2, -5.1, -4.45, RUBBER, .05); box(wx0 + .2, wx1 - .2, -.43, -.36, -4.98, -4.56, STEEL, .03)
lamp("vend", "AREA", ((wx0 + wx1) / 2, -.1, wz1 - .05), (1, .86, .7), 22, 1.2, ((wx0 + wx1) / 2, .3, wz0)); lamp("vend", "AREA", ((wx0 + wx1) / 2, -.45, (wz0 + wz1) / 2), (1, .8, .62), 55, 1.8, ((wx0 + wx1) / 2, -8, -6)); box(VX0 + .1, VX1 - .1, -.1, 2.2, G - .05, G + .1, RUBBER, .02)
# ---------- The robot in the raincoat ----------
# Made in one piece each: coat, hood, sleeves and boots are formulas; it stands on the origin and is then put in its place.
RX, RY, TURN = -8.95, -2.7, .42; COAT = mat("coat", (.95, .50, .015), .24, coat=.8, sss=.05); BOOT = mat("boot", (.90, .10, .18), .22, coat=.8); BODY = worn("body", (.55, .57, .62), (.38, .39, .44), .3, .4, .3, bump=.05); SEAM = mat("seam", (.55, .24, .005), .35, coat=.4); SOLE = mat("sole", (.05, .02, .03), .6)
def rbox(x, y, z, c, b, r):
    q = [np.abs(v - c[i]) - b[i] + r for i, v in enumerate((x, y, z))]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def coatr(z): return np.interp(z, [.40, .46, .70, 1.0, 1.25, 1.42, 1.55], [.86, .85, .77, .66, .54, .40, .30])
def skirt(x, y, z):
    a = np.arctan2(x, -y); low = np.clip((1.05 - z) / .6, 0, 1); return (np.sqrt(x * x + (y * 1.08) ** 2) - coatr(z) - .028 * np.cos(a * 8 + .6) * low) * .86
def coat(x, y, z): return G3.carve(np.maximum(np.maximum(skirt(x, y, z), .44 - z), z - 1.52), G3.ball(x, y, z, (0, 0, .30), (.79, .74, .42)), .05)
HZ = 1.98; SH = [(-.44, .02, 1.22), (-.80, -.10, .98), (-.96, -.34, .82)], [(.44, .02, 1.22), (.86, -.14, .96), (.74, -.62, 1.10)]
def sleeve(q):
    a, b2, d = SH[q]; u = Vector(d) - Vector(b2); e = Vector(d) + u.normalized() * .02
    def f(x, y, z):
        s2 = G3.melt(G3.limb(x, y, z, a, b2, .17, .165), G3.limb(x, y, z, b2, tuple(e), .160, .185), .08); n = u.normalized(); cut = (x - e.x) * n.x + (y - e.y) * n.y + (z - e.z) * n.z; h0 = Vector(d) - n * .16
        return G3.carve(np.maximum(s2, cut), G3.limb(x, y, z, tuple(h0), tuple(Vector(d) + n * .3), .135, .15), .03)
    return f, e, u.normalized()
with Parts() as bot:
    for q in (-.31, .31):
        G3.shape("boot", lambda x, y, z: np.maximum(G3.carve(G3.melt(G3.ball(x, y, z, (q, -.17, .13), (.235, .37, .21)), G3.limb(x, y, z, (q, .03, .2), (q, .04, .62), .20, .205), .16), G3.limb(x, y, z, (q, .04, .5), (q, .04, .8), .165), .02), .035 - z), (q - .4, -.7, -.05), (q + .4, .4, .95), .016, BOOT)
        G3.shape("sole", lambda x, y, z: np.maximum(np.maximum(G3.ball(x, y, z, (q, -.15, .10), (.262, .40, .26)), z - .055), -z), (q - .4, -.7, -.05), (q + .4, .4, .2), .012, SOLE); tube([(q, .04, .3), (q, .03, .5), (q, .02, .9)], .10, BODY)
    G3.shape("coat", coat, (-1.05, -1.05, .30), (1.05, 1.05, 1.65), .018, COAT)
    # a flap down the front with three snaps, two pockets, a collar
    on = lambda x, y, z: skirt(x, y, z)
    G3.shape("flap", lambda x, y, z: np.maximum(np.maximum(on(x, y, z) - .022, -.06 - on(x, y, z)), np.maximum(np.maximum(np.abs(x - .02) - .095, np.maximum(.47 - z, z - 1.36)), y)), (-.3, -1.05, .35), (.3, 0, 1.5), .012, COAT)
    for z in (.66, .90, 1.14): y0 = -(float(coatr(z)) + .028 * math.cos(.6) * max(0, (1.05 - z) / .6)) / 1.08 - .024; ball((.02, y0, z), .046, BODY, 4, (1, .45, 1))
    for q in (-1, 1): G3.shape("pocket", lambda x, y, z: np.maximum(np.maximum(on(x, y, z) - .026, -.06 - on(x, y, z)), np.maximum(rbox(x, y, z, (q * .45, -.6, .74), (.15, .6, .075), .03), y)), (-.8, -1.05, .5), (.8, 0, 1.0), .012, COAT)
    lathe([(.30, 1.44), (.41, 1.45), (.44, 1.51), (.40, 1.57), (.30, 1.58)], (0, 0, 0), COAT, 48)
    ends = []
    for q in (0, 1): f, e, u = sleeve(q); lo = [min(p[i] for p in SH[q]) - .4 for i in range(3)]; hi = [max(p[i] for p in SH[q]) + .4 for i in range(3)]; G3.shape("sleeve", f, lo, hi, .014, COAT); ends.append((e, u))
    # the head, and the hood round it
    G3.shape("hood", lambda x, y, z: G3.carve(G3.melt(rbox(x, y, z, (0, .16, HZ + .03), (.95, .72, .76), .56), G3.ball(x, y, z, (0, .30, HZ + .55), (.42, .52, .34)), .2), rbox(x, y, z, (0, -.45, HZ), (.765, .75, .575), .42), .05), (-1.2, -.8, HZ - 1), (1.2, 1.1, HZ + 1.15), .02, COAT)
    G3.shape("head", lambda x, y, z: G3.carve(rbox(x, y, z, (0, .10, HZ), (.74, .60, .55), .40), rbox(x, y, z, (0, -.72, HZ - .02), (.565, .52, .365), .20), .03), (-1, -.8, HZ - .8), (1, .9, HZ + .8), .016, BODY)
    plate(rrect(1.12, .72, .20, 10, 0, HZ - .02), [], -.41, .06, BLACK, .01)
    for q in (-1, 1): lathe([(.10, 0), (.10, .03), (.07, .05), (0, .05)], (q * .655, -.42, HZ + .36), BODY, 24, "y", .55)
    tube([(.26, .22, HZ + .7), (.27, .22, HZ + .92), (.30, .22, HZ + 1.08)], .024, STEEL); lathe([(.07, 0), (.075, .03), (.04, .07), (.025, .08)], (.26, .22, HZ + .80), RUBBER, 24)
    BULB = neon("bulb", (1, .05, .4), 1); glow("bot", ball((.305, .22, HZ + 1.14), .085, BULB, 4), BULB, 9)
    # one hand holds the can, the other hangs and is half open
    e, u = ends[1]; cp = Vector(e) + u * .27 + Vector((0, 0, .02)); side = math.atan2((Vector(e) - cp).y, (Vector(e) - cp).x)
    def grip(x, y, z):
        d = G3.ball(x, y, z, tuple(cp + Vector((math.cos(side) * .17, math.sin(side) * .17, .0))), (.12, .12, .15)); d = G3.melt(d, G3.limb(x, y, z, tuple(Vector(e) - u * .10), tuple(cp + Vector((math.cos(side) * .18, math.sin(side) * .18, 0))), .085, .10), .06)
        for sg, zz, far in ((1, .095, 2.5), (1, -.005, 2.6), (1, -.105, 2.4), (-1, .05, 1.7)):
            P = [tuple(cp + Vector((math.cos(side + sg * far * k / 4) * .20, math.sin(side + sg * far * k / 4) * .20, zz))) for k in range(5)]
            for a, b3 in zip(P, P[1:]): d = G3.melt(d, G3.limb(x, y, z, a, b3, .053, .050), .025)
        return d
    G3.shape("grip", grip, [cp[i] - .5 for i in range(3)], [cp[i] + .5 for i in range(3)], .011, BOOT)
    c9 = can(cp + Vector((0, 0, -.26)), 1); tube([(cp.x + .04, cp.y, cp.z + .26), (cp.x + .05, cp.y + .02, cp.z + .50), (cp.x + .03, cp.y + .12, cp.z + .60)], .018, BAND)
    e, u = ends[0]; w0 = Vector(e) + u * .14
    def rest(x, y, z): # a mitten, hanging, the thumb towards us
        d = G3.melt(G3.limb(x, y, z, tuple(Vector(e) - u * .12), tuple(w0), .085, .105), G3.ball(x, y, z, tuple(w0 + u * .10), (.125, .10, .15)), .08); a = w0 + u * .16; m1 = a + (u + Vector((.25, 0, -.35))).normalized() * .15
        t1 = w0 + Vector((.07, -.06, .0)); return G3.melt(G3.melt(d, G3.limb(x, y, z, tuple(a), tuple(m1), .105, .085), .06), G3.limb(x, y, z, tuple(t1), tuple(t1 + u * .13 + Vector((.09, -.06, .04))), .055, .050), .04)
    G3.shape("rest", rest, [w0[i] - .55 for i in range(3)], [w0[i] + .55 for i in range(3)], .011, BOOT)
bot.put((RX, RY, G), TURN); bpy.context.view_layer.update()
W3 = lambda *p: bot.at @ Vector(p)
lamp("bot", "POINT", tuple(W3(.30, .1, HZ + 1.2)), (1, .1, .45), 7, .1); EYE = mat("eye", (0, 0, 0), .3, emit=(.2, .9, 1), strength=1); lamp("face", "AREA", tuple(W3(0, -.55, HZ)), (.25, .85, 1), 9, .7, tuple(W3(0, -6, 0)))
# (a weak light from the street behind us, so that the coat is a coat even when the picture is dark)
lamp("room", "AREA", (RX - 1.5, RY - 6, G + 4), (1, .62, .42), 60, 2.5, (RX, RY, G + 1.4))
# ---------- Somebody's things ----------
random.seed(4); CARD = worn("card", (.46, .29, .15), (.30, .185, .095), .8)
with Parts() as pack: # open at the top, a hole to carry it by; somebody lives in it
    bw, bd, bh = .74, .56, .92; plate([(-bw, 0), (bw, 0), (bw, bh), (-bw, bh)], [rrect(.62, .22, .10, 8, 0, .56)], -bd, .04, CARD, .008); plate([(-bw, 0), (bw, 0), (bw, bh), (-bw, bh)], [], bd - .04, .04, CARD, .008)
    for q in (-1, 1): box(q * bw - .02, q * bw + .02, -bd, bd, 0, bh, CARD, .008); fl = box(0, .52, -bd, bd, -.018, .018, CARD, .008); fl.location = (q * bw, 0, bh); fl.rotation_euler = (0, .62 if q > 0 else math.pi - .95, 0)
    fl = box(-bw + .03, bw - .03, -.018, .018, 0, .40, CARD, .008); fl.location = (0, bd - .02, bh); fl.rotation_euler = (-.5, 0, 0); box(-bw, bw, -bd, bd, .0, .03, BLACK, 0); box(-bw + .04, bw - .04, -bd + .10, -bd + .13, .3, .88, BLACK, 0)
    TAPE = mat("tape", (.42, .30, .16), .28, coat=.3); box(-.10, .10, -bd - .006, -bd + .01, 0, .30, TAPE, .002); box(-bw - .025, -bw + .1, -bd - .006, -bd + .01, .12, .20, TAPE, .002)
pack.put((8.75, -1.75, G), -.34); CAN = ((7.35, -3.1, 1, .5), (10.55, -2.3, 3, 1.5), (-6.55, -3.75, 2, 2.4))
for x, y, k, a in CAN: can((x, y, G + .155), k, a)
for i in range(16): x, y = random.uniform(-13, 13), random.uniform(-4.6, 2); r = random.uniform(.02, .05); ball((x, y, G + r * .3), r, STEEL, 2, (1, .8, .6), .3, 2, i)
# ---------- The dark itself ----------
lamp("room", "AREA", (-6, -9, 15), (.36, .24, .95), 2600, 10, (0, 1, -3)); lamp("room", "AREA", (14, -10, 9), (.14, .34, .85), 1500, 7, (5, 1, -2)); lamp("room", "AREA", (0, 2.4, 9), (.6, .2, .9), 420, 5, (0, 3, 2))
# (What the signs and the screen's rim throw on the bricks.)
lamp("pink", "AREA", (-12.3, .7, 3.4), (1, .04, .45), 170, 2.4, (-12.0, 3.2, 2.6)); lamp("cyan", "AREA", (12.2, .7, 2.6), (.03, .62, 1), 150, 2.2, (12, 3.2, 2.2)); lamp("pink2", "AREA", (13, 1, 3.6), (1, .04, .45), 24, 1, (12.6, 3.2, 3.4))
for sx2, col in ((-1, (1, .05, .55)), (1, (.03, .6, 1))): lamp("edge", "AREA", (sx2 * 8.7, 2.5, 0), col, 210, 7, (sx2 * 13, 3.3, 0)); lamp("edge", "AREA", (sx2 * 5, 2.5, 4.9), col, 120, 5, (sx2 * 5, 3.4, 9))

# The big screen's light, whole ("screen") or in one of 8 x 4 soft patches that add up to it.
NX, NZ = 8, 4; m = mat("screen", (0, 0, 0), .5, emit=(1, 1, 1), strength=1); plate(rrect(W + .3, H + .3, .4), [], .2, .1, m, .01); t, n, b = nodes(m); g = add(t, "NewGeometry"); sp = add(t, "SeparateXYZ"); t.links.new(g.outputs["Position"], sp.inputs[0]); knobs = {}
def tent(axis, name, step, first, last):
    """1 at the patch's middle, 0 at its neighbours'; the ones at the rim stay 1 out to the edge."""
    cl = add(t, "Clamp"); cl.inputs[1].default_value = first; cl.inputs[2].default_value = last; t.links.new(sp.outputs[axis], cl.inputs[0]); a = add(t, "Math", operation="SUBTRACT"); t.links.new(cl.outputs[0], a.inputs[0]); knobs[name] = a.inputs[1]; ab = add(t, "Math", operation="ABSOLUTE"); t.links.new(a.outputs[0], ab.inputs[0]); q = add(t, "Math", operation="MULTIPLY_ADD", use_clamp=True); q.inputs[1].default_value = -1 / step; q.inputs[2].default_value = 1; t.links.new(ab.outputs[0], q.inputs[0]); return q.outputs[0]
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
CROP = os.environ.get("CROP")   # x0,y0,x1,y1 of the picture, from the top left: only that piece
if CROP: q = [float(v) for v in CROP.split(",")]; s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = q[0], q[2], 1 - q[3], 1 - q[1]
s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_depth = "16"; pct = s.render.resolution_percentage
def shoot(name): s.render.filepath = os.path.join(OUT, name + ".exr"); bpy.ops.render.render(write_still=True)
if ONLY == ["look"]: # everything at once, to see how it's coming along
    for things in groups.values():
        for q in things:
            if isinstance(q, tuple): q[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = q[1]
    pw.inputs[1].default_value = 1.6; al.inputs[1].default_value = 1; shoot("look")
for g in ["room", "screen", *[k for k in groups if k != "room"]]:
    if not ONLY or g in ONLY: only(g); shoot(g)
if not ONLY or "patches" in ONLY:
    s.render.resolution_percentage = max(8, pct // 4)
    for j, z in enumerate(zs):
        for i, x in enumerate(xs): only("screen", (x, z)); shoot(f"patch-{j * NX + i:02d}")
frame = lambda x, z: [round((x + VW / 2) / VW, 5), round((MID + VH / 2 - z) / VH, 5)]
json.dump({"tv": [*frame(-W / 2, H / 2), *frame(W / 2, -H / 2)], "minis": [[*frame(x - w / 2, z + w * 9 / 32), *frame(x + w / 2, z - w * 9 / 32)] for x, z, w in minis], "face": (lambda c, r: [*frame(c[0] - .56 * r, c[1] + .36 * r), *frame(c[0] + .56 * r, c[1] - .36 * r)])(seen(*W3(0, -.42, HZ - .02)), D / (W3(0, -.42, HZ).y + D)), "hole": (lambda c: [*frame(c[0] - .30, c[1] + .11), *frame(c[0] + .30, c[1] - .11)])(seen(*(pack.at @ Vector((0, -.56, .56))))), "cans": [frame(*seen(x, y, G + .15)) for x, y, k, a in CAN], "drain": [*frame(*seen(3.6, -3.1, G)), *frame(*seen(6.7, -3.1, G))], "panel": [*frame(*seen(-6.12, -.69, -5.04)), *frame(*seen(6.12, -.69, G + .14))], "mirror": frame(0, G)[1], "ground": frame(0, seen(0, 2.5, G)[1])[1], "foot": frame(0, seen(0, -.6, G)[1])[1]}, open(os.path.join(OUT, "neon.json"), "w"))
