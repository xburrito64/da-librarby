"""The black cat on the old TV, in the light of hollow.py's room: many small pictures (heads that look everywhere, a yawn, a lick, a paw, one tail that the page bends) that the page puts together and blends, so that it moves smoothly.
blender -b --factory-startup -P docs/tv/build/hollow-cat.py -- OUT SCALE SAMPLES none [look|all|tail] [0/2]   (then pack-cat.py; 0/2 and 1/2: half of the pictures each, so that two can run at once)"""
import sys, os, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
PART = [int(q) for q in sys.argv.pop().split("/")] if "/" in sys.argv[-1][:4] else [0, 1]; WHAT = sys.argv[-1] if sys.argv[-1] in ("look", "all", "tail") else "all"; COUNT = [0]
import hollow as H, bpy
from mathutils import Vector, Euler
from grown import *
rad = math.radians; S = bpy.context.scene; others = [o for o in S.objects if o.type not in ("LIGHT", "CAMERA")]; X0, Y0, Z0 = -4.75, -.42, H.TOP + .30; K = .82
def black(name, c, rough, sheen=0):
    m = H.mat(name, c, rough, sheen=sheen); m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = .42; return m
FUR = black("fur", (.020, .017, .026), .36); SKIN = black("skin", (.006, .005, .008), .7); NOSE = H.mat("nose", (.05, .022, .028), .35, coat=.4); PINK = H.mat("pink", (.36, .09, .10), .4, coat=.5); GLASS = H.mat("eyeglass", (.004, .004, .005), .8); TOOTH = H.mat("tooth", (.8, .74, .6), .3); WHISK = H.mat("whisk", (.62, .58, .66), .4); INNER = H.mat("inner", (.055, .026, .034), .6); THROAT = H.mat("throat", (.17, .022, .03), .45, coat=.4)
fine = .016 if H.SCALE > 60 else .024; many = 1 if H.SCALE > 60 else .4

# ---------- Body: a cat that sits up straight, as its own thing round (0, 0, 0) ----------
def body(x, y, z):
    s = np.abs(x); f = melt(ball(x, y, z, (0, .30, .56), (.50, .60, .58)), ball(x, y, z, (0, .02, 1.02), (.29, .32, .52)), .34); f = melt(f, limb(x, y, z, (0, -.02, 1.15), (0, -.10, 1.52), .235, .275), .2)
    f = melt(f, ball(s, y, z, (.40, .06, .40), (.24, .44, .40)), .13); f = melt(f, ball(s, y, z, (.40, -.44, .085), (.125, .24, .10)), .1); f = melt(f, ball(x, y, z, (0, -.24, 1.02), (.21, .16, .30)), .14); return f
def leg(x, y, z, sx, pose=None):
    a, b, c = pose or ((sx * .17, -.16, .98), (sx * .16, -.32, .52), (sx * .145, -.37, .12)); f = melt(limb(x, y, z, a, b, .135, .098), limb(x, y, z, b, c, .096, .078), .07)
    d = np.array(c) - np.array(b); d /= np.linalg.norm(d); tip = np.array(c) + np.array([0, -.075, -.03]) if not pose else np.array(c) + d * .07
    f = melt(f, ball(x, y, z, tip, (.112, .15, .092) if not pose else (.10, .10, .10)), .06)
    if not pose:
        for k in (-1, 1): f = carve(f, limb(x, y, z, (tip[0] + k * .036, tip[1] - .16, .04), (tip[0] + k * .03, tip[1] - .09, .15), .008), .02)
    return f
def down(p): d = np.zeros_like(p); d[:, 2] = -1; d[:, 1] = np.where(p[:, 1] < -.1, -.12, .35); d[:, 0] = p[:, 0] * .5; return d
CAT = pivot("cat", (0, 0, 0)); long = lambda p: np.interp(p[:, 2], [0, .15, .5, 1.05, 1.5], [.03, .05, .10, .12, .15])
BODY = shape("body", lambda *p: melt(body(*p), leg(*p, 1), .05), (-.85, -.85, -.05), (.85, 1.05, 1.85), fine, SKIN); BF = fur(BODY, int(95000 * many), long, down, FUR, .0062, .32, 3)
def arm(pose=None):
    o = shape("arm", lambda *p: leg(*p, -1, pose), (-.75, -1.15, -.05), (.4, .25, 1.75), fine, SKIN); return [o, fur(o, int(16000 * many), lambda p: np.interp(p[:, 2], [0, .2, .8, 1.1], [.028, .04, .06, .1]), down, FUR, .0055, .25, 4)]
