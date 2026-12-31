"""Hollow's Eve: a cathedral radio that grew a screen. Carved black oak, glowing valves behind a rose window, wax everywhere."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from common import *
import json
from grown import *
from grown import ball as blob
from common import ball
random.seed(31); start(cam_z=2.2, dist=34)
def old(name, dark, light, worn, along="x", rough=.42, coat=.3, size=1.0, bump=.5, knots=0, wear=.05, each=0):
    """Old wood: long fibres, rings that run round knots, darker in the corners, rubbed light at the edges. each: how much one plank differs from the next."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; L = t.links.new
    def N(k, **kw):
        o = t.nodes.new("ShaderNode" + k)
        for q, v in kw.items(): setattr(o, q, v)
        return o
    def noise(vec, s, d=6, dist=0): n = N("TexNoise"); n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Distortion"].default_value = s, d, dist; L(vec, n.inputs["Vector"]); return n.outputs[0]
    def math_(op, a, c): n = N("Math", operation=op); [L(q, n.inputs[i]) if hasattr(q, "links") else setattr(n.inputs[i], "default_value", q) for i, q in enumerate((a, c))]; return n.outputs[0]
    def rng(v, a, c, x, z): n = N("MapRange", interpolation_type="SMOOTHSTEP"); L(v, n.inputs[0]); [setattr(n.inputs[i + 1], "default_value", q) for i, q in enumerate((a, c, x, z))]; return n.outputs[0]
    geo, info = N("NewGeometry"), N("ObjectInfo"); off = N("VectorMath", operation="SCALE"); off.inputs[0].default_value = (13, 7, 17); L(info.outputs["Random"], off.inputs["Scale"]); pos = N("VectorMath", operation="ADD"); L(geo.outputs["Position"], pos.inputs[0]); L(off.outputs[0], pos.inputs[1])
    def stretched(s): mp = N("Mapping"); mp.inputs["Scale"].default_value = [k * size for k in (s if along == "x" else (s[2], s[1], s[0]))]; L(pos.outputs[0], mp.inputs["Vector"]); return mp.outputs[0]
    broad = noise(stretched((.14, .8, 1.0)), 1.5, 4, 1.2); ring = math_("SINE", math_("MULTIPLY", broad, 62), 0); ring = rng(ring, -1, .9, 0, 1); fibre = noise(stretched((.5, 9, 15)), 2.4, 5); fine = noise(stretched((1.2, 26, 44)), 2.6, 3)
    g = math_("ADD", math_("ADD", math_("MULTIPLY", broad, .55), math_("MULTIPLY", ring, .16)), math_("ADD", math_("MULTIPLY", fibre, .34), math_("MULTIPLY", fine, .14)))
    if knots:
        vo = N("TexVoronoi"); vo.inputs["Scale"].default_value = knots; L(stretched((.55, .2, 1.2)), vo.inputs["Vector"]); k = rng(vo.outputs[0], .05, .22, 1, 0); g = math_("SUBTRACT", g, math_("MULTIPLY", k, .4))
    ramp = N("ValToRGB"); e = ramp.color_ramp.elements; e[0].position, e[1].position = .36, .86; e[0].color, e[1].color = (*dark, 1), (*light, 1); mid = e.new(.6); mid.color = (*[a * .55 + c * .45 for a, c in zip(dark, light)], 1); L(g, ramp.inputs[0]); c = ramp.outputs[0]
    bv, dt = N("Bevel"), N("VectorMath", operation="DOT_PRODUCT"); bv.inputs["Radius"].default_value = wear; L(bv.outputs[0], dt.inputs[0]); L(geo.outputs["Normal"], dt.inputs[1]); rub = math_("MULTIPLY", rng(dt.outputs["Value"], .995, .88, 0, 1), rng(noise(geo.outputs["Position"], 2.1, 5), .38, .62, .12, 1))
    mx = N("Mix", data_type="RGBA"); L(rub, mx.inputs[0]); L(c, mx.inputs[6]); mx.inputs[7].default_value = (*worn, 1); ao = N("AmbientOcclusion"); ao.inputs["Distance"].default_value = .35; ao.samples = 6; dirt = N("HueSaturation"); L(mx.outputs[2], dirt.inputs["Color"]); shade = rng(ao.outputs["AO"], .15, .85, .32, 1)
    if each: shade = math_("MULTIPLY", shade, rng(info.outputs["Random"], 0, 1, 1 - each, 1 + each))
    L(shade, dirt.inputs["Value"]); L(dirt.outputs[0], b.inputs["Base Color"]); L(math_("ADD", math_("MULTIPLY", fibre, .3), rough - .15), b.inputs["Roughness"]); b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .22
    bp = N("Bump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .03; L(g, bp.inputs["Height"]); L(bp.outputs[0], b.inputs["Normal"]); return m
OAK = old("oak", (.014, .007, .010), (.17, .078, .072), (.34, .17, .12)); OAKV = old("oakv", (.014, .007, .010), (.17, .078, .072), (.34, .17, .12), "z")
BRASS = mat("brass", (.62, .32, .10), .27, 1, bump=(5, .25)); IRON = mat("iron", (.085, .075, .095), .42, .85, bump=(9, .4)); WAX = mat("wax", (.82, .68, .46), .42, sss=.7, coat=.25)
WALL = old("wall", (.012, .008, .017), (.115, .074, .135), (.16, .11, .17), "z", .72, 0, .62, .8, .5, .05, .3); FLOOR = old("floor", (.012, .008, .012), (.085, .05, .05), (.14, .09, .09), "x", .45, .2, .7, .7, .4, .04, .2)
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
    for t in range(10, 25, 4): # (none further down, on either side: the cat sits there, and both halves have to be alike)
        x, z = g[t]; curl(s * (x + .02), z + .22, s, 1.05)
lathe([(0, .62), (.05, .56), (.16, .42), (.18, .34), (.08, .26), (.14, .16), (.15, .08), (.1, 0)], (0, -.7, peak + .2), BRASS, 24)
# ---------- The frame round the glass ----------
P = rrect(W + 1.15, H + 1.15, .95)
sweep(P, [(.34, .5), (.34, .68), (.26, .84), (.12, .86), (.04, .74), (0, .6), (-.1, .56), (-.16, .66), (-.27, .66), (-.33, .5), (-.4, .1), (-.5, -.3)], OAKV); _f = bpy.context.scene.collection.objects[-1]; _f.data.materials.append(OAK); _m = 11
for i, q in enumerate(_f.data.polygons): a, b = Vector(P[i // _m]), Vector(P[(i // _m + 1) % len(P)]); q.material_index = int(abs(b.x - a.x) > abs(b.y - a.y))  # (the grain follows the frame: mitred corners)
sweep(rrect(W + .36, H + .36, .6), [(.16, .0), (.15, .12), (.07, .2), (-.02, .19), (-.08, .08), (-.1, -.3)], BRASS)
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
        lathe([(r * 1.7, -6.5), (r * 1.7, -6.2), (r * 1.25, -6.1), (r * 1.4, -5.95), (r, -5.8), (r, -.35), (r * 1.4, -.25), (r * 1.5, 0), (r * 1.4, .25), (r, .35), (r, 4.7), (r * 1.3, 4.85), (r * 1.2, 5.0), (r * 1.75, 5.3), (r * 1.8, 5.5)], (s * x, -.72, 0), OAKV, 48).data.set_sharp_from_angle(angle=math.radians(30))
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
EYES = ((5.45, .47), (6.95, .40)); EZ = -5.71
for x, r in EYES:
    lathe([(r * 1.26, 0), (r * 1.26, .1), (r * 1.2, .18), (r * 1.12, .14), (r * 1.06, .24), (r * .98, .2), (r * .95, 0)], (x, -.86, EZ), BRASS, 48, "y")
    ball((x, -.75, EZ), r * .96, EYE, 5); lathe([(r * 1.24, 0), (r * 1.24, .36), (r * .9, .36)], (x, -.52, EZ), IRON, 48, 'y')
    for a in range(8): ball((x + r * 1.16 * math.cos(a * .785 + .39), -1.04, EZ + r * 1.16 * math.sin(a * .785 + .39)), .035, BRASS, 2)
# a door with a ring, for the options
plate([(-7.35, -6.3), (-4.35, -6.3), (-4.35, -5.42), (-7.35, -5.42)], [], -.68, .2, old("doorwood", (.03, .010, .008), (.27, .105, .055), (.42, .2, .1), "x", .36, .5, 1.2, .4), .06)
sweep([(-7.35, -6.3), (-4.35, -6.3), (-4.35, -5.42), (-7.35, -5.42)], [(.05, .6), (.05, .76), (-.03, .76), (-.03, .6)], BRASS)
for z in (-5.68, -6.04): box(-7.44, -6.72, -.80, -.70, z - .045, z + .045, IRON, .02); lathe([(0, .07), (.05, .06), (.07, 0)], (-6.82, -.78, z), IRON, 12, "y")  # hinges
for x in (-4.6,): 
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
flames = []; BRIGHT, SOFT = [], [] # (each flame twice: full for the room, soft for the wax right under it)
def meld(name, parts, size, rounds=5):
    """Many pieces become one skin of wax."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new()
    for o in parts: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); bm.from_mesh(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for o in parts: bpy.data.objects.remove(o)
    o = link(bpy.data.objects.new(name, me), WAX); q = o.modifiers.new("r", "REMESH"); q.mode = "VOXEL"; q.voxel_size = size; q.use_smooth_shade = True; q = o.modifiers.new("s", "SMOOTH"); q.iterations = rounds; q.factor = .5; return o
def candle(x, y, z, h, r, seed=0):
    random.seed(seed); prof = [(0, -.02), (r * 1.3, -.02), (r * 1.12, .06), (r, .2), (r * .97, h * .6), (r * 1.02, h - .05), (r * .94, h), (r * .62, h - .05), (0, h - .09)]
    o = lathe(prof, (0, 0, 0), None, 40); parts = [o]
    for v in o.data.vertices: v.co += Vector((1, 1, .3)) * .035 * noise.noise(Vector((v.co.x * 3, v.co.y * 3, v.co.z * 2 + seed)))
    for k in range(9): # drips
        a = random.uniform(math.pi * 1.0, math.pi * 2.0); l = random.uniform(.25, .95) * h; dx, dy = math.cos(a) * r, math.sin(a) * r
        w = .062 * r / .3 * random.uniform(.8, 1.35); parts.append(tube([(x + dx * .8, y + dy * .8, z + h), (x + dx * 1.04, y + dy * 1.04, z + h - .06), (x + dx * 1.06, y + dy * 1.06, z + h - l * .7), (x + dx * 1.09, y + dy * 1.09, z + h - l)], w, None, lambda t: 1.1 - t * .35)); parts.append(ball((x + dx * 1.09, y + dy * 1.09, z + h - l), w * 1.12, None, 3))
    o.location = (x, y, z); meld("candle", parts, .016, 4)
    tube([(x, y, z + h - .1), (x, y, z + h + .06), (x + .03, y, z + h + .15)], .018, BLACK)
    flames.append((x, z + h + .14)); lamp("candleL" if x < 0 else "candleR", "POINT", (x, y - .12, z + h + .42), (1, .5, .16), 165, .1); BRIGHT.append(bpy.context.scene.objects[-1] if 0 else groups["candleL" if x < 0 else "candleR"][-1]); lamp("candleL" if x < 0 else "candleR", "POINT", (x, y - .16, z + h + .36), (1, .44, .13), 30, .1); SOFT.append(groups["candleL" if x < 0 else "candleR"][-1])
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
only_wax, no_wax = bpy.data.collections.new("wax"), bpy.data.collections.new("no wax")
for o in list(bpy.context.scene.objects):
    if o.type in ("MESH", "CURVE") and WAX.name in [m.name for m in o.data.materials if m]: only_wax.objects.link(o); no_wax.objects.link(o)
for o in SOFT: o.light_linking.receiver_collection = only_wax
for o in BRIGHT:
    o.light_linking.receiver_collection = no_wax
for q in no_wax.collection_objects: q.light_linking.link_state = "EXCLUDE"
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
BONE = mat("bone", (.66, .56, .40), .46, sss=.12, bump=(16, .22), coat=.12); n_ = BONE.node_tree.nodes; ao_, mx_ = n_.new("ShaderNodeAmbientOcclusion"), n_.new("ShaderNodeMix"); mx_.data_type = "RGBA"; ao_.inputs["Distance"].default_value = .22
mx_.inputs[6].default_value = (.27, .18, .10, 1); mx_.inputs[7].default_value = (.70, .60, .43, 1); BONE.node_tree.links.new(ao_.outputs["AO"], mx_.inputs[0]); BONE.node_tree.links.new(mx_.outputs[2], n_["Principled BSDF"].inputs["Base Color"])
def bone(a, b, r, hinge=(0, 0, 1), r2=None, claw=False):
    """A finger bone: broad where it starts, thin in the middle, two little knobs where it ends."""
    a, b, h = (np.array(q, float) for q in (a, b, hinge)); u = (b - a) / np.linalg.norm(b - a); h = h - u * (h @ u); h /= np.linalg.norm(h); r2 = r2 or r * .88
    def f(x, y, z):
        k = limb(x, y, z, a + u * r * .5, b - u * r2 * .5, r * .74, r2 * .66, .26); k = melt(k, blob(x, y, z, a + u * r * .55, r * .98), r * .9)
        if claw: return melt(k, limb(x, y, z, b - u * r, b, r2 * .62, r2 * .10), r * .5)
        for s in (-1, 1): k = melt(k, blob(x, y, z, b - u * r2 * .5 + h * s * r2 * .52, r2 * .70), r2 * .35)
        return k
    m = r * 1.9; o = shape("bone", f, tuple(np.minimum(a, b) - m), tuple(np.maximum(a, b) + m), r / (7 if SCALE > 60 else 4), BONE); return o
def chain(pts, rs, hinge=(0, 0, 1)):
    gap = .02
    for i, (a, b) in enumerate(zip(pts, pts[1:])): a, b = Vector(a), Vector(b); d = (b - a).normalized() * gap; bone(a + d, b - d, rs[i], hinge, None, i == len(pts) - 2)
WR = Vector((10.72, .92, .16)) # its wrist: beside the TV and a little behind it, so that the hand stays close
for k, (z, reach) in enumerate(((1.55, .0), (.88, .35), (.20, .30), (-.42, -.15))): # four fingers round the edge: knuckle, two bends, tip
    d = (k - 1.5) * -.13; K0 = (10.02, -.93, z - .34); base = (WR.x - .16 + .03 * k, WR.y - .42, WR.z + .40 - .27 * k)
    chain([base, K0], [.165]); chain([K0, (9.30 - reach * .5, -1.62, z - .02 + d * .5), (8.70 - reach, -1.44, z - .02 + d), (8.30 - reach, -1.10, z - .14 + d)], [.158, .136, .112])
chain([(WR.x - .30, WR.y - .25, WR.z + .55), (10.05, .75, 1.35)], [.16]) # its thumb holds on at the back
for k, (x, y, z, r) in enumerate(((-.10, -.30, .36, .17), (-.07, -.30, .11, .17), (-.04, -.28, -.15, .165), (-.02, -.24, -.38, .145), (.0, -.10, .30, .185), (.03, -.08, .02, .185), (.03, -.04, -.24, .16))): ball((WR.x + x, WR.y + y, WR.z + z), r, BONE, 4, (.92, 1, 1.02), .22, 1.6, k)
def forearm(a0, b0, EL, d):
    """The two bones of its arm, from the wrist to the elbow at EL."""
    for a, b, ra, rb, bow in ((a0, EL + d, .235, .19, .05), (b0, EL - d, .165, .25, -.10)):
        a = np.array(a); b = np.array(b); m = (a + b) / 2 + np.array([bow, -.05, bow * .6]); lo, hi = np.minimum(np.minimum(a, b), m) - .5, np.maximum(np.maximum(a, b), m) + .5
        shape("armbone", lambda x, y, z: melt(np.minimum(limb(x, y, z, a, m, ra * .60, .118), limb(x, y, z, m, b, .118, rb * .60)), melt(blob(x, y, z, a, (ra * 1.0, ra * .9, ra * .85)), blob(x, y, z, b, rb), .1), .16), tuple(lo), tuple(hi), .03 if SCALE > 60 else .05, BONE)
forearm(WR + Vector((.06, .16, .14)), WR + Vector((.02, .20, -.36)), Vector((10.15, 2.3, -4.9)), Vector((.17, -.05, .06))) # and on behind the TV, where the rest of it is
ROOM = []; before = set(bpy.context.scene.objects)
# ---------- The attic ----------
RAIL = old("rail", (.012, .008, .017), (.125, .08, .14), (.18, .12, .19), "x", .72, 0, .62, .8, .4, .05, .2)
for i in range(-18, 19):
    x = i * 1.5; d = random.uniform(0, .12); box(x + .03, x + 1.46, 5.0 + d, 5.6, -8, 12, WALL, .05)
    for z in (-1.23, 7.77):
        for q in (.36, 1.12): lathe([(0, .05), (.045, .04), (.06, 0)], (x + q + random.uniform(-.05, .05), 4.6, z + random.uniform(-.1, .1)), IRON, 10, "y")
for z in (-1.6, 7.4):
    for k in range(-2, 3): box(k * 11.3 - 5.63, k * 11.3 + 5.63, 4.6, 5.2, z, z + .75, RAIL, .08)
for i in range(5): box(-30, 30, -6.6 + i * 1.9, -6.6 + i * 1.9 + 1.86, -7.0, -6.5, FLOOR, .06)
box(-30, 30, -6.75, -6.45, -7.5, -6.56, FLOOR, .1)
# ---------- Pumpkins ----------
PUMP = mat("pump", (.55, .11, .01), .32, sss=.05, coat=.35, bump=(6, .12)); INSIDE = mat("inside", (.9, .34, .05), .8, emit=(1, .4, .045), strength=1); FLESH = mat("flesh", (.95, .5, .12), .5, sss=.2); STEM = mat("stem", (.05, .06, .02), .7, bump=(7, .6)); _t = INSIDE.node_tree; _n = _t.nodes; _c, _d, _r = (_n.new("ShaderNode" + k) for k in ("TexCoord", "VectorMath", "ValToRGB")); _d.operation = "DISTANCE"; _d.inputs[1].default_value = (0, .1, -.36); _t.links.new(_c.outputs["Object"], _d.inputs[0]); _t.links.new(_d.outputs["Value"], _r.inputs[0]); _t.links.new(_r.outputs[0], _n["Principled BSDF"].inputs["Emission Color"])
_e = _r.color_ramp.elements; _e[0].position, _e[1].position = .5, 1.15; _e[0].color, _e[1].color = (1, .66, .20, 1), (.80, .16, .012, 1); _q = _e.new(.78); _q.color = (1, .42, .06, 1)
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
        c = plate([(px * r, pz * r) for px, pz in pts], [], 0, 2.6 * r, FLESH, .001, 1); c.location = (0, -r * .75, 0)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(c.evaluated_get(dg)); k = link(bpy.data.objects.new("cut", me)); k.matrix_world = c.matrix_world.copy(); bpy.data.objects.remove(c)
        k.location = (0, -r * .75 + 0, 0); k.rotation_euler = (math.pi / 2, 0, 0); k.hide_render = True; k.parent = o
        b = o.modifiers.new("c", "BOOLEAN"); b.object = k; b.operation = "DIFFERENCE"; b.solver = "EXACT"; b.material_mode = "TRANSFER"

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
# (what only very wide windows see: a broom on the left, a trunk on the right)
STRAW, LEATHER = mat("straw", (.30, .17, .06), .7, bump=(30, .3)), mat("leather", (.10, .035, .025), .5, bump=(12, .4), coat=.2); random.seed(5)
tube([(-17.9, 3.0, -4.6), (-17.5, 3.7, -.6), (-17.0, 4.45, 4.1)], .15, OAKV, lambda t: 1.1 - .2 * t); tube([(-17.93, 2.96, -4.5), (-17.9, 3.02, -3.9)], .30, IRON)
for i in range(190):
    a, q = random.uniform(0, 6.283), random.random() ** .5; tube([(-17.92 + .20 * q * math.cos(a), 2.98 + .2 * q * math.sin(a), -3.75), (-18.0 + .42 * q * math.cos(a), 2.85 + .3 * q * math.sin(a), -5.1), (-18.15 + (.95 * q + random.uniform(0, .1)) * math.cos(a), 2.6 + .5 * q * math.sin(a), -6.4 + random.uniform(-.05, .25))], .024, STRAW, res=1)
box(15.9, 20.6, 1.2, 4.2, -6.5, -4.3, LEATHER, .1); tube([(15.9, 2.7, -4.35), (18.2, 2.7, -4.35), (20.6, 2.7, -4.35)], 1.48, LEATHER, res=12).scale = (1, 1, .62); bpy.context.scene.collection.objects[-1].location.z = -4.35 * .38
for x in (16.3, 18.25, 20.2): box(x - .14, x + .14, 1.12, 1.3, -6.5, -4.3, BRASS, .03); tube([(x + 0, 2.7 + 1.53 * math.cos(q * math.pi / 12), -4.33 + .95 * math.sin(q * math.pi / 12)) for q in range(13)], .07, BRASS, res=3)
box(17.95, 18.55, 1.02, 1.2, -4.75, -4.1, BRASS, .05)
ROOM += [o for o in bpy.context.scene.objects if o not in before]
# ---------- Light ----------
screen(.6, .1, 3.2)
SD = (Vector((-1.5, 3, 1.2)) - Vector((-20, -22, 20))).normalized() # the moon, through a window with two lancets and a rose
sun = lamp("room", "SUN", (-20, -22, 20), (.46, .60, 1), 9, .30, (-1.5, 3, 1.2))
def lean(p, cx=0, cz=0): return [((x - cx) + cx, z - .30 * (x - cx)) for x, z in p] # (it comes in from the side)
def pane(cx, w, z0, z1, top=0): return arch(cx, z0, w, z1 - z0, 10) if top else [(cx + w / 2, z0), (cx + w / 2, z1), (cx - w / 2, z1), (cx - w / 2, z0)]
panes = []
for cx in (-.92, .92):
    for zz in ((-4.3, -2.75), (-2.6, -1.05), (-.9, .65)): panes += [pane(cx - .40, .72, *zz), pane(cx + .40, .72, *zz)]
    panes += [pane(cx, 1.52, .80, 2.75, 1)]
panes += [circle(0, 3.02, .30, 20), *[circle(.0 + .50 * math.cos(a), 3.02 + .50 * math.sin(a), .17, 14) for a in [math.pi * i / 3 + math.pi / 6 for i in range(6)]]]
gobo = plate([(-70, -60), (70, -60), (70, 60), (-70, 60)], [[(x * .84, z * .92) for x, z in lean(q)] for q in panes], 0, .02, BLACK, .001); D = 14; gobo.location = Vector((-13.35, 4.9, 1.55)) - SD * D; gobo.rotation_euler = (math.pi / 2, 0, 0); gobo.visible_camera = gobo.visible_glossy = gobo.visible_diffuse = False
lamp("room", "AREA", (0, -20, 13), (.52, .38, .78), 1050, 14, (0, 0, 0)) # the room itself, faint
lamp("room", "AREA", (-17, -7.5, 10), (.50, .62, 1), 1500, 2.2, (-2, -.8, -1)) # moonlight that grazes the front from the left: all the carving comes from this
lamp("room", "AREA", (17, -3, 8), (.62, .42, .92), 1000, 4, (6, 0, -1))
lamp("room", "AREA", (-3, 3.5, 13), (.45, .55, 1), 700, 8, (-3, -.5, 5))
lamp("room", "AREA", (15.5, -5, -.5), (.72, .62, .95), 120, 2.5, (11.4, .4, -.8)) # so that the hand doesn't drown
lamp("room", "AREA", (0, -9, -6.2), (.75, .40, .55), 170, 9, (0, -.6, -6.0)) # and a little from the floor, for what stands low
print("FLAMES", [(round(x, 2), round(z, 2)) for x, z in flames])
json.dump({"flames": [seen(x, -.55, z) for x, z in flames], "eyes": [[*seen(x, -.96, EZ), r] for x, r in EYES], "cat": seen(-4.75, -.42, TOP + .3), "pumpkins": [[*seen(-10.3, -3, -3.62), 1.3], [*seen(10.25, -2.8, -4.28), 1.08]], "door": [*seen(-7.35, -.7, -5.42), *seen(-4.35, -.7, -6.3)]}, open(os.path.join(OUT, "hollow.json"), "w"))
render("hollow")
if not ONLY or "mini" in ONLY: # the TV by itself, for the small one on the home page: its lamps, and its outline
    s = bpy.context.scene; import common; common.ONLY = None
    for o in ROOM: o.hide_render = True
    for g in groups: groups[g] = [t for t in groups[g] if isinstance(t, tuple) or t not in ROOM]
    s.render.resolution_percentage = max(10, SCALE // 2); render("hollow-mini")
    s.render.film_transparent = True; s.cycles.samples = 16; s.cycles.use_denoising = False; s.render.image_settings.color_mode = "RGBA"
    groups.clear(); groups["mask"] = []; render("hollow-mini")
if ONLY and "wide" in ONLY: # the same room, a third wider, for very wide windows: only the moon and the dark
    s = bpy.context.scene; import common; common.ONLY = ["room"]; c = s.camera.data; c.lens *= VW / 38.4; c.shift_y *= VW / 38.4; s.render.resolution_x = 3840; s.render.resolution_percentage = max(10, SCALE // 2); render("hollow-wide")
