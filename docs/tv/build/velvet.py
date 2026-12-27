"""Velvet: a picture palace the size of a sideboard. Gold, red lacquer, a sign with bulbs, and a curtain that really closes."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from common import *
random.seed(5); start(cam_z=1.2, dist=34)
GOLD = mat("gold", (.78, .47, .13), .24, 1, bump=(3, .06)); GOLDR = mat("goldr", (.6, .33, .08), .42, 1, bump=(12, .15)); RED = mat("red", (.16, .006, .01), .16, coat=1)
DARK = mat("dark", (.02, .006, .006), .3, coat=.6); VELVET = mat("velvet", (.2, .004, .01), .85, sheen=1.0, bump=(26, .12)); SEAT = mat("seat", (.13, .003, .008), .8, sheen=.9, bump=(22, .12))
WALL = mat("wall", (.045, .006, .01), .75, bump=(4, .1)); IVORY = mat("ivory", (.9, .82, .66), .5, emit=(1, .84, .56), strength=1); BULB = mat("bulb", (1, .8, .5), .2, emit=(1, .66, .26), strength=1)
# ---------- The arch round the picture: three steps, each further out ----------
for w, h, r, y, m in ((.9, .9, .7, .1, GOLD), (1.55, 1.5, .95, -.28, RED), (2.1, 2.05, 1.2, -.62, GOLD)):
    sweep(rrect(W + w, H + h, r), [(.36, -.6), (.36, .2), (.33, .3), (.22, .36), (.1, .3), (.03, .22), (-.06, .3), (-.16, .3), (-.24, .18), (-.27, -.6)], m, True, y)
plate(rrect(19.4, 12.3, .5, cz=-.12), [rrect(W + 2.2, H + 2.1, 1.2)], -.25, 2, RED, .08)
plate(rrect(W + 2.3, H + 2.2, 1.2), [rrect(W + .5, H + .5, .6)], .5, .4, DARK, .02)
# ---------- Fluted columns with a fan on top ----------
for s in (-1, 1):
    x0 = s * 9.72; n = 240; v, f = [], []; hs = [-5.0, -4.9, 4.2, 4.3]
    for i in range(n):
        a = 2 * math.pi * i / n; r = .74 - .075 * (abs(math.sin(a * 11)) ** 1.0)
        for z in hs: v.append((x0 + r * math.cos(a), -.75 + r * math.sin(a), z))
    for i in range(n):
        for j in range(3): f.append((i * 4 + j, ((i + 1) % n) * 4 + j, ((i + 1) % n) * 4 + j + 1, i * 4 + j + 1))
    mesh("col", v, f, GOLD)
    for z0 in (-5.35, 4.25):
        lathe([(.0, 0), (.98, 0), (1.0, .06), (1.0, .14), (.88, .2), (.88, .3), (.8, .36), (0, .36)] if z0 < 0 else [(0, 0), (.8, 0), (.88, .06), (.88, .16), (.98, .22), (1.0, .3), (1.0, .4), (0, .4)], (x0, -.75, z0), GOLD, 64)
    for i in range(9): # fan
        a = math.radians(18 + i * 18); L = 1.55 - abs(i - 4) * .07
        o = box(-.085, .085, -.1, .1, .1, L, GOLD if i % 2 == 0 else RED, .05, 3); o.location = (x0, -1.0 + .02 * i % .1, 4.65); o.rotation_euler = (0, math.pi / 2 - a, 0)
        ball((x0 + math.cos(a) * L, -1.0, 4.65 + math.sin(a) * L), .12, GOLD, 3)
    lathe([(0, .3), (.2, .26), (.36, .12), (.42, 0)], (x0, -1.0, 4.68), GOLD, 40, "y")
# ---------- The sign ----------
MX, M0, M1, MY = 6.3, 5.22, 6.92, -2.1
box(-MX, MX, MY, .4, M0, M1, RED, .06)
p = plate(rrect(2 * MX - .62, M1 - M0 - .62, .06, 4, 0, (M0 + M1) / 2), [], MY - .02, .06, IVORY, .01); glow("lamps", p, IVORY, .62)
for z in (.36, .0, -.36)[1:2]: box(-MX + .32, MX - .32, MY - .05, MY - .02, (M0 + M1) / 2 + z - .006, (M0 + M1) / 2 + z + .006, GOLDR, 0)
sweep(rrect(2 * MX - .56, M1 - M0 - .56, .08, 4, 0, (M0 + M1) / 2), [(.06, 0), (.05, .08), (-.02, .1), (-.05, 0)], GOLD, True, MY)
sweep(rrect(2 * MX + .04, M1 - M0 + .04, .1, 4, 0, (M0 + M1) / 2), [(.08, -.3), (.08, .05), (.03, .12), (-.05, .08), (-.06, -.02)], GOLD, True, MY)
bulbs = []; NX, NZ = 27, 4
for i in range(NX):
    for z in (M0 + .14, M1 - .14): bulbs.append((-MX + .16 + i * (2 * MX - .32) / (NX - 1), z))
for j in range(1, NZ):
    for x in (-MX + .16, MX - .16): bulbs.append((x, M0 + .14 + j * (M1 - M0 - .28) / NZ))
for x, z in bulbs:
    lathe([(.105, -.02), (.105, .03), (.075, .05)], (x, MY, z), GOLD, 16, "y"); b = ball((x, MY - .1, z), .075, BULB, 3); glow("lamps", b, BULB, 9)
for x in range(-5, 6, 2): lamp("lamps", "AREA", (x * 1.1, MY - .1, M0 - .12), (1, .7, .34), 14, .6, (x * 1.1, 0, -6))
lamp("lamps", "AREA", (0, MY - 1.4, (M0 + M1) / 2), (1, .76, .42), 90, 4, (0, -10, 2))
for i in range(-9, 10): # the sun behind it
    a = math.radians(90 - i * 9.6); o = box(-.15, .15, -.12, .12, 0, 4.3 - abs(i) * .085, GOLD if i % 2 == 0 else RED, .06, 3); o.location = (0, -.5, 3.4); o.rotation_euler = (0, math.pi / 2 - a, 0)
# ---------- The stage: footlights, dials, a little drawer ----------
box(-9.2, 9.2, -1.9, .4, -5.62, -5.3, GOLD, .08); box(-10.9, 10.9, -1.7, 1, -7.4, -5.55, RED, .1); sweep([(-10.9, -5.66), (10.9, -5.66)], [(-.05, 1.6), (-.05, 1.8), (.03, 1.86), (.08, 1.78), (.08, 1.6)], GOLD, False)
for i in range(13):
    x = -7.2 + i * 1.2; o = lathe([(.0, .02), (.2, .03), (.29, .1), (.32, .22), (.3, .26)], (x, -1.45, -5.33), GOLD, 24); lamp("lamps", "SPOT", (x, -1.3, -5.05), (1, .66, .3), 26, .1, (x, -.1, 1), 95)
    b = ball((x, -1.42, -5.16), .1, BULB, 3); glow("lamps", b, BULB, 9)
for x, r in ((5.0, .52), (6.6, .4)):
    lathe([(r * 1.35, 0), (r * 1.35, .08), (r * 1.2, .14), (r * 1.1, .1)], (x, -1.7, -6.28), GOLD, 64, "y")
    n = 180; prof = [(1.0, .05), (1.0, .34), (.92, .42), (.4, .4), (.34, .34), (0, .33)]; o = lathe([(r * a, b) for a, b in prof], (x, -1.7, -6.28), GOLDR, n, "y")
    for v in o.data.vertices:
        a = math.atan2(v.co.z + 6.28, v.co.x - x); d = math.hypot(v.co.z + 6.28, v.co.x - x)
        if d > r * .8: k = 1 - .05 * (math.sin(a * 24) > 0); v.co.x = x + (v.co.x - x) * k; v.co.z = -6.28 + (v.co.z + 6.28) * k
plate(rrect(3.0, .82, .12, 8, -6.2, -6.28), [], -1.86, .2, DARK, .05); sweep(rrect(3.0, .82, .12, 8, -6.2, -6.28), [(.05, 0), (.04, .1), (-.03, .1), (-.05, 0)], GOLD, True, -1.86); ball((-4.95, -2.0, -6.28), .1, GOLD, 4)
for i in range(-9, 10): box(i * .3 - .05, i * .3 + .05, -1.8, -1.6, -6.62, -5.95, GOLD, .03, 2)
# ---------- Curtains either side, and the wall ----------
def drape(x0, x1, z0, z1, y, folds, depth, mt=VELVET, seed=0, nx=260, nz=70, pinch=0):
    v, f = [], []
    for i in range(nx + 1):
        for j in range(nz + 1):
            u, t = i / nx, j / nz; z = z0 + (z1 - z0) * t
            ph = u * folds * 2 * math.pi + .55 * noise.noise(Vector((u * 5, t * 1.3, seed))) * 2.4
            d = depth * (.62 * math.sin(ph) + .3 * math.sin(ph * 2 + 1) * noise.noise(Vector((u * 9, seed, t))) * 2) * (1 - .25 * t) + .12 * noise.noise(Vector((u * 14, t * 5, seed + 3)))
            v.append((x0 + (x1 - x0) * u + .05 * math.cos(ph) * depth, y - d, z))
    for i in range(nx):
        for j in range(nz): f.append((i * (nz + 1) + j, (i + 1) * (nz + 1) + j, (i + 1) * (nz + 1) + j + 1, i * (nz + 1) + j + 1))
    return mesh("drape", v, f, mt)
drape(-15.2, -10.4, -8.5, 9, 1.2, 6, .62, seed=2); drape(10.4, 15.2, -8.5, 9, 1.2, 6, .62, seed=7)
box(-20, 20, 2.6, 3, -9, 9.5, WALL, 0); box(-20, 20, -8, 3, -8.6, -8.2, DARK, 0)
# ---------- The front row ----------
def seat(x, y, z, s=1):
    n = 60; v, f = [], []
    o = plate([(x + s * px, z + s * pz) for px, pz in [(-1.15, -2.6), (1.15, -2.6), *[(1.15 * math.cos(math.pi * i / 30) * (1 if True else 0), .15 + .72 * math.sin(math.pi * i / 30) ** .8) for i in range(31)]]], [], y, .62 * s, SEAT, .28 * s, 8)
    sweep([(x + s * 1.22 * math.cos(math.pi * i / 40), z + s * (.15 + .82 * math.sin(math.pi * i / 40) ** .8)) for i in range(40, -1, -1)], [(-.05, .0), (-.03, .12), (.05, .12), (.07, 0), (.07, -.4)], GOLDR, False, y + .2)
seat(-11.3, -6.0, -5.95, .95); seat(11.3, -6.0, -5.95, .95); seat(-9.15, -6.2, -6.6, .95); seat(9.15, -6.2, -6.6, .95)
# ---------- Light ----------
screen(.5, .3, 3.0)
lamp("room", "AREA", (0, -22, 12), (1, .55, .36), 1500, 14, (0, 0, 0)); lamp("room", "SPOT", (-15, -9, 13), (1, .5, .3), 5200, 1, (-11, 1, -1), 34); lamp("room", "SPOT", (15, -9, 13), (1, .5, .3), 5200, 1, (11, 1, -1), 34)
render("velvet")
if not ONLY or "curtain" in ONLY: # closed: only the cloth in front of the picture, lit from below
    for o in list(bpy.context.scene.objects):
        if o.type in {"MESH", "CURVE", "LIGHT"}: o.hide_render = True
    c = drape(-8.4, 8.4, -4.9, 4.9, -.2, 17, .34, seed=12, nx=900, nz=90); hem = drape(-8.4, 8.4, -4.62, -4.2, -.26, 17, .34, GOLDR, 12, 900, 8)
    groups.clear(); lamp("curtain", "AREA", (0, -14, 9), (1, .72, .55), 1300, 8, (0, 0, 0))
    for i in range(9): lamp("curtain", "SPOT", (-7.2 + i * 1.8, -1.9, -5.3), (1, .62, .3), 130, .2, (-7.2 + i * 1.8, -.2, 1.5), 80)
    render("velvet")
