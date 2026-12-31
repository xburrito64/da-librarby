"""hollow-cat.py's many pictures onto two sheets (the room's light, and what the candles add): python pack-cat.py IN OUT   (needs Pillow)"""
import sys, os, json, glob, math
from PIL import Image
A, B = sys.argv[1:3]; W = json.load(open(f"{A}/cat.json")); names = sorted(os.path.basename(p)[4:-9] for p in glob.glob(f"{A}/cat-*-room.png") if "look" not in p); T = {}; WIDE = 2400; x = y = row = 0
for n in sorted(names, key=lambda n: (-Image.open(f"{A}/cat-{n}-room.png").height, n)):
    w, h = Image.open(f"{A}/cat-{n}-room.png").size
    if x + w > WIDE: x, y, row = 0, y + row + 2, 0
    T[n] = [x, y, w, h]; x += w + 2; row = max(row, h)
for k in ("room", "candle"):
    s = Image.new("RGBA", (WIDE, y + row))
    for n, (a, b, w, h) in T.items(): s.paste(Image.open(f"{A}/cat-{n}-{k}.png").convert("RGBA"), (a, b))
    s.save(f"{B}/hollow-cat-{k}.webp", quality=86, method=6); print(k, s.size, os.path.getsize(f"{B}/hollow-cat-{k}.webp") // 1024, "KB")
W["tiles"] = T; json.dump(W, open(f"{B}/hollow-cat.json", "w"), separators=(",", ":"))
