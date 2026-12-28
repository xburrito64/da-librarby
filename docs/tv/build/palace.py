"""Velvet's first TV: a picture palace the size of a sideboard, built by mice for mice. Gold arch, red velvet, a row of them in front of us
with popcorn, an usher with a torch. Every light is a picture of its own; the screen's light is also kept in 8 x 4 soft patches (as in neon.py),
and the curtain that closes between channels is rendered by itself: lit by the footlights, by the house, and by the one bulb left on at night.
  blender -b --factory-startup -P docs/tv/build/palace.py -- OUT_FOLDER 100 128 [groups | patches | curtain | look]   (then pack-palace.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import common; from common import *
import json
random.seed(8); D, CZ, VW, VH, MID = 24, .4, 27.0, 27.0 * 9 / 16, -1.85
s = start(cam_z=CZ, dist=D); c = s.camera.data; c.lens = 36 * D / VW; c.shift_y = (MID - CZ) / VW; s.render.resolution_x, s.render.resolution_y = 2560, 1440; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 10; s.cycles.caustics_reflective = False
def at(x, z, y): k = (y + D) / D; return x * k, y, CZ + (z - CZ) * k   # the point at depth y that shows up at (x, z) in the picture
def add(t, kind, **v):
    n = t.nodes.new("ShaderNode" + kind)
    for k, x in v.items(): setattr(n, k, x)
    return n
GOLD = mat("gold", (.83, .52, .17), .23, 1, bump=(5, .05)); OLD = mat("old", (.55, .31, .09), .4, 1, bump=(14, .16)); LAC = mat("lacquer", (.17, .006, .012), .16, coat=1, bump=(1.2, .03)); DARK = mat("dark", (.016, .005, .007), .35, coat=.4)
VEL = mat("velvet", (.23, .004, .014), .82, sheen=1, bump=(34, .1)); SEAT = mat("seat", (.16, .003, .010), .8, sheen=1, bump=(30, .12)); WALL = mat("wall", (.055, .007, .013), .7, bump=(3, .08)); IVORY = mat("ivory", (.86, .76, .58), .5, emit=(1, .82, .52), strength=0); BULB = mat("bulb", (1, .8, .5), .2, emit=(1, .62, .24), strength=0)
FUR = [mat(f"fur{i}", k, .85, sheen=.9, bump=(26, .35)) for i, k in enumerate([(.17, .12, .095), (.28, .24, .22), (.10, .075, .065), (.36, .27, .19)])]; PINK = mat("pink", (.62, .24, .22), .55, sss=.3); BLACK = mat("black", (.01, .008, .01), .3, coat=.6, sheen=.3); WHITE = mat("white", (.75, .7, .62), .6); CORN = mat("corn", (.92, .74, .36), .6, sss=.3); LILAC = mat("lilac", (.34, .12, .30), .5, sheen=.6); COAT = mat("coat", (.30, .010, .022), .72, sheen=.8, bump=(30, .1)); BOARD = wood("board", (.012, .004, .003), (.036, .013, .007), "x", .5, .12); GREEN = mat("green", (.03, .13, .10), .5, sheen=.6)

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
for i in range(64): # a string of pearls round the arch
    n = len(arch); k = i / 64 * n; a, b = arch[int(k) % n], arch[(int(k) + 1) % n]
P2 = []; per = sum(math.dist(arch[i], arch[(i + 1) % len(arch)]) for i in range(len(arch))); step, acc = per / 150, 0
for i in range(len(arch)):
    a, b = Vector(arch[i]), Vector(arch[(i + 1) % len(arch)]); l = (b - a).length; q = -acc
    while q + step <= l + 1e-6: q += step; p = a + (b - a) * (q / l); P2.append(p)
    acc = l - q
for p in P2: ball((p.x * 1.041, -.24, .25 + (p.y - .25) * 1.071), .075, GOLD, 2)
for sx in (-1, 1): # wall panels beside the arch, with a sconce
    for (cx, cz, w, h) in ((12.15, 3.6, 2.5, 3.1),): sweep(rrect(w, h, .3, cx=sx * cx, cz=cz), [(.08, 0), (.05, .09), (-.03, .09), (-.07, 0)], OLD, True, 0); plate(rrect(w - .1, h - .1, .26, cx=sx * cx, cz=cz), [], -.03, .05, VEL, .01)
    x = sx * 12.15; lathe([(0, .22), (.12, .2), (.2, .1), (.34, .07), (.38, 0)], (x, 0, 3.0), GOLD, 40, "y"); tube([(x, -.2, 3.0), (x, -.62, 2.82), (x, -.78, 3.2)], .055, GOLD); lathe([(0, -.08), (.09, -.05), (.05, .02), (.16, .08), (.2, .16)], (x, -.78, 3.2), GOLD, 32)
    b = lathe([(.17, 0), (.30, .16), (.34, .42), (.27, .74), (.33, .98), (.31, .98), (.25, .74), (.31, .42), (.27, .18), (.1, .04)], (x, -.78, 3.34), BULB, 48); glow("house", b, BULB, 26); lamp("house", "POINT", (x, -1.15, 3.9), (1, .56, .22), 95, .3); lamp("house", "POINT", (x, -.78, 4.7), (1, .56, .22), 40, .2)
    for q in (-1, 1): tube([(x, -.12, 3.0), (x + q * .42, -.16, 2.72), (x + q * .62, -.12, 3.08), (x + q * .44, -.14, 3.22), (x + q * .40, -.12, 3.04)], .045, GOLD, lambda u: 1 - .5 * u)
    lathe([(0, .1), (.09, .05), (.05, -.05), (.10, -.2), (0, -.42)], (x, -.12, 2.42), GOLD, 24)

# ---------- The boxes, with somebody in each ----------
def mouse(x, y, z, k, fur, turn=0, face=False, hat=None, body=None, ears=1.0, tilt=0):
    """A mouse, head centred at x, z; `face`: looking at us (its eyes are drawn by the page unless `face` is "own")."""
    o0 = set(bpy.data.objects); d = -1 if face else 1
    ball((0, 0, 0), 1, fur, 5, (1, .95, .9), .04, 3); ball((0, d * .75, -.18), .55, fur, 4, (.85, 1.1, .75))
    for sx in (-1, 1):
        e = ball((sx * .92, .12 * d, .86), .72 * ears, fur, 5, (1, .2, 1.02)); e.rotation_euler = (0, sx * .25, sx * -.18 * d); q = ball((sx * .92, .12 * d + d * .10, .86), .54 * ears, PINK, 4, (1, .16, 1.02)); q.rotation_euler = e.rotation_euler
    if face:
        ball((0, d * 1.36, -.10), .15, PINK, 3, (1.2, 1, .9)); ball((-.24, d * .98, -.36), .33, WHITE, 4); ball((.24, d * .98, -.36), .33, WHITE, 4); box(-.09, .09, d * 1.24, d * 1.1, -.66, -.42, WHITE, .02, 2)
        for sx in (-1, 1):
            for i in range(3): tube([(sx * .4, d * 1.1, -.28 - i * .06), (sx * 1.0, d * 1.2, -.18 - i * .16), (sx * 1.5, d * 1.05, -.12 - i * .26)], .014, WHITE)
            if face == "own": ball((sx * .40, d * .82, .16), .13, BLACK, 3)
    if body: ball((0, .1, -1.9), 1.25, body, 5, (1.05, .85, 1.15), .03, 2)
    if hat == "top": lathe([(1.0, .62), (1.02, .68), (.66, .70), (.60, .8), (.66, 1.75), (.62, 1.8), (0, 1.8)], (0, 0, 0), BLACK, 48); lathe([(.63, .78), (.64, .98), (.6, .98)], (0, 0, 0), LAC, 48)
    if hat == "bow":
        for sx in (-1, 1): ball((sx * .3, .1, 1.02), .32, LILAC, 4, (1.1, .5, .75))
        ball((0, .1, 1.0), .14, LILAC, 3)
    if hat == "bun": ball((0, .3, .95), .46, WHITE, 4, bumps=.15, freq=4); ball((0, .25, .55), .75, WHITE, 4, (1, 1, .6))
    if hat == "cap": lathe([(.74, .55), (.78, .6), (.76, 1.12), (.7, 1.2), (0, 1.22)], (0, 0, .17), COAT, 48); lathe([(.785, .60), (.80, .70), (.77, .74)], (0, 0, .17), GOLD, 48); ball((0, 0, 1.42), .1, GOLD, 3); ball((0, -.78, 1.1), .11, GOLD, 3)
    new = [o for o in bpy.data.objects if o not in o0]; e = bpy.data.objects.new("mouse", None); bpy.context.scene.collection.objects.link(e)
    for o in new: o.parent = e
    e.location = (x, y, z); e.scale = (k, k, k); e.rotation_euler = (0, tilt, turn); return e
for sx in (-1, 1):
    cx = sx * 12.1; plate(rrect(2.5, 3.1, 1.2, 14, cx, .3), [], -.02, .04, DARK, .01); sweep(rrect(2.55, 3.15, 1.24, 14, cx, .3), [(.16, -.1), (.14, .14), (.02, .2), (-.08, .1), (-.1, -.1)], GOLD, True, 0)
    for q in (-1, 1): drape(cx + q * 1.2, cx + q * .5, -1.2, 1.9, -.16, 3, .1, seed=q + 5, nx=80, nz=40, tie=(cx + q * 1.15, -.1, .8))
    n = 90; v, f = [], []; prof = [(-2.62, .25), (-2.55, .62), (-2.4, .8), (-2.2, .98), (-1.7, 1.2), (-1.35, 1.16), (-1.2, 1.2), (-1.12, 1.32), (-.98, 1.34), (-.92, 1.22)]
    for i in range(n + 1):
        a = math.pi * i / n; r = 1 - .035 * abs(math.sin(a * 9))
        for z, R in prof: v.append((cx - math.cos(a) * 1.55 * R / 1.2 * (r if -2.3 < z < -1.3 else 1), -math.sin(a) * 1.05 * R / 1.2 * (r if -2.3 < z < -1.3 else 1), z))
    m = len(prof)
    for i in range(n):
        for j in range(m - 1): f.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
    mesh("balcony", v, f, GOLD)
    lathe([(0, 0), (.3, .06), (.12, .2), (.06, .5)], (cx, -.6, -3.15), GOLD, 32)
    b = ball((cx + sx * .95, -.95, -.72), .1, BULB, 3); lathe([(.24, 0), (.13, .26), (.1, .26)], (cx + sx * .95, -.95, -.72), LAC, 32); glow("house", b, BULB, 26); lamp("house", "POINT", (cx + sx * .7, -1.1, -.6), (1, .58, .25), 9, .1); lamp("house", "AREA", (cx, -.7, 1.5), (1, .5, .25), 7, .5, (cx, -.4, -1))
mouse(-12.55, -.55, -.22, .34, FUR[1], .5, "own", "bun", LILAC); mouse(-11.65, -.55, -.12, .36, FUR[2], .75, "own", "top", BLACK); mouse(12.05, -.55, -.18, .37, FUR[3], -.6, "own", "bow", GREEN)
for q in (-.12, .12): lathe([(0, 0), (.09, .01), (.11, .2), (.0, .2)], (-12.22 + q, -1.02, -.62), GOLD, 20, "y")   # her opera glasses, on the rail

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
    drape(sx * 9.45, sx * 8.12, -4.75, 5.2, -.34, 4, .26, seed=sx + 4, nx=240, tie=(sx * 9.35, -1.6, .62)); tube([(sx * 9.45, -.6, -1.4), (sx * 9.0, -.98, -1.75), (sx * 8.75, -.75, -1.6)], .075, GOLD); lathe([(0, .1), (.13, .04), (.1, -.1), (.17, -.75), (0, -.75)], (sx * 9.1, -1.0, -1.95), GOLD, 24)
box(-9.6, 9.6, -1.5, .4, -5.12, -4.72, BOARD, .05); box(-9.6, 9.6, -1.72, -1.44, -5.12, -4.70, OLD, .07); box(-9.9, 9.9, -1.75, .5, -7.6, -5.1, LAC, .1); sweep([(-9.9, -5.22), (9.9, -5.22)], [(-.06, 1.74), (-.05, 1.86), (.04, 1.9), (.1, 1.82), (.1, 1.7)], GOLD, False); sweep([(-9.9, -6.72), (9.9, -6.72)], [(-.06, 1.74), (-.05, 1.84), (.04, 1.86), (.1, 1.8), (.1, 1.7)], GOLD, False)
for i in range(13):
    x = -7.5 + i * 1.25; n = 24; v, f = [], []
    for a in range(n + 1):
        for j in range(9): t, q = math.pi * a / n, j / 8; rr = .40 * math.sin(q * math.pi / 2) * (1 - .06 * abs(math.sin(t * 5))); v.append((x - math.cos(t) * rr, -1.62 - .20 * (1 - q) + .02, -4.74 + math.sin(t) * rr))
    for a in range(n):
        for j in range(8): f.append((a * 9 + j, (a + 1) * 9 + j, (a + 1) * 9 + j + 1, a * 9 + j + 1))
    mesh("shell", v, f, GOLD); b = ball((x, -1.44, -4.60), .085, BULB, 3); glow("foot", b, BULB, 5); lamp("foot", "SPOT", (x, -1.35, -4.42), (1, .62, .27), 46, .12, (x, -.1, 1.4), 105)
for sx in (-1, 1): # carved leaves at the ends of the stage
    for i in range(5): a = math.radians(20 + i * 35); tube([(sx * 8.3, -1.85, -5.95), (sx * (8.3 + math.cos(a) * .45), -2.0, -5.95 + math.sin(a) * .3), (sx * (8.3 + math.cos(a) * .95), -1.85, -5.95 + math.sin(a) * .55)], .11, GOLD, lambda u: 1 - u * .75)
    lathe([(0, .2), (.16, .17), (.26, .06), (.28, 0)], (sx * 8.3, -1.8, -5.95), GOLD, 32, "y")
PX0, PX1, PZ0, PZ1 = -6.2, 6.2, -5.44, -6.24; plate(rrect(PX1 - PX0 + .3, PZ0 - PZ1 + .16, .2, 8, 0, (PZ0 + PZ1) / 2), [], -1.83, .1, DARK, .03); sweep(rrect(PX1 - PX0 + .3, PZ0 - PZ1 + .16, .2, 8, 0, (PZ0 + PZ1) / 2), [(.07, 0), (.05, .1), (-.03, .1), (-.06, 0)], GOLD, True, -1.8)

# ---------- The floor, the popcorn machine, the usher ----------
box(-20, 20, -14, .5, -9.9, -9.6, mat("carpet", (.10, .004, .012), .9, sheen=.6, bump=(18, .3)), 0)
def put(o0, x, y, z, k):
    e = bpy.data.objects.new("group", None); bpy.context.scene.collection.objects.link(e)
    for o in [o for o in bpy.data.objects if o not in o0 and o != e and not o.parent]: o.parent = e
    e.location = (x, y, z); e.scale = (k, k, k)
o0 = set(bpy.data.objects); gl = mat("glass", (1, 1, 1), .03, trans=1)
box(-1.15, 1.15, -.9, .9, -2.1, -.25, LAC, .1); box(-1.25, 1.25, -1, 1, -.32, -.14, GOLD, .05)
for x in (-1.12, 1.12):
    for y in (-.88, .88): lathe([(.055, 0), (.075, .1), (.05, .2), (.05, 1.75), (.075, 1.85), (.055, 1.95)], (x, y, -.15), GOLD, 20)
box(-1.25, 1.25, -1, 1, 1.78, 1.9, GOLD, .05); v = []; roof = plate([(-1.35, 1.9), (1.35, 1.9), (1.2, 2.35), *[(1.0 * math.cos(math.pi * i / 20), 2.35 + .42 * math.sin(math.pi * i / 20)) for i in range(21)], (-1.2, 2.35)], [], -1.02, 2.0, LAC, .06)
fc = bpy.data.curves.new("t", "FONT"); fc.body = "POP!"; fc.size = .72; fc.align_x = "CENTER"; fc.extrude = .03; fc.bevel_depth = .012; ft = link(bpy.data.objects.new("t", fc), IVORY); ft.location = (0, -1.08, 2.04); ft.rotation_euler = (math.pi / 2, 0, 0); glow("corn", ft, IVORY, 5)
for i in range(330): a, r = random.random() * 6.28, math.sqrt(random.random()); x, y = math.cos(a) * r * .98, math.sin(a) * r * .74; ball((x, y, -.1 + random.random() * (.78 - r * .42)), .085 + random.random() * .035, CORN, 2, bumps=.55, freq=2.2, seed=i)
lathe([(0, 0), (.3, .02), (.36, .3), (.3, .42), (0, .42)], (0, .1, 1.16), OLD, 32); tube([(0, .1, 1.6), (0, .1, 1.85)], .04, GOLD)
sweep(rrect(1.7, 1.0, .12, 8, 0, -1.15), [(.05, 0), (.04, .07), (-.03, .07), (-.05, 0)], GOLD, True, -.92); lathe([(0, .12), (.1, .1), (.15, .03), (.16, 0)], (0, -.9, -1.15), GOLD, 32, "y")
lamp("corn", "AREA", (0, 0, 1.72), (1, .66, .28), 60, 1.2, (0, 0, 0)); lamp("corn", "AREA", (0, -1.3, 1.0), (1, .62, .26), 26, .9, (0, -4, -1)); put(o0, *at(-11.65, -6.55, -3.2), 1.0)
ux, uy, uz = at(11.5, -5.55, -3.6); o0 = set(bpy.data.objects); mouse(0, 0, 0, 1, FUR[0], 0, True, "cap", None, 1.12)
ball((0, .1, -2.0), 1.15, COAT, 5, (.92, .78, 1.2)); lathe([(.62, 0), (.66, .12), (.6, .2)], (0, -.02, -.98), GOLD, 32)
for q in (-1, 1): ball((q * .26, -.78, -1.02), .24, BLACK, 4, (1.2, .5, .75)); ball((q * 1.0, -.1, -1.32), .3, GOLD, 4, (1.1, 1, .45))
ball((0, -.86, -1.02), .1, BLACK, 3)
for i in range(4):
    for q in (-1, 1): ball((q * .32, -.84 - .05 * math.sin(i), -1.42 - i * .32), .075, GOLD, 3)
tube([(-1.0, -.1, -1.4), (-1.55, -.5, -1.9), (-1.25, -1.15, -2.0)], .23, COAT); ball((-1.2, -1.25, -2.0), .24, WHITE, 4); tube([(1.0, -.1, -1.4), (1.45, -.2, -2.2), (1.2, -.4, -2.9)], .23, COAT); ball((1.18, -.45, -3.0), .24, WHITE, 4)
t0 = lathe([(0, 0), (.13, 0), (.13, .6), (.24, .85), (.24, 1.0), (.2, 1.0)], (0, 0, 0), GOLD, 32); t0.location = (-1.15, -1.45, -2.0); t0.rotation_euler = (1.22, 0, -.95); lens = ball((0, 0, .98), .2, BULB, 4, (1, 1, .3)); lens.parent = t0; glow("torch", lens, BULB, 60)
tube([(-.45, 0, -3.1), (-.45, -.05, -3.9)], .3, BLACK); tube([(.45, 0, -3.1), (.45, -.05, -3.9)], .3, BLACK); tube([(.5, .8, -3.3), (1.7, .9, -3.6), (2.1, .6, -2.9), (1.8, .5, -2.4)], .09, PINK, lambda u: 1 - .6 * u); put(o0, ux, uy, uz, .86)
tx, ty, tz = ux + .86 * (-1.15 - 1.06 * math.sin(1.22) * math.sin(.95)), uy + .86 * (-1.45 - 1.06 * math.sin(1.22) * math.cos(.95)), uz + .86 * (-2.0 + 1.06 * math.cos(1.22));   # in front of the lens
lamp("torch", "SPOT", (tx, ty, tz), (1, .80, .50), 900, .08, (1.0, -7, -8.6), 40); lamp("torch", "POINT", (tx, ty - .3, tz + .2), (1, .74, .42), 14, .15)

# ---------- The front row ----------
def seat(x, z, y, k):
    X, Y, Z = at(x, z, y); arc = [(1.12 * math.cos(math.pi * i / 30), .1 + .8 * math.sin(math.pi * i / 30) ** .8) for i in range(31)]
    plate([(X + k * a, Z + k * b) for a, b in [(-1.12, -3.4), (1.12, -3.4), *arc]], [], Y, .6 * k, SEAT, .26 * k, 8); sweep([(X + k * a * 1.07, Z + k * (b * 1.03 + .02)) for a, b in arc[::-1]], [(-.05, 0), (-.03, .12), (.05, .12), (.07, 0), (.07, -.4)], OLD, False, Y + .2)
ROW = [(-7.0, 0, .62, None, 1), (-4.65, 1, .66, "top", 1), (-2.35, 2, .60, None, 1.1), (0, 3, .50, None, 1.25), (2.25, 1, .64, "bow", 1), (4.7, 0, .68, None, .95), (7.05, 2, .60, "bun", 1)]; HEADS = []
for i, (x, fu, k, hat, ears) in enumerate(ROW):
    z = -8.0 + (.0 if i != 3 else -.12); y = -7.4; seat(x, -9.3, y - .9, .80); X, Y, Z = at(x, z, y); mouse(X, Y, Z, k * .74, FUR[fu], (.12, -.2, .15, 0, -.25, .1, -.1)[i], False, hat, [GREEN, BLACK, LILAC, LAC, LILAC, GREEN, BLACK][i], ears, (.05, -.04, .06, 0, -.05, .04, .02)[i]); HEADS.append((x, z, k * .74 * 24 / 16.6))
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
json.dump({"tv": [*frame(-W / 2, H / 2), *frame(W / 2, -H / 2)], "panel": [*frame(*seen(PX0, -1.9, PZ0)), *frame(*seen(PX1, -1.9, PZ1))], "eyes": [frame(*seen(ux + q * .40 * .86, uy - .86 * .86, uz + .16 * .86)) for q in (-1, 1)], "torch": frame(*seen(tx, ty, tz)), "corn": frame(-11.65, -5.6), "heads": [[*frame(x, z), round(k / VW, 5)] for x, z, k in HEADS]}, open(os.path.join(OUT, "palace.json"), "w"))
