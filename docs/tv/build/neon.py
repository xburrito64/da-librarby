"""Neon: a back alley in the rain. A huge screen stands on the wet ground, between a sign, a drinks machine and two small sets, and a
robot in a raincoat watches with you. Every light is a picture of its own; the big screen's light is also kept in 8 x 4 soft patches,
so the street takes the colours of whatever is on, where it's on.
  blender -b --factory-startup -P docs/tv/build/neon.py -- OUT_FOLDER 100 128          (then docs/tv/build/pack-neon.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import common; from common import *
import json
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
CASE = worn("case", (.034, .03, .052), (.012, .01, .02), .34, .5, .3); RIM = worn("rim", (.07, .065, .1), (.025, .022, .04), .3, .8); STEEL = worn("steel", (.16, .16, .2), (.05, .04, .055), .35, .9); RUBBER = mat("rubber", (.012, .012, .016), .5, bump=(20, .1)); BLACK = mat("void", (.002, .002, .003), .8)
def wall():
    m = mat("bricks", (.1, .07, .12), .7); t, n, b = nodes(m); g = add(t, "NewGeometry"); sp = add(t, "SeparateXYZ"); cb = add(t, "CombineXYZ"); br = add(t, "TexBrick"); nz = add(t, "TexNoise"); nz.inputs["Scale"].default_value = .55; nz.inputs["Detail"].default_value = 8; f = add(t, "TexNoise"); f.inputs["Scale"].default_value = 9; f.inputs["Detail"].default_value = 6
    t.links.new(g.outputs["Position"], sp.inputs[0]); t.links.new(sp.outputs[0], cb.inputs[0]); t.links.new(sp.outputs[2], cb.inputs[1]); t.links.new(cb.outputs[0], br.inputs["Vector"]); t.links.new(g.outputs["Position"], nz.inputs["Vector"]); t.links.new(g.outputs["Position"], f.inputs["Vector"])
    for k, v in (("Scale", 1.0), ("Mortar Size", .028), ("Mortar Smooth", .4), ("Brick Width", .92), ("Row Height", .33), ("Bias", -.1)): br.inputs[k].default_value = v
    br.inputs["Color1"].default_value = (.115, .075, .12, 1); br.inputs["Color2"].default_value = (.05, .036, .066, 1); br.inputs["Mortar"].default_value = (.02, .017, .028, 1)
    mx = add(t, "Mix", data_type="RGBA", blend_type="MULTIPLY"); mx.inputs[0].default_value = 1; r = ramp(t, nz.outputs[0], [(.3, (.35, .33, .42)), (.65, (1, 1, 1))]); cs = [i for i in mx.inputs if i.type == "RGBA"]; t.links.new(br.outputs[0], cs[0]); t.links.new(r.outputs[0], cs[1]); t.links.new([o for o in mx.outputs if o.type == "RGBA"][0], b.inputs["Base Color"])
    wet = ramp(t, nz.outputs[0], [(.34, (.22,) * 3), (.6, (.75,) * 3)]); t.links.new(wet.outputs[0], b.inputs["Roughness"])
    ma = add(t, "Math", operation="MULTIPLY_ADD"); ma.inputs[1].default_value = -1; mb = add(t, "Math", operation="MULTIPLY"); mb.inputs[1].default_value = .35; t.links.new(f.outputs[0], mb.inputs[0]); t.links.new(br.outputs[1], ma.inputs[0]); t.links.new(mb.outputs[0], ma.inputs[2]); bp = add(t, "Bump"); bp.inputs["Strength"].default_value = .8; bp.inputs["Distance"].default_value = .06; t.links.new(ma.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], b.inputs["Normal"]); return m
def street():
    """Asphalt with water standing in it: mirrors where it's deep, a wet shine everywhere else."""
    m = mat("street", (.02, .02, .027), .4); t, n, b = nodes(m); g = add(t, "NewGeometry"); mp = add(t, "Mapping"); mp.inputs["Scale"].default_value = (.17, .3, 1); mp.inputs["Location"].default_value = (3.1, .4, 0); nz = add(t, "TexNoise"); nz.inputs["Scale"].default_value = 1.25; nz.inputs["Detail"].default_value = 5; nz.inputs["Roughness"].default_value = .5; f = add(t, "TexNoise"); f.inputs["Scale"].default_value = 7.5; f.inputs["Detail"].default_value = 9; f.inputs["Roughness"].default_value = .7
    t.links.new(g.outputs["Position"], mp.inputs[0]); t.links.new(mp.outputs[0], nz.inputs["Vector"]); t.links.new(g.outputs["Position"], f.inputs["Vector"]); dry = ramp(t, nz.outputs[0], [(.47, (0, 0, 0)), (.57, (1, 1, 1))]); mr = add(t, "MapRange"); mr.inputs[3].default_value = .025; mr.inputs[4].default_value = .3; t.links.new(dry.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], b.inputs["Roughness"])
    cl = ramp(t, dry.outputs[0], [(0, (.006, .006, .01)), (1, (.026, .025, .034))]); t.links.new(cl.outputs[0], b.inputs["Base Color"]); b.inputs["Specular IOR Level"].default_value = .75; ml = add(t, "Math", operation="MULTIPLY"); t.links.new(dry.outputs[0], ml.inputs[0]); t.links.new(f.outputs[0], ml.inputs[1]); bp = add(t, "Bump"); bp.inputs["Strength"].default_value = .55; bp.inputs["Distance"].default_value = .07; t.links.new(ml.outputs[0], bp.inputs["Height"]); t.links.new(bp.outputs[0], b.inputs["Normal"]); return m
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
        for st in F[ch]: tube([(x + px * w, y, z + pz * h) for a, b4 in zip(st, st[1:]) for px, pz in [(a[0] + (b4[0] - a[0]) * k / 4, a[1] + (b4[1] - a[1]) * k / 4) for k in range(5)]], r, m, res=4)
        x += w + h * .27
