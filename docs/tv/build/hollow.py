"""Hollow's Eve: a cathedral radio that grew a screen. Carved black oak, glowing valves behind a rose window, wax everywhere."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from common import *
import json
random.seed(31); start(cam_z=2.2, dist=34)
OAK = wood("oak", (.006, .0035, .006), (.1, .048, .05), "x", .36, .45, 1.1, .5); OAKV = wood("oakv", (.006, .0035, .006), (.1, .048, .05), "z", .36, .45, 1.1, .5)
BRASS = mat("brass", (.42, .2, .06), .3, 1, bump=(5, .25)); IRON = mat("iron", (.03, .026, .034), .5, .8, bump=(9, .4)); WAX = mat("wax", (.82, .68, .46), .42, sss=.7, coat=.25)
WALL = wood("wall", (.006, .004, .011), (.095, .06, .12), "z", .7, 0, .5, .7); FLOOR = wood("floor", (.008, .005, .008), (.06, .034, .036), "x", .45, .2, .5, .6)
BLACK = mat("void", (.002, .0015, .003), .9)

def arch(cx, z0, w, h, n=16):
    """A pointed arch, standing on z0."""
    hw = w / 2; rise = min(h * .62, w * .9); R = (hw * hw + rise * rise) / (2 * hw); a = math.asin(min(1, rise / R)); zs = z0 + h - rise
    right = [(cx + hw - R + R * math.cos(a * i / n), zs + R * math.sin(a * i / n)) for i in range(n + 1)]
    left = [(2 * cx - x, z) for (x, z) in reversed(right[:-1])]
    return [(cx + hw, z0), *right, *left, (cx - hw, z0)]
def circle(cx, cz, r, n=40): return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def foil(cx, cz, r, k=4, n=12, turn=0):
    p = []
    for i in range(k):
        a = turn + 2 * math.pi * i / k; ox, oz = cx + r * .52 * math.cos(a), cz + r * .52 * math.sin(a)
        p += [(ox + r * .5 * math.cos(a + math.radians(-105 + 210 * j / n)), oz + r * .5 * math.sin(a + math.radians(-105 + 210 * j / n))) for j in range(n + 1)]
    return p

# ---------- The cabinet ----------
SX, TOP, BOT = 9.75, 5.4, -6.5
peak = 6.95
def gable(k=1.0, n=26):
    """The top edge: shoulders, then an ogee up to the point."""
    pts = [(SX * k, TOP)]
    for i in range(n + 1):
        t = i / n; x = 5.4 * (1 - t); z = TOP + (peak - TOP) * (t ** 2.1 * .55 + (1 - math.cos(t * math.pi)) / 2 * .45)
        pts.append((x, z))
    return pts
g = gable(); outline = [(SX, BOT), *g, *[(-x, z) for x, z in reversed(g[:-1])], (-SX, BOT)]
low = [(SX, BOT), (SX, TOP), (-SX, TOP), (-SX, BOT)]; roof = [(5.45, TOP - .02), *g[1:], *[(-x, z) for x, z in reversed(g[1:-1])], (-5.45, TOP - .02)]
hole = rrect(W + 1.15, H + 1.15, .95)
rose = (0, 6.06)
rosecut = [circle(*rose, .175, 24), *[circle(rose[0] + .41 * math.cos(a), rose[1] + .41 * math.sin(a), .125, 18) for a in [math.pi * i / 3 + math.pi / 6 for i in range(6)]]]
side = [arch(s * x, 5.52, .36, h) for s in (-1, 1) for x, h in ((1.15, .72), (1.65, .58), (2.15, .46))]
panel = [arch(x, -6.12, .4, .7) for x in [i * .58 for i in range(-4, 5)]]
plate(low, [hole, *panel], -.55, 2.6, OAK, .07); plate(roof, [*rosecut, *side], -.6, 1.2, OAK, .05)
plate([(x * 1.0, z) for x, z in outline], [], 1.9, .2, BLACK, .01)
# (the edge of the gable, carved, with leaves climbing up it)
sweep([(x, z) for x, z in g], [(0, .5), (.0, .62), (-.1, .78), (-.02, .9), (.14, .94), (.26, .84), (.3, .62), (.3, -.6)], OAK, False)
sweep([(-x, z) for x, z in g][::-1], [(0, .5), (.0, .62), (-.1, .78), (-.02, .9), (.14, .94), (.26, .84), (.3, .62), (.3, -.6)], OAK, False)
def curl(x, z, s, k=1.0):
    """A crocket: a stalk that rises off the edge and rolls up at its tip."""
    pts = []
    for i in range(15):
        a = math.radians(-70 + i * 31); r = .2 * k * (1 - i / 17)
        pts.append((x + s * (.16 * k + r * math.cos(a) * 1.0), -.78 - .004 * i, z + .3 * k + r * math.sin(a)))
    tube([(x - s * .1 * k, -.74, z - .1 * k), (x + s * .1 * k, -.76, z + .02 * k), *pts], .085 * k, OAK, lambda t: 1.25 - t * .75, 5)
    ball((pts[-1][0], -.8, pts[-1][2]), .075 * k, BRASS, 3)
for s in (-1, 1):
    for t in range(2, 25, 4):
        x, z = g[t]; curl(s * (x + .02), z + .22, s, 1.05)
lathe([(0, .62), (.05, .56), (.16, .42), (.18, .34), (.08, .26), (.14, .16), (.15, .08), (.1, 0)], (0, -.7, peak + .2), BRASS, 24)
# ---------- The frame round the glass ----------
P = rrect(W + 1.15, H + 1.15, .95)
sweep(P, [(.34, .5), (.34, .68), (.26, .84), (.12, .86), (.04, .74), (0, .6), (-.1, .56), (-.16, .66), (-.27, .66), (-.33, .5), (-.4, .1), (-.5, -.3)], OAKV)
sweep(rrect(W + .36, H + .36, .6), [(.16, .0), (.15, .12), (.07, .2), (-.02, .19), (-.08, .08), (-.1, -.3)], BRASS)
for i in range(64):   # beads all the way round
    k = i / 64 * len(P); a, b = P[int(k) % len(P)], P[(int(k) + 1) % len(P)]
perim = []; L = 0
for i in range(len(P)): L += (Vector(P[i]) - Vector(P[i - 1])).length
d, step, i, pos = 0, L / 118, 0, Vector(P[0])
for k in range(118):
    need = step
    while True:
        q = Vector(P[(i + 1) % len(P)]); l = (q - pos).length
        if l >= need: pos = pos + (q - pos).normalized() * need; break
        need -= l; pos = q; i += 1
    ball((pos.x, -.62, pos.y), .075, BRASS, 2)
# ---------- Columns up the sides, with a spire on each ----------
for s in (-1, 1):
    for x, r in ((9.42, .27), (8.98, .13)):
        lathe([(r * 1.7, -6.5), (r * 1.7, -6.2), (r * 1.25, -6.1), (r * 1.4, -5.95), (r, -5.8), (r, -.35), (r * 1.4, -.25), (r * 1.5, 0), (r * 1.4, .25), (r, .35), (r, 4.7), (r * 1.3, 4.85), (r * 1.2, 5.0), (r * 1.75, 5.3), (r * 1.8, 5.5)], (s * x, -.72, 0), OAKV, 32)
    box(s * 9.2 - .62, s * 9.2 + .62, -1.25, .5, 5.45, 5.72, OAK, .05)
    lathe([(.36, 0), (.36, .35), (.46, .42), (.46, .5), (.3, .58), (.05, 1.75), (.12, 1.85), (.0, 2.05)], (s * 9.42, -.7, 5.7), OAK, 8)
    for zz in (.75, 1.05, 1.35):
        for a in range(4): ball((s * 9.42 + .02 + (.36 - zz * .17) * math.cos(a * math.pi / 2 + .78), -.7 + (.36 - zz * .17) * math.sin(a * math.pi / 2 + .78), 5.7 + zz), .06, OAK, 2)
# ---------- Shelf and foot ----------
sweep([(-SX - .2, -5.18), (SX + .2, -5.18)], [(-.1, .5), (-.1, .7), (.02, .86), (.1, .8), (.16, .5)], OAK, False)
box(-SX - .3, SX + .3, -1.5, 2, -6.5, -6.26, OAK, .08)
for s in (-1, 1): # claws
    for k in (-1, 0, 1): tube([(s * 8.6 + k * .2, -1.3, -6.3), (s * 8.6 + k * .42, -1.85, -6.2), (s * 8.6 + k * .5, -2.2, -6.36), (s * 8.6 + k * .5, -2.35, -6.55)], .2, IRON, lambda t: 1.1 - t * .85)
# ---------- The eyes ----------
EYE = mat("eye", (.78, .68, .56), .12, coat=1, sss=.25)
EYES = ((5.45, .5), (7.0, .42)); EZ = -5.87
for x, r in EYES:
    lathe([(r * 1.26, 0), (r * 1.26, .1), (r * 1.2, .18), (r * 1.12, .14), (r * 1.06, .24), (r * .98, .2), (r * .95, 0)], (x, -.56, EZ), BRASS, 48, "y")
    ball((x, -.45, EZ), r * .96, EYE, 5)
    for a in range(8): ball((x + r * 1.16 * math.cos(a * .785 + .39), -.74, EZ + r * 1.16 * math.sin(a * .785 + .39)), .035, BRASS, 2)
# a door with a ring, for the options
plate([(-7.35, -6.3), (-4.35, -6.3), (-4.35, -5.42), (-7.35, -5.42)], [], -.68, .2, wood("doorwood", (.02, .008, .008), (.2, .085, .05), "x", .34, .5, 1.1, .4), .06)
sweep([(-7.35, -6.3), (-4.35, -6.3), (-4.35, -5.42), (-7.35, -5.42)], [(.05, .6), (.05, .76), (-.03, .76), (-.03, .6)], BRASS)
for x in (-7.1, -4.6): 
    for z in (-5.62, -6.1): lathe([(0, .09), (.05, .08), (.09, 0)], (x, -.7, z), IRON, 16, "y")
bpy.ops.mesh.primitive_torus_add(major_radius=.2, minor_radius=.04, location=(-4.95, -.85, -5.95), rotation=(math.pi / 2 - .15, 0, 0)); bpy.context.object.data.materials.append(BRASS); [setattr(p, "use_smooth", True) for p in bpy.context.object.data.polygons]
# ---------- Valves glowing inside ----------
def amber(name, strength, z0, z1, hot, cool):
    """Old glass with a light behind it: hot at the foot, dim at the top, a little uneven."""
    m = mat(name, (.1, .02, 0), .25, emit=(1, .4, .08), strength=1, coat=1); t = m.node_tree; n = t.nodes
    geo, sep, mr, nz, add, ramp = (n.new("ShaderNode" + k) for k in ("NewGeometry", "SeparateXYZ", "MapRange", "TexNoise", "Math", "ValToRGB"))
    mr.inputs[1].default_value, mr.inputs[2].default_value = z0, z1; nz.inputs["Scale"].default_value = 3.2; add.operation = "MULTIPLY_ADD"; add.inputs[1].default_value = .34; 
    ramp.color_ramp.elements[0].color = (*hot, 1); ramp.color_ramp.elements[1].color = (*cool, 1); ramp.color_ramp.elements[0].position = .16
    t.links.new(geo.outputs["Position"], sep.inputs[0]); t.links.new(sep.outputs[2], mr.inputs[0]); t.links.new(geo.outputs["Position"], nz.inputs["Vector"]); t.links.new(nz.outputs[0], add.inputs[0]); t.links.new(mr.outputs[0], add.inputs[2]); t.links.new(add.outputs[0], ramp.inputs[0]); t.links.new(ramp.outputs[0], n["Principled BSDF"].inputs["Emission Color"])
    return m
HOT = amber("hot", 1, 5.4, 6.6, (1, .62, .2), (.62, .12, .012)); glow("fire", HOT, HOT, 1.05)
box(-.66, .66, -.44, -.4, 5.45, 6.66, HOT, 0); [box(s * 1.62 - .8, s * 1.62 + .8, -.44, -.4, 5.45, 5.9, HOT, 0) for s in (-1, 1)]; [box(s * 1.38 - .48, s * 1.38 + .48, -.44, -.4, 5.8, 6.24, HOT, 0) for s in (-1, 1)]
HOT2 = amber("hot2", 1, -6.2, -5.4, (1, .55, .15), (.5, .09, .01)); o = box(-2.7, 2.7, -.42, -.38, -6.2, -5.3, HOT2, 0); glow("fire", o, HOT2, .8)
LEAD = mat("lead", (.02, .016, .02), .5, .7)
for s in (-1, 1):
    for x, h in ((1.15, .72), (1.65, .58), (2.15, .46)):
        box(s * x - .022, s * x + .022, -.5, -.42, 5.5, 5.52 + h, LEAD, .008); box(s * x - .19, s * x + .19, -.5, -.42, 5.52 + h * .42 - .02, 5.52 + h * .42 + .02, LEAD, .008)
for x in [i * .58 for i in range(-4, 5)]:
    box(x - .02, x + .02, -.48, -.4, -6.12, -5.4, LEAD, .008); box(x - .2, x + .2, -.48, -.4, -5.84, -5.8, LEAD, .008)
lamp("fire", "AREA", (0, -1.3, 6.3), (1, .45, .12), 5, 1.2, (0, -.6, 5.9)); lamp("fire", "AREA", (0, -2.2, -6.0), (1, .42, .1), 14, 4.2, (0, -.6, -6.2))
# ---------- Candles, and what ran off them ----------
flames = []
def candle(x, y, z, h, r, seed=0):
    random.seed(seed); prof = [(r * 1.25, 0), (r * 1.05, .06), (r, .2), (r * .97, h * .6), (r * 1.02, h - .05), (r * .92, h), (r * .6, h - .06), (0, h - .1)]
    o = lathe(prof, (x, y, z), WAX, 40)
    for v in o.data.vertices: v.co += Vector((1, 1, .3)) * .035 * noise.noise(Vector((v.co.x * 3, v.co.y * 3, v.co.z * 2 + seed)))
    for k in range(9): # drips
        a = random.uniform(math.pi * 1.0, math.pi * 2.0); l = random.uniform(.25, .95) * h; dx, dy = math.cos(a) * r, math.sin(a) * r
        tube([(x + dx * .8, y + dy * .8, z + h), (x + dx * 1.04, y + dy * 1.04, z + h - .06), (x + dx * 1.06, y + dy * 1.06, z + h - l * .7), (x + dx * 1.09, y + dy * 1.09, z + h - l)], .05 * r / .3, WAX, lambda t: .7 + t * .75)
    tube([(x, y, z + h - .1), (x, y, z + h + .06), (x + .03, y, z + h + .15)], .018, BLACK)
    flames.append((x, z + h + .14)); lamp("candleL" if x < 0 else "candleR", "POINT", (x, y - .12, z + h + .42), (1, .5, .16), 175, .1)
for i, (x, h, r) in enumerate(((-8.45, .5, .27), (-7.75, .98, .31), (-7.05, .4, .25), (6.1, .4, .25), (6.75, .98, .29), (7.5, .5, .32), (8.25, .78, .25))):
    candle(x, -.55 + .3 * (i % 2), TOP + .28, h, r, i + 3)
def wax(x0, x1, feet, seed):
    """What ran off a group of candles: a puddle round their feet that spills over the edge, all one skin."""
    random.seed(seed); parts = []; n = int((x1 - x0) / .19)
    for x in feet: parts.append(ball((x, -.62, TOP + .3), 1, None, 4, (.52, .42, .16)))
    parts.append(tube([(x0 + .1, -.72, TOP + .3), ((x0 + x1) / 2, -.76, TOP + .32), (x1 - .1, -.72, TOP + .3)], .13, None, lambda t: .5 + math.sin(t * math.pi) * .6))
    for i in range(n):
        x = x0 + (x1 - x0) * (i + random.uniform(.1, .9)) / n; near = min(abs(x - f) for f in feet); l = random.uniform(.05, .3) + (random.uniform(.12, .42) if near < .3 and random.random() < .6 else 0); w = random.uniform(.055, .085) + l * .025
        tube_ = tube([(x, -.55, TOP + .33), (x, -.84, TOP + .35), (x, -1.0, TOP + .22), (x + .01, -1.0, TOP + .05), (x, -.97, TOP - l * .6), (x, -.93, TOP - .02 - l)], w, None, lambda t: 1.5 - t * .75 if t < .8 else .9 + (t - .8) * 1.9); parts.append(tube_); parts.append(ball((x, -.93, TOP - .02 - l), w * 1.32, None, 3, (1, 1, 1.25)))
    dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new()
    for o in parts:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world if o.matrix_world else o.matrix_basis); bm.from_mesh(me)
    me = bpy.data.meshes.new("wax"); bm.to_mesh(me); bm.free()
    for o in parts: bpy.data.objects.remove(o)
    o = link(bpy.data.objects.new("wax", me), WAX); r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = .022; r.use_smooth_shade = True; q = o.modifiers.new("s", "SMOOTH"); q.iterations = 9; q.factor = .5
bpy.context.view_layer.update()
wax(-8.8, -6.72, (-8.45, -7.75, -7.05), 8); wax(5.78, 8.58, (6.1, 6.75, 7.5, 8.25), 15)
# ---------- Cobwebs ----------
WEB = mat("web", (.75, .72, .8), .6, emit=None)
def web(cx, y, cz, a0, a1, R, rays=7, rings=7, seed=1):
    random.seed(seed); ds = [a0 + (a1 - a0) * i / (rays - 1) + random.uniform(-.05, .05) for i in range(rays)]; ls = [R * random.uniform(.75, 1.1) for _ in ds]
    pt = lambda a, r: (cx + math.cos(a) * r, y, cz + math.sin(a) * r)
    for a, l in zip(ds, ls): tube([pt(a, 0), pt(a, l)], .0075, WEB, res=1)
    for k in range(1, rings + 1):
        for i in range(rays - 1):
            r0, r1 = ls[i] * k / (rings + .5), ls[i + 1] * k / (rings + .5); m = (ds[i] + ds[i + 1]) / 2
            tube([pt(ds[i], r0), pt(m, (r0 + r1) / 2 * .86), pt(ds[i + 1], r1)], .0055, WEB, res=1)
web(8.0, -1.0, 5.1, math.pi * 1.0, math.pi * 1.52, 1.9, seed=4); web(-8.7, -1.0, -5.05, 0, math.pi * .5, 1.35, 6, 6, 9)
# ---------- Whoever is behind it ----------
BONE = mat("bone", (.62, .54, .42), .5, sss=.2, bump=(9, .3))
for k, (z, reach) in enumerate(((1.55, .0), (.88, .35), (.2, .3), (-.42, -.15))):
    d = (k - 1.5) * -.13; P0 = [(9.2, 2.4, z - .62), (9.86, 1.0, z - .5), (9.98, -.95, z - .34), (9.3 - reach * .5, -1.62, z - .02 + d * .5), (8.72 - reach, -1.42, z - .02 + d), (8.42 - reach, -1.12, z - .16 + d)]
    for a, b, r in zip(P0, P0[1:], (.18, .18, .16, .135, .11)):
        a, b = Vector(a), Vector(b); tube([a, a.lerp(b, .15), a.lerp(b, .5), a.lerp(b, .85), b], r, BONE, lambda t: .72 + .5 * abs(2 * t - 1) ** 2.4)
    for q, r in zip(P0[1:5], (.23, .225, .19, .155)): ball(q, r, BONE, 4, (1, 1, 1.05), .12, 2, k)
    t = Vector(P0[-1]); tube([t + Vector((.1, -.03, .03)), t + Vector((-.1, -.02, -.05)), t + Vector((-.27, .1, -.2))], .1, mat("nail", (.09, .06, .05), .35, coat=.5), lambda u: 1.05 - u)
ROOM = []; before = set(bpy.context.scene.objects)
# ---------- The attic ----------
for i in range(-13, 14):
    x = i * 1.5; box(x + .03, x + 1.46, 5.0 + random.uniform(0, .12), 5.6, -8, 12, WALL, .05)
for z in (-1.6, 7.4): box(-20, 20, 4.6, 5.2, z, z + .75, WALL, .08)
for i in range(5): box(-24, 24, -6.6 + i * 1.9, -6.6 + i * 1.9 + 1.86, -7.0, -6.5, FLOOR, .06)
box(-24, 24, -6.75, -6.45, -7.5, -6.56, FLOOR, .1)
web(9.9, -.4, 5.4, math.pi * 1.5, math.pi * 2, 3.0, 6, 8, 3)
# ---------- Pumpkins ----------
PUMP = mat("pump", (.55, .11, .01), .32, sss=.05, coat=.35, bump=(6, .12)); INSIDE = mat("inside", (1, .4, .05), .8, emit=(1, .4, .045), strength=1); FLESH = mat("flesh", (.95, .5, .12), .5, sss=.2); STEM = mat("stem", (.05, .06, .02), .7, bump=(7, .6)); FIRE = mat("fire", (1, .4, .05), .8, emit=(1, .42, .07), strength=1)
def pumpkin(x, y, z, big, turn, mouth):
    r = 1  # (made at one size: cutting the face out only works reliably that way)
    n, m = 160, 64; v, f = [], []
    for i in range(n):
        a = 2 * math.pi * i / n; rib = 1 - .11 * abs(math.cos(a * 5.5 + .3)) ** 5 * 1.4
        for j in range(m + 1):
            b = math.pi * j / m; q = math.sin(b) ** .82; dip = .8 - .2 * (1 - abs(math.cos(b)) ** 7) * -1
            v.append((r * 1.14 * q * rib * math.cos(a), r * 1.14 * q * rib * math.sin(a), r * .86 * math.cos(b) * (1 - .22 * math.exp(-(q * 3.2) ** 2))))
    for i in range(n):
        for j in range(m): f.append((i * (m + 1) + j, i * (m + 1) + j + 1, ((i + 1) % n) * (m + 1) + j + 1, ((i + 1) % n) * (m + 1) + j))
    o = mesh("pumpkin", v, f, PUMP); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); inner = mesh("inside", [(a * .84, b * .84, c * .84) for a, b, c in v], f, INSIDE); inner.parent = o; glow("fire", inner, INSIDE, 1.0)
    def cut(pts):
        c = plate([(px * r, pz * r) for px, pz in pts], [], 0, 2.6 * r, PUMP, .001, 1); c.location = (0, -r * .75, 0)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(c.evaluated_get(dg)); k = link(bpy.data.objects.new("cut", me)); k.matrix_world = c.matrix_world.copy(); bpy.data.objects.remove(c)
        k.location = (0, -r * .75 + 0, 0); k.rotation_euler = (math.pi / 2, 0, 0); k.hide_render = True; k.parent = o
        b = o.modifiers.new("c", "BOOLEAN"); b.object = k; b.operation = "DIFFERENCE"; b.solver = "EXACT"

    cut([(-.66, .14), (-.36, .02), (-.13, .06), (-.34, .52)]); cut([(.66, .14), (.36, .02), (.13, .06), (.34, .52)]); cut([(-.1, -.12), (.1, -.12), (0, .05)]); cut(mouth)
    o.location = (x, y, z); o.rotation_euler = (0, 0, turn); o.scale = (big, big, big); r = big
    tube([(x, y, z + r * .66), (x + .05 * r, y, z + r * .95), (x + .22 * r, y, z + r * 1.14)], .13 * r, STEM, lambda t: 1.35 - t * .5)
    f = 1.35 * r; lamp("fire", "POINT", (x + math.sin(turn) * f, y - math.cos(turn) * f, z - .12 * r), (1, .4, .08), 20 * r, .35)
grin = [(-.68, -.16), (-.5, -.2), (-.42, -.32), (-.33, -.24), (-.16, -.29), (-.08, -.41), (.02, -.3), (.17, -.29), (.27, -.4), (.36, -.24), (.5, -.2), (.68, -.16), (.55, -.42), (.34, -.55), (.26, -.47), (.16, -.6), (0, -.63), (-.16, -.61), (-.25, -.5), (-.35, -.56), (-.56, -.42)]
PAGES = mat("pages", (.5, .4, .26), .8, bump=(40, .3))
def books(x, y, top, sizes, seed):
    random.seed(seed)
    for w, h, c in sizes:
        turn = random.uniform(-.16, .16); dx = random.uniform(-.12, .12); cover = mat("cover", c, .5, bump=(14, .3), coat=.15); parts = []
        for z0, z1, y0, m, k in ((top - .07, top, -1.0, cover, 0), (top - h, top - h + .07, -1.0, cover, 0), (top - h + .05, top - .05, -.9, PAGES, .1)): parts.append(box(-w / 2 + k, w / 2 - k, y0, 1.1, z0, z1, m, .03, 3))
        parts.append(tube([(-w / 2, -1.0, top - h / 2), (0, -1.0, top - h / 2), (w / 2, -1.0, top - h / 2)], h / 2, cover)); parts[-1].scale = (1, .35, 1); parts[-1].location = (0, -.65, 0)
        for q in (-.36, -.3, .3, .36): parts.append(box(q * w - .03, q * w + .03, -1.0 - h * .19, -.9, top - h + .03, top - .03, BRASS, .015, 2))
        for q in parts: q.rotation_euler = (q.rotation_euler.x, 0, turn); q.location = (x + dx + (.65 * math.sin(turn) if q.location.y else 0), y + q.location.y, 0)
        top -= h + .01
books(-10.35, -3.0, -4.62, ((2.7, .5, (.1, .012, .014)), (3.0, .62, (.02, .05, .035)), (2.8, .44, (.07, .045, .09)), (3.1, .6, (.1, .05, .015)), (3, .6, (.05, .01, .02))), 3)
books(10.35, -2.8, -5.12, ((2.5, .46, (.03, .03, .08)), (2.8, .6, (.11, .03, .012)), (2.6, .5, (.03, .05, .03)), (3, .6, (.06, .03, .06))), 8)
pumpkin(-10.3, -3.0, -3.62, 1.2, .34, grin); pumpkin(10.25, -2.8, -4.28, 1.0, -.36, grin)
ROOM += [o for o in bpy.context.scene.objects if o not in before]
# ---------- Light ----------
screen(.6, .1, 3.2)
sun = lamp("room", "SUN", (-20, -22, 20), (.42, .55, 1), 9, .7, (-1.5, 3, 1.2)); SD = (Vector((-1.5, 3, 1.2)) - Vector((-20, -22, 20))).normalized()
panes = [arch(cx, cz, 2.3, h, 12) for cx in (-1.35, 1.35) for cz, h in ((-5.2, 0),) if h] + [rrect(2.1, 2.0, .04, 2, cx, cz) for cx in (-1.25, 1.25) for cz in (-3.6, -1.3, 1.0)] + [arch(0, 2.35, 4.7, 3.4)]
gobo = plate([(-60, -60), (60, -60), (60, 60), (-60, 60)], panes, 0, .1, BLACK, .01); gobo.location = Vector((-10.9, 4.9, .9)) - SD * 26; gobo.rotation_euler = (math.pi / 2, 0, math.atan2(-SD.x, SD.y)); gobo.visible_camera = False; gobo.visible_glossy = False; gobo.visible_diffuse = False
gobo.hide_render = False
lamp("room", "AREA", (0, -20, 13), (.5, .34, .8), 1500, 16, (0, 0, 0))
lamp("room", "AREA", (17, -2, 9), (.55, .3, .95), 900, 5, (8, 0, 1))
lamp("room", "AREA", (-3, 3.5, 13), (.45, .55, 1), 700, 8, (-3, -.5, 5))
print("FLAMES", [(round(x, 2), round(z, 2)) for x, z in flames])
json.dump({"flames": [seen(x, -.55, z) for x, z in flames], "eyes": [[*seen(x, -.66, EZ), r] for x, r in EYES], "cat": seen(-4.75, -.6, TOP + .1), "pumpkins": [[*seen(-10.3, -3, -3.62), 1.3], [*seen(10.25, -2.8, -4.28), 1.08]], "door": [*seen(-7.35, -.7, -5.42), *seen(-4.35, -.7, -6.3)]}, open(os.path.join(OUT, "hollow.json"), "w"))
render("hollow")
if not ONLY or "mini" in ONLY: # the TV by itself, for the small one on the home page: its lamps, and its outline
    s = bpy.context.scene; ONLY = None
    for o in ROOM: o.hide_render = True
    for g in groups: groups[g] = [t for t in groups[g] if isinstance(t, tuple) or t not in ROOM]
    s.render.resolution_percentage = max(10, SCALE // 2); render("hollow-mini")
    s.render.film_transparent = True; s.cycles.samples = 16; s.cycles.use_denoising = False; s.render.image_settings.color_mode = "RGBA"
    groups.clear(); groups["mask"] = []; render("hollow-mini")
