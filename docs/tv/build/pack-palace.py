"""Turns palace.py's renders into what the page loads: blender -b --factory-startup -P docs/tv/build/pack-palace.py -- IN OUT
Lights are kept as (light / 4) ^ (1 / 2.2). The patches are grey, three to a picture, in one sheet of 4 x 3."""
import sys, glob, os, shutil, numpy as np, OpenImageIO as oiio
A, B = sys.argv[sys.argv.index("--") + 1:][:2]; R = 4.0; os.makedirs(B, exist_ok=True)
def read(p): return np.nan_to_num(oiio.ImageBuf(p).get_pixels(oiio.FLOAT)[..., :3]).clip(0, None)
def save(p, a, q=None):
    h, w, _ = a.shape; sp = oiio.ImageSpec(w, h, 3, oiio.UINT8)
    if q: sp.attribute("Compression", f"webp:{q}")
    o = oiio.ImageOutput.create(p); assert o and o.open(p, sp), oiio.geterror(); assert o.write_image(np.ascontiguousarray(a)), o.geterror(); o.close()
enc = lambda a: ((a / R).clip(0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)
for p in glob.glob(os.path.join(A, "*.exr")):
    n = os.path.basename(p)[:-4]
    if n.startswith("patch"): continue
    if n.startswith("curtain"): t = read(p) * 1.1; t = (t * (2.51 * t + .03)) / (t * (2.43 * t + .59) + .14); save(os.path.join(B, f"palace-{n}.webp"), (t.clip(0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8), 90); continue   # shown as it is
    save(os.path.join(B, f"palace-{n}.webp"), enc(read(p)), 90 if n in ("room", "screen") else 84)
ps = sorted(glob.glob(os.path.join(A, "patch-*.exr")))
if ps:
    L = [read(p) @ np.array([.3, .5, .2], np.float32) for p in ps]; h, w = L[0].shape; sheet = np.zeros((h * 3, w * 4, 3), np.float32)
    for i, a in enumerate(L): t = i // 3; sheet[t // 4 * h:(t // 4 + 1) * h, t % 4 * w:(t % 4 + 1) * w, i % 3] = a
    save(os.path.join(B, "palace-patches.webp"), enc(sheet * 4), 88); print("patches", w, h)
shutil.copy(os.path.join(A, "palace.json"), os.path.join(B, "palace.json"))
for p in sorted(glob.glob(os.path.join(B, "palace*"))): print(os.path.basename(p), os.path.getsize(p) // 1024, "KB")