ARM = arm()
# ---------- Head, round its own middle ----------
HC = Vector((0, -.14, 1.66)); HEAD = pivot("head", HC)
def head(x, y, z):
    s = np.abs(x); f = ball(x, y, z, (0, 0, 0), (.375, .345, .325)); f = melt(f, ball(s, y, z, (.20, -.10, -.09), (.17, .19, .16)), .12); f = melt(f, ball(x, y, z, (0, -.20, .02), (.15, .20, .17)), .12)
    f = melt(f, limb(x, y, z, (0, -.22, .05), (0, -.36, -.065), .080, .056), .1); f = melt(f, ball(s, y, z, (.064, -.345, -.13), (.088, .085, .070)), .045); f = melt(f, ball(x, y, z, (0, -.24, -.20), (.12, .13, .08)), .08)
    return carve(f, melt(ball(s, y, z, (.150, -.352, .03), (.052, .07, .056)), ball(s, y, z, (.182, -.335, .042), (.050, .07, .046)), .04), .035)
def jaw(x, y, z): return melt(ball(x, y, z, (0, -.285, -.195), (.082, .10, .046)), ball(x, y, z, (0, -.17, -.17), (.12, .12, .05)), .06)
def back(p): d = np.stack([p[:, 0] * 1.2, p[:, 1] + .42, p[:, 2] + .06], 1); return d
def ear(sx):
    c = np.array([sx * .188, .03, .20]); t = np.array([sx * .282, .0, .57])
    def f(x, y, z):
        h = np.clip((z - .13) / .44, 0, 1); cx = c[0] + (t[0] - c[0]) * h; cy = c[1] + (t[1] - c[1]) * h; w = .178 * (1 - h) ** .92 + .010; return np.maximum(np.maximum(np.sqrt(((x - cx) / w) ** 2 + ((y - cy) / (w * .62)) ** 2) - 1, 0) * w + np.minimum(np.sqrt(((x - cx) / w) ** 2 + ((y - cy) / (w * .62)) ** 2) - 1, 0) * w * .6, np.maximum(z - .575, .10 - z))
    g = lambda x, y, z: carve(f(x, y, z), f(x, y + .075, z + .055) + .018, .02); return g
def put(o, *more): # (built round 0, then carried to where the head is)
    for q in (o, *more): q.parent = HEAD
    return o
SK = put(shape("skull", head, (-.6, -.6, -.45), (.6, .5, .5), fine * .7, SKIN)); face = lambda p: np.interp(p[:, 1], [-.42, -.30, -.12, .1], [.030, .036, .070, .12]); SF = put(fur(SK, int(80000 * many), face, back, FUR, .0050, .22, 5, .11))
JP = pivot("jaw", (0, 0, 0)); JP.parent = HEAD; JP.location = (0, -.10, -.14); JW = shape("jawbone", lambda x, y, z: jaw(x, y - .10, z - .14), (-.3, -.35, -.2), (.3, .2, .15), fine * .6, SKIN); JW.parent = JP; JF = fur(JW, int(7000 * many), lambda p: .024 + 0 * p[:, 0], back, FUR, .0046, .2, 6); JF.parent = JP
EARS = []
for sx in (-1, 1):
    b = Vector((sx * .22, .03, .2)); P = pivot("ear", b); P.parent = HEAD; g = ear(sx); o = shape("earskin", lambda x, y, z: g(x + b.x, y + b.y, z + b.z), (-.3, -.3, -.12), (.36, .3, .46), fine * .6, SKIN); o.parent = P
    q = fur(o, int(9000 * many), lambda p: .026 + 0 * p[:, 0], lambda p: np.stack([p[:, 0] * .3, 0 * p[:, 0] + .1, 1 + 0 * p[:, 0]], 1), FUR, .0042, .15, 7); q.parent = P
    i = shape("earin", lambda x, y, z: ball(x, y, z, (sx * .032, -.012, .10), (.088, .022, .15)), (-.2, -.1, -.12), (.2, .1, .32), fine * .7, INNER); i.parent = P; EARS.append(P)
    put(H.ball((sx * .163, -.268, .035), .066, GLASS, 4)) 
    for k in range(5): a = rad(-20 + k * 11); r0 = np.array([sx * (.085 + .012 * (k % 3)), -.395, -.105 - .015 * k]); d = np.array([sx * math.cos(a), -.22, math.sin(a) * .8]); put(H.tube([tuple(r0), tuple(r0 + d * .22 + [0, 0, .012]), tuple(r0 + d * .46 - [0, 0, .035])], 0.0023, WHISK, lambda t: 1 - t * .8, 2))