letters("FIZZ", VX0 + .56, -.22, .5, mat("ink", (.3, .01, .06), .35, coat=.6), -.4, .058)
for x in (wx0 + .06, wx1 - .06): glow("vend", tube([(x, .0, wz0 + .1), (x, .0, (wz0 + wz1) / 2), (x, .0, wz1 - .1)], .035, WHITE), WHITE, 7)
CANS = [mat("can" + str(i), c2, .25, .55, coat=.5) for i, c2 in enumerate(((.9, .05, .25), (.05, .55, .9), (.95, .7, .05), (.25, .8, .25), (.5, .15, .85), (.95, .95, .95)))]; TIN = mat("tin", (.8, .8, .85), .25, 1)
for r2 in range(4):
    z = wz0 + .06 + r2 * .79; box(wx0, wx1, -.12, .75, z - .06, z, STEEL, .01); box(wx0, wx1, -.16, -.12, z - .1, z + .04, WHITE if False else STEEL, .01)
    for i in range(5): x = wx0 + .22 + i * (wx1 - wx0 - .44) / 4; lathe([(0, 0), (.12, 0), (.15, .05), (.15, .5), (.11, .57)], (x, .22, z), CANS[(i * 2 + r2 * 3 + (i == 3)) % 6], 24); lathe([(.11, .57), (.11, .585), (0, .575)], (x, .22, z), TIN, 24)
