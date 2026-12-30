"""Turns bunny.py's renders into what the page loads: blender -b --factory-startup -P docs/tv/build/pack-bunny.py -- IN OUT
Every part becomes one sheet of tiles: per frame the five lights (key, low, sky, tv, lamp), then how solid it is (or how near).
Light is kept as (light / 2.5) ^ (1 / 2.2). Shade sheets say how much darker it gets when the ears and the audience are there."""
import sys, glob, os, json, numpy as np, OpenImageIO as oiio
A, B = sys.argv[sys.argv.index("--") + 1:][:2]; Q = float(sys.argv[sys.argv.index("--") + 3]) if len(sys.argv) > sys.argv.index("--") + 3 else 1; TOP = 2.5; L = ["key", "low", "sky", "tv", "lamp"]; os.makedirs(B, exist_ok=True); F = np.float32
def read(n, need=True):
    p = os.path.join(A, n + ".exr")
    if not os.path.exists(p): return None
    a = np.nan_to_num(oiio.ImageBuf(p).get_pixels(oiio.FLOAT)).astype(F)
    if a.shape[2] == 3: a = np.concatenate([a, np.ones((*a.shape[:2], 1), F)], 2)
    return a.clip(0, None)
def save(n, a, q):
    h, w, c = a.shape; sp = oiio.ImageSpec(w, h, c, oiio.UINT8); sp.attribute("Compression", f"webp:{q}"); p = os.path.join(B, f"bunny-{n}.webp"); o = oiio.ImageOutput.create(p); assert o and o.open(p, sp), oiio.geterror(); assert o.write_image(np.ascontiguousarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))), o.geterror(); o.close(); print(n, w, h, os.path.getsize(p) // 1024, "KB")
def half(a):
    h, w = a.shape[:2]; a = np.pad(a, ((0, h % 2), (0, w % 2), (0, 0)), mode="edge"); return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
def twice(a, h, w): return np.repeat(np.repeat(a, 2, 0), 2, 1)[:h, :w]
def fill(c, a):
    """Colour carried on past the edge (c is already multiplied by a), so that nothing dark shines in from outside."""
    if min(a.shape[:2]) < 3: return c / np.maximum(a, 1e-4)
    ck, ak = np.where(a > .02, c, 0), np.where(a > .02, a, 0).clip(0, 1); up = twice(fill(half(ck), half(ak)), *a.shape[:2]); return ck + (1 - ak) * up
def small(a, k):
    if k == 1: return a
    h, w = a.shape[:2]; H, W = max(2, round(h * k)), max(2, round(w * k)); b = oiio.ImageBuf(oiio.ImageSpec(w, h, a.shape[2], oiio.FLOAT)); b.set_pixels(oiio.ROI(0, w, 0, h, 0, 1, 0, a.shape[2]), np.ascontiguousarray(a)); return oiio.ImageBufAlgo.resize(b, "lanczos3", 0, oiio.ROI(0, W, 0, H, 0, 1, 0, a.shape[2])).get_pixels(oiio.FLOAT).clip(0, None)
enc = lambda a: (a / TOP).clip(0, 1) ** (1 / 2.2)
info = {"top": TOP, "crop": json.load(open(os.path.join(A, "note-crop.json"))), "sheet": {}}
for p in glob.glob(os.path.join(A, "note-*.json")):
    k = os.path.basename(p)[5:-5]
    if k != "crop": info[k] = json.load(open(p))
def sheet(n, frames, cols, q, k=1, last=None):
    T = []
    for f in frames:
        im = [read(f"{f}-{g}") for g in L]; one = next(i for i in im if i is not None); im = [np.zeros_like(one) if i is None else i for i in im]; a = one[..., 3:]; m = read(f + "-ear"); a2 = m[..., :1] if m is not None else a
        for i in im: T.append(small(enc(fill(i[..., :3], a)), k))
        T.append(small(np.repeat(a2 if last is None else last, 3, 2), k))
    h, w = T[0].shape[:2]; rows = -(-len(T) // cols); S = np.zeros((h * rows, w * cols, 3), F)
    for t, a in enumerate(T): S[t // cols * h:(t // cols + 1) * h, t % cols * w:(t % cols + 1) * w] = a[:h, :w]
    save(n, S, q); info["sheet"][n] = [cols, rows, len(frames)]
def blur(a, n):
    for _ in range(n): p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge"); p = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4; a = (p[:, :-2] + 2 * p[:, 1:-1] + p[:, 2:]) / 4
    return a
def deep(n, a, al):
    if al is not None:   # only well inside: at the rim the numbers jump
        e = al; 
        for _ in range(3): q = np.pad(e, ((1, 1), (1, 1), (0, 0))); e = np.minimum.reduce([q[1:-1, 1:-1], q[:-2, 1:-1], q[2:, 1:-1], q[1:-1, :-2], q[1:-1, 2:]])
        al = e
    t = a[..., :1]; al = (al > .5).astype(F) if al is not None else np.ones_like(t); t = blur(fill(t * al, al), 3 if al.min() < .5 else 0); lo, hi = float(t.min()), float(t.max()); info[n] = [lo * 20 - 16, hi * 20 - 16]; save(n, np.repeat((t - lo) / (hi - lo), 3, 2), 95)
def shade(n, z, o):
    T = []
    for g in L:
        x, y = read(f"{z}-{g}"), read(f"{o}-{g}"); a = np.minimum(x[..., 3:], y[..., 3:]); r = (y[..., :3] + .012) / (x[..., :3] + .012); r = fill(np.where(a > .9, r, 0) * a, np.where(a > .9, a, 0)); T.append((blur(r.clip(.5, 1.5), 1) / 1.5))
    h, w = T[0].shape[:2]; S = np.concatenate(T, 1); save(n, S, 90); info["sheet"][n] = [5, 1, 1]
def fr(n): return sorted({os.path.basename(p).rsplit("-", 1)[0] for p in glob.glob(os.path.join(A, n + "[0-9][0-9]-*.exr"))})
have = lambda n: glob.glob(os.path.join(A, n + "-key.exr"))
if have("plate"): sheet("plate", ["plate"], 3, 88); deep("plate-deep", read("plate-deep"), None); shade("plate-shade", "plate0", "plate1")
if have("body"): sheet("body", ["body"], 3, 92); d = read("body-deep"); deep("body-deep", d, d[..., 3:]); shade("body-shade", "body0", "body1")
for n in ("tum", "quilt"):
    if have(n): sheet(n, [n], 3, 82, .75 * Q if Q < 1 else .75)
if have("earl"): sheet("ears", ["earl", "earr"], 6, 92); sheet("feet", ["feetl", "feetr"], 6, 92); sheet("eyes", ["eyel", "eyer", "shutl", "shutr"], 6, 90); sheet("mouth", ["smile", "oh"], 6, 92); sheet("nose", ["nose"], 6, 90); sheet("bloom", ["bloom"], 6, 92); sheet("dango", ["dango0", "dango0l", "dango1", "dango2"], 6, 92)
if fr("bear"): sheet("bear", fr("bear"), 12, 90, .9)
if fr("chick"): sheet("chick", fr("chick"), 20, 91)
if fr("seal"): s = fr("seal"); sheet("seal", s[:11], 12, 90, .9); sheet("roll", s[11:], 23, 86, .5)
json.dump(info, open(os.path.join(B, "bunny.json"), "w"), separators=(",", ":")); print(sum(os.path.getsize(p) for p in glob.glob(os.path.join(B, "bunny*"))) // 1024, "KB")