put(shape("nosetip", lambda x, y, z: melt(ball(x, y, z, (0, -.428, -.062), (.036, .02, .018)), ball(x, y, z, (0, -.428, -.082), (.014, .016, .02)), .02), (-.1, -.5, -.15), (.1, -.35, 0), .006, NOSE))
for sx in (-1, 1): put(H.tube([(0, -.425, -.10), (sx * .012, -.43, -.135), (sx * .05, -.418, -.155), (sx * .088, -.39, -.14)], .006, INNER, None, 3))
T1 = shape("tongue", lambda x, y, z: ball(x, y, z, (0, -.13, -.012), (.052, .12, .018)), (-.1, -.3, -.1), (.1, .05, .1), .008, PINK); T1.parent = JP; MO = put(shape("mouth", lambda x, y, z: ball(x, y, z, (0, 0, 0), (.088, .12, .05)), (-.2, -.2, -.1), (.2, .2, .1), .008, THROAT)); MO.location = (0, -.23, -.165); FG = [put(H.lathe([(.011, 0), (.009, -.03), (0, -.055)], (sx * .046, -.375, -.165), TOOTH, 10)) for sx in (-1, 1)]
CAT.matrix_world = CAT.matrix_world
for o in (BODY, BF, *ARM, HEAD): o.parent = CAT
CAT.location = (X0, Y0, Z0); CAT.rotation_euler = (0, 0, rad(8)); CAT.scale = (K, K, K)
# ---------- Tail: out at its side and straight down over the edge; the page swings it ----------
def tail():
    P = np.array([(.30, .55, .16), (.60, .30, .12), (.72, -.10, .11), (.74, -.42, .07), (.74, -.61, -.14), (.745, -.64, -.42), (.75, -.64, -.68), (.765, -.65, -.88), (.785, -.66, -1.05)], float); P[:, 0] *= -1
    def cat(u): i = min(int(u), len(P) - 2); f = u - i; p = [P[max(0, min(len(P) - 1, i + k))] for k in (-1, 0, 1, 2)]; return .5 * (2 * p[1] + (p[2] - p[0]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f ** 3)
    n = 40; Q = [cat(u) for u in np.linspace(0, len(P) - 1, n)]; o = H.tube([tuple(q) for q in Q], .078, SKIN, lambda t: 1 - .28 * t if t < .93 else .75 * (1 - (t - .93) / .07 * .8), 5); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); o = bpy.data.objects.new("tail", me); S.collection.objects.link(o); A = np.array(Q)
    def flow(p): k = np.argmin(((p[:, None] - A[None]) ** 2).sum(2), 1).clip(0, n - 2); return A[k + 1] - A[k]
    W['tail'] = [list(np.array(H.seen(*(CAT.matrix_world @ Vector(q)))) - np.array(H.seen(X0, Y0, Z0))) for q in Q]
    q = fur(o, int(15000 * many), lambda p: .085 + 0 * p[:, 0], flow, FUR, .0058, .55, 8, .14); 
    for w in (o, q): w.parent = CAT
    return [o, q]