glass = mat("pane", (1, 1, 1), .02, trans=1); nodes(glass)[2].inputs["IOR"].default_value = 1.02
KEY = neon("key", (.2, 1, .55), 1); kx = VX1 - .5
for i in range(6): glow("vend", box(kx - .22 + (i % 2) * .26, kx - .04 + (i % 2) * .26, -.36, -.28, -1.5 - (i // 2) * .28, -1.34 - (i // 2) * .28, KEY, .02), KEY, 1.6)
box(kx - .26, kx + .26, -.37, -.28, -2.75, -2.45, BLACK, .02); box(kx - .02, kx + .03, -.4, -.3, -3.3, -3.05, STEEL, .01); box(wx0 + .1, wx1 - .1, -.38, -.2, -5.1, -4.45, RUBBER, .05); box(wx0 + .2, wx1 - .2, -.43, -.36, -4.98, -4.56, STEEL, .03)
lamp("vend", "AREA", ((wx0 + wx1) / 2, -.1, wz1 - .05), (1, .86, .7), 22, 1.2, ((wx0 + wx1) / 2, .3, wz0)); lamp("vend", "AREA", ((wx0 + wx1) / 2, -.45, (wz0 + wz1) / 2), (1, .8, .62), 55, 1.8, ((wx0 + wx1) / 2, -8, -6)); box(VX0 + .1, VX1 - .1, -.1, 2.2, G - .05, G + .1, RUBBER, .02)
# ---------- The robot in the raincoat ----------
RX, RY = -8.95, -2.7; COAT = mat("coat", (.95, .52, .02), .26, coat=.8, sss=.05); BOOT = mat("boot", (.9, .12, .2), .25, coat=.8); BODY = worn("body", (.55, .57, .62), (.3, .3, .34), .35, .4, .3)
for q in (-.3, .3): lathe([(0, 0), (.24, 0), (.26, .06), (.24, .16), (.2, .2), (.2, .42), (.23, .46), (.2, .48)], (RX + q, RY, G), BOOT, 32); ball((RX + q, RY - .14, G + .1), .19, BOOT, 4, (1, 1.2, .6))
lathe([(0, .3), (.74, .32), (.76, .38), (.7, .75), (.6, 1.1), (.5, 1.32), (.2, 1.4)], (RX, RY, G), COAT, 48)
for z in (.6, .92): ball((RX, RY - (.735 - (z - .4) * .28), G + z), .055, BODY, 3, (1, .5, 1))
tube([(RX, RY - .74, G + .34), (RX, RY - .7, G + .75), (RX, RY - .52, G + 1.28)], .02, mat("seam", (.5, .25, .01), .4))
HZ = G + 1.86; hd = plate(rrect(1.5, 1.12, .42, 12, RX, HZ), [rrect(1.12, .72, .24, 10, RX, HZ - .02)], RY - .55, 1.1, BODY, .14, 6); plate(rrect(1.16, .76, .25, 10, RX, HZ - .02), [], RY - .46, .1, BLACK, .01); hood = plate(rrect(1.86, 1.46, .6, 14, RX, HZ + .04), [rrect(1.5, 1.12, .44, 12, RX, HZ)], RY - .42, 1.2, COAT, .16, 6)
box(RX - .85, RX + .85, RY + .3, RY + .75, HZ - .6, HZ + .66, COAT, .3, 8); tube([(RX + .2, RY, HZ + .6), (RX + .22, RY, HZ + .9), (RX + .24, RY, HZ + 1.02)], .025, STEEL)
tube([(RX - .5, RY - .1, G + 1.12), (RX - .82, RY - .35, G + .92), (RX - .7, RY - .72, G + 1.05)], .15, COAT, lambda k: 1.15 - k * .25); ball((RX - .68, RY - .8, G + 1.1), .13, BODY, 4)
tube([(RX + .5, RY - .1, G + 1.12), (RX + .86, RY - .3, G + .95), (RX + 1.0, RY - .62, G + 1.1)], .15, COAT, lambda k: 1.15 - k * .25); ball((RX + 1.02, RY - .7, G + 1.14), .13, BODY, 4)
# (a can from the machine)
lathe([(0, 0), (.1, 0), (.12, .04), (.12, .36), (.09, .42), (0, .41)], (RX + 1.02, RY - .82, G + 1.02), CANS[1], 24)
BULB = neon("bulb", (1, .05, .4), 1); glow("bot", ball((RX + .24, RY, HZ + 1.08), .085, BULB, 4), BULB, 9); lamp("bot", "POINT", (RX + .24, RY - .1, HZ + 1.1), (1, .1, .45), 7, .1); EYE = mat("eye", (0, 0, 0), .3, emit=(.2, .9, 1), strength=1); lamp("face", "AREA", (RX, RY - .7, HZ), (.25, .85, 1), 9, .7, (RX, RY - 6, G))
# ---------- Somebody's things ----------
random.seed(4); CARD = worn("card", (.3, .19, .1), (.14, .085, .05), .8)
o = box(8.1, 9.5, -2.3, -1.2, G, G + .85, CARD, .02); o.rotation_euler = (0, 0, .1)
for i, (x, y, k) in enumerate(((7.7, -2.7, 1), (10.4, -2.0, 3), (-11.6, -1.7, 2))):
    q = lathe([(0, 0), (.12, 0), (.15, .05), (.15, .5), (.11, .57), (0, .56)], (0, 0, 0), CANS[k], 24); q.location = (x, y, G + .15); q.rotation_euler = (math.pi / 2, 0, .5 + i * 1.1)
for i in range(26): x, y = random.uniform(-13, 13), random.uniform(-5.4, 2); r = random.uniform(.03, .08); ball((x, y, G + r * .3), r, RUBBER, 2, (1, .8, .6), .3, 2, i)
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
json.dump({"tv": [*frame(-W / 2, H / 2), *frame(W / 2, -H / 2)], "minis": [[*frame(x - w / 2, z + w * 9 / 32), *frame(x + w / 2, z - w * 9 / 32)] for x, z, w in minis], "face": [*frame(*seen(RX - .56, RY - .46, HZ + .34)), *frame(*seen(RX + .56, RY - .46, HZ - .38))], "drain": [*frame(*seen(3.6, -3.1, G)), *frame(*seen(6.7, -3.1, G))], "panel": [*frame(*seen(-6.12, -.69, -5.04)), *frame(*seen(6.12, -.69, G + .14))], "mirror": frame(0, G)[1], "ground": frame(0, seen(0, 2.5, G)[1])[1], "foot": frame(0, seen(0, -.6, G)[1])[1]}, open(os.path.join(OUT, "neon.json"), "w"))