# ---------- The pictures ----------
cat_all = lambda: [o for o in S.objects if o.type not in ("LIGHT", "CAMERA") and o not in others]
def only(*gs):
    for k, things in H.groups.items():
        for t in things:
            if isinstance(t, tuple):
                v = t[1] if k in gs else 0
                if hasattr(t[0], "operation"): t[0].inputs[1].default_value = v
                else: t[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = v
            else: t.hide_render = k not in gs
S.render.film_transparent = True; S.render.image_settings.color_mode = "RGBA"; S.render.use_border = S.render.use_crop_to_border = True; RX, RY = S.render.resolution_x, S.render.resolution_y; S.render.use_persistent_data = True
for o in others: o.is_holdout = True  # (the edge of the roof in front of its feet stays in front)
def box2(x0, x1, z0, z1): # round the cat's foot, in screen units
    cx, cz = H.seen(X0, Y0, Z0); S.render.border_min_x, S.render.border_max_x = .5 + (cx + x0) / H.VW, .5 + (cx + x1) / H.VW; S.render.border_min_y, S.render.border_max_y = .5 + (cz + z0) / H.VH, .5 + (cz + z1) / H.VH
def shot(name, show):
    COUNT[0] += 1
    if COUNT[0] % PART[1] != PART[0]: return
    for o in cat_all(): o.visible_camera = o in show
    for g, gs in (("room", ("room", "fire")), ("candle", ("candleL", "candleR"))): only(*gs); S.render.filepath = os.path.join(H.OUT, f"cat-{name}-{g}.png"); bpy.ops.render.render(write_still=True)
def under(p): return [o for o in cat_all() if o == p or any(q == p for q in up(o))]
def up(o):
    while o.parent: o = o.parent; yield o
def look(yaw, pitch, roll=0): HEAD.rotation_euler = Euler((rad(pitch), rad(roll), rad(yaw)), "XYZ"); bpy.context.view_layer.update()
def eyes(): return [[round(q, 3) for q in np.array(H.seen(*(HEAD.matrix_world @ Vector((sx * .158, -.345, .035))))) - np.array(H.seen(X0, Y0, Z0))] for sx in (-1, 1)]
B = dict(all=(-1.3, .95, -1.0, 2.05), head=(-.56, .62, .86, 2.02), body=(-.74, .74, -.1, 1.6), arm=(-.62, .4, -.1, 1.6), tail=(-1.3, 0, -1.0, .42)); W = {"boxes": B, "at": H.seen(X0, Y0, Z0), "heads": []}
if WHAT == "look":
    T = tail(); look(0, 6); box2(*B["all"]); shot("look0", cat_all()); look(28, 18, 4); shot("look1", cat_all())
elif WHAT == "tail": # (only that one again)
    box2(*B["tail"]); T = tail(); shot("tail-000", T); q = os.path.join(H.OUT, "cat.json"); W = {**json.load(open(q)), "tail": W["tail"]}; json.dump(W, open(q, "w"))
else:
    YAW, PITCH = tuple(range(-36, 37, 6)), tuple(range(-12, 37, 8)); W['k'] = H.SCALE; W["yaw"], W["pitch"] = YAW, PITCH; n = 0; bpy.context.view_layer.update()
    W["middle"] = list(np.array(H.seen(*(CAT.matrix_world @ HC))) - np.array(H.seen(X0, Y0, Z0))); W["round"] = .355 * K
    def head_shot(name="head"):
        global n
        shot(f"head-{n:03}", under(HEAD)); W["heads"].append(eyes()); n += 1
    def mouth(a, tongue=0): JP.rotation_euler = (rad(a), 0, 0); T1.location = (0, -.10 * tongue, .012 * min(1, tongue * 4))
    box2(*B["head"])
    for p in PITCH:
        for y in YAW: look(y, p); head_shot()
    W["ear"] = [n, 6]
    for i in range(6): a = 24 * i / 5; look(0, 6); EARS[1].rotation_euler = (rad(a * .6), rad(a), 0); head_shot()
    EARS[1].rotation_euler = (0, 0, 0); W["yawn"] = [n, 12]
    for i in range(12): a = i / 11; look(0, 6 - 9 * a); mouth(52 * a); MO.scale = (1 - .1 * a, 1, 1 + 2.1 * a); MO.location = (0, -.23 + .02 * a, -.165 - .095 * a); [setattr(e, "rotation_euler", (rad(-16 * a), 0, 0)) for e in EARS]; head_shot()
    MO.scale = (1, 1, 1); MO.location = (0, -.23, -.165); [setattr(e, "rotation_euler", (0, 0, 0)) for e in EARS]; W["bow"] = [n, 9]
    for i in range(9): a = i / 8; look(-14 * a, 6 + 22 * a, -5 * a); mouth(4 * a, .25 * a); head_shot() # down to its paw
    W["lick"] = [n, 7]
    for i in range(7): a = i / 6; look(-14, 28 - 10 * a, -5); mouth(4 + 6 * a, .25 + .75 * math.sin(a * math.pi * .75)); head_shot() # and up along it
    mouth(0); look(0, 6); box2(*B["body"]); shot("body-000", [BODY, BF]); [setattr(o, "hide_render", True) for o in ARM]; shot("body-001", [BODY, BF]); [setattr(o, "hide_render", False) for o in ARM]; box2(*B["arm"])
    BODY.is_holdout = BF.is_holdout = True; shot("arm-000", ARM + [BODY, BF])  # (what of the leg is inside the body stays unseen)
    W["arm"] = [0, 25]; W["wash"] = [24, 6]
    for i in range(1, 30):
        u = min(1, i / 24); w = max(0, (i - 24) / 5); u -= .07 * w
        [bpy.data.objects.remove(o) for o in ARM]; m = lambda a, b: tuple(a[i] + (b[i] - a[i]) * u for i in range(3)); ARM = arm((m((-.17, -.16, .98), (-.19, -.20, .98)), m((-.16, -.32, .52), (-.30, -.50, .86)), m((-.145, -.37, .12), (-.10, -.70, 1.34 + .06 * w)))); [setattr(o, "parent", CAT) for o in ARM]; shot(f"arm-{i:03}", ARM + [BODY, BF])
    BODY.is_holdout = BF.is_holdout = False; box2(*B["tail"]); T = tail(); shot("tail-000", T)
    if PART[0] == 0: json.dump(W, open(os.path.join(H.OUT, "cat.json"), "w"))
print("CAT", H.seen(X0, Y0, Z0))
