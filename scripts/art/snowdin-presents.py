# Draws the three presents of "What shall we watch?" in Snowdin: each stands in the snow, stirs, and bursts
# open in light; what's left is the cover, standing in the snow. In the third a dog looks out first.
# Three rows (one per present) of frames, played by theme/snowdin/styles/tonight.css.
#   python scripts/art/snowdin-presents.py src/theme/snowdin/art/presents.png        (needs Pillow)
import math, random, sys
from PIL import Image

W, H, FRAMES = 72, 108, 28
CX, BASE = 36, 95  # where the box stands
BW, BH, LW, LH = 50, 40, 56, 11  # the box, its lid
MOUTH = BASE - BH
dither = lambda x, y: [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y % 4][x % 4] / 16
LOOKS = [  # paper (light, middle, dark), pattern, ribbon (light, middle, dark)
    dict(p=[(255, 92, 92), (214, 44, 52), (150, 22, 44)], r=[(255, 246, 170), (255, 204, 64), (206, 134, 30)], pattern="dots"),
    dict(p=[(112, 214, 176), (44, 158, 134), (22, 104, 104)], r=[(255, 255, 255), (226, 236, 250), (160, 186, 222)], pattern="stripes"),
    dict(p=[(176, 140, 255), (124, 88, 214), (78, 52, 156)], r=[(255, 190, 220), (255, 124, 176), (196, 66, 124)], pattern="stars"),
]
SNOW, SNOW2, SNOW3 = (255, 255, 255), (216, 232, 250), (160, 190, 230)
SKY = [(22, 24, 58), (30, 36, 82), (42, 54, 112), (60, 80, 146)]
LIGHT = [(255, 255, 255), (255, 250, 214), (255, 232, 140), (255, 196, 92)]
# Frame by frame: how the box leans, how squashed it is, how far up the lid is (None: gone), how much light.
LEAN = [0, -1, 1, -2, 2, -2, 0, 0] + [0] * 20
SQUASH = [0, 0, 0, 0, 0, 0, 3, -2, -1] + [0] * 19
LID = [0, 0, 0, 0, 0, 0, 0, 3, 9, 19, 33, 50, 70] + [None] * 15
GLOW = [0] * 7 + [0.06, 0.16, 0.26, 0.36, 0.48, 0.6, 0.74, 0.9, 1.1, 1.3] + [1.4] * 11
CLEAR = 17  # from here on the light goes, and the cover's there

random.seed(5)
stars = [(random.randrange(W), random.randrange(46), random.choice([0, 0, 1])) for _ in range(26)]
sparks = [(random.uniform(0, 2 * math.pi), random.uniform(0.5, 1), random.choice([0, 1, 2])) for _ in range(34)]
hills = lambda x: round(70 + 3 * math.sin(x * 0.12 + 2) + 2 * math.sin(x * 0.3))
trees = [(6, 20, 9), (16, 27, 6), (58, 26, 7), (67, 19, 10), (49, 31, 5)]  # x, top's distance above the hills, half width


def ground(x, f):
    """The snow the present stands in; what's left at the end is a low sill."""
    tall = 13 + 2.2 * math.sin(x * 0.16) + 1.2 * math.sin(x * 0.45 + 1)
    low = 5 + 1.8 * math.sin(x * 0.13 + 1) + max(0, (abs(x - CX) - 20) / 3.2)
    t = min(1, max(0, (f - CLEAR) / 7))
    return H - round(tall + (low - tall) * t)


DOG = [  # looking out over the edge
    "...XX..........XX...",
    "..XWWX........XWWX..",
    "..XWWWX......XWWWX..",
    "..XWWWWXXXXXXWWWWX..",
    ".XWWWWWWWWWWWWWWWWX.",
    ".XWWWWWWWWWWWWWWWWX.",
    ".XWWWXXWWWWWWXXWWWX.",
    ".XWWWXXWWWWWWXXWWWX.",
    ".XWWWWWWXXXXWWWWWWX.",
    ".XWWWWWWWXXWWWWWWWX.",
    ".XWWWWWXWXXWXWWWWWX.",
    "..XWWWWWXWWXWWWWWX..",
    "..XSWWWWWPPWWWWWSX..",
    "...XSSWWWPPWWWSSX...",
]
DOG_UP = {9: 6, 10: 11, 11: 14, 12: 14, 13: 14, 14: 14, 15: 13}


def paper(look, u, v, w, side):
    """The wrapping at (u, v) of a face w wide."""
    light, mid, dark = look["p"]
    c = mid
    if look["pattern"] == "dots" and (u % 10, v % 10) in [(2, 2), (3, 2), (2, 3), (3, 3), (7, 7), (8, 7), (7, 8), (8, 8)]:
        c = light
    if look["pattern"] == "stripes" and (u + v) % 9 < 3:
        c = light
    if look["pattern"] == "stars" and (u % 12, v % 12) in [(3, 2), (2, 3), (3, 3), (4, 3), (3, 4), (9, 8), (8, 9), (9, 9), (10, 9), (9, 10)]:
        c = light
    if u >= w - 5 or (u >= w - 9 and dither(u, v) > 0.5) or side:
        c = dark if c == mid else mid
    if u < 2:
        c = light
    return c


def frame(row, f):
    look = LOOKS[row]
    im = Image.new("RGBA", (W, H))
    px = im.load()

    def put(x, y, c):
        if 0 <= x < W and 0 <= y < H:
            px[x, y] = tuple(c) + (255,) if len(c) == 3 else c

    # The night behind it.
    for y in range(H):
        for x in range(W):
            level = y / 74 * 3 + (dither(x, y) - 0.5) * 0.9
            put(x, y, SKY[max(0, min(3, int(level)))])
    for x, y, big in stars:
        put(x, y, (255, 255, 255) if big else (150, 170, 220))
    for x in range(W):
        for y in range(hills(x), H):
            put(x, y, (96, 122, 186) if y < hills(x) + 2 else (76, 98, 164))
    for tx, up, half in trees:
        top = hills(tx) - up
        for y in range(top, hills(tx) + 3):
            step = (y - top) % 7 / 7 * 0.5 + (y - top) / up * 0.62
            for x in range(round(tx - half * step), round(tx + half * step) + 1):
                put(x, y, SNOW3 if (y - top) % 7 < 2 and x <= tx else (24, 40, 78))

    lean, squash, lid, glow = LEAN[f], SQUASH[f], LID[f], GLOW[f]
    top = MOUTH + squash
    shift = lambda y: round(lean * (BASE - y) / BH)

    # The light: a beam out of the box, wider and brighter.
    if glow:
        for y in range(top):
            reach = BW / 2 - 2 + (top - y) * (0.25 + glow * 0.8)
            high = glow * 1.25 - (top - y) / 100
            for x in range(W):
                d = abs(x - CX) / reach
                b = (1.05 - d) * 1.1 * min(1, high * 1.8)
                if b > dither(x, y) * 0.9 and high > 0:
                    put(x, y, LIGHT[0 if b > 0.95 else 1 if b > 0.7 else 2 if b > 0.4 else 3])

    up = DOG_UP.get(f) if row == 2 else None
    if up:
        for j, line in enumerate(DOG):
            for i, ch in enumerate(line):
                y = top - up + j
                if ch != "." and y < top + 2:
                    put(CX - 10 + i, y, {"X": (30, 26, 44), "W": SNOW, "S": SNOW2, "P": (255, 140, 160)}[ch])

    # The box and its ribbon.
    for y in range(top, BASE + 3):
        for u in range(BW):
            x = CX - BW // 2 + u + shift(y)
            c = paper(look, u, y - MOUTH + 1, BW, False)
            if abs(u - BW // 2 + 0.5) < 4.5:
                c = look["r"][0 if u < BW // 2 - 3 else 2 if u > BW // 2 + 2 else 1]
            if y < top + 3 and lid is not None and lid < 4:
                c = tuple(round(v * 0.55) for v in c)
            put(x, y, c)
        put(CX - BW // 2 - 1 + shift(y), y, (26, 18, 44))
        put(CX + BW // 2 + shift(y), y, (26, 18, 44))

    # The lid with its bow, and some snow on it that comes off as it stirs.
    if lid is not None:
        ly = top - LH + 4 - lid
        tilt = 0 if lid < 4 else lid / 9
        slide = 0 if lid < 9 else round(lid * 0.12) * (1 if row != 1 else -1)
        for u in range(-1, LW + 1):
            x = CX - LW // 2 + u + shift(ly) + slide
            dy = round((u - LW / 2) / LW * tilt * (1 if row != 1 else -1))
            for v in range(-1, LH + 1):
                edge = u in (-1, LW) or v in (-1, LH)
                c = (26, 18, 44) if edge else paper(look, u, v + 3, LW, False)
                if not edge and abs(u - LW // 2 + 0.5) < 4.5:
                    c = look["r"][0 if u < LW // 2 - 3 else 2 if u > LW // 2 + 2 else 1]
                put(x, ly + v + dy, c)
            pile = round(3.2 + 1.3 * math.sin(u * 0.4) - abs(u - LW / 2) / 14 - (f * 0.35 if f < 7 else 2.2))
            for k in range(max(0, pile)):
                if abs(u - LW // 2) > 11:
                    put(x, ly - 1 - k + dy, SNOW if k else SNOW2)
        bx, by = CX + shift(ly) + slide, ly - 1
        for side in (-1, 1):
            for i in range(12):
                size = [3, 4, 5, 6, 6, 7, 7, 7, 6, 5, 4, 2][i]
                for k in range(size):
                    y = by - 2 - k - round(3 * math.sin(i / 11 * math.pi * 0.8))
                    hole = 4 <= i <= 8 and 2 <= k <= 3
                    put(bx + side * (i + 2) - (side < 0), y, look["r"][2] if hole or k == 0 else look["r"][0 if k == size - 1 else 1])
        for i in range(-2, 2):
            for k in range(5):
                put(bx + i, by - 2 - k, look["r"][0 if i < 0 else 1])

    # Bits of paper and light flying.
    if 7 <= f < CLEAR + 7:
        t = (f - 7) / 14
        for i, (a, r, kind) in enumerate(sparks):
            x = CX + math.cos(a) * r * 62 * t
            y = top - 6 - abs(math.sin(a)) * r * 74 * t + 46 * t * t
            put(round(x), round(y), [LIGHT[1], look["r"][1], look["p"][0]][kind])
            if i % 3 == 0:
                put(round(x) + 1, round(y), [LIGHT[0], look["r"][0], look["p"][0]][kind])

    # All light; then it goes, from the middle outwards, and the cover's there.
    if f >= CLEAR - 3:
        fill = (f - (CLEAR - 3)) / 3
        for y in range(H):
            for x in range(W):
                far = math.hypot((x - CX) / 40, (y - 50) / 62)
                if fill * 1.7 > far + dither(x, y) * 0.5:
                    put(x, y, LIGHT[0 if fill * 1.7 > far + 0.55 else 1])
    if f >= CLEAR:
        gone = (f - CLEAR + 1) / (FRAMES - CLEAR - 1)
        for y in range(H):
            for x in range(W):
                far = math.hypot((x - CX) / 40, (y - 50) / 62)
                edge = gone * 2.1 - far - dither(x, y) * 0.35
                if edge > 0:
                    px[x, y] = (0, 0, 0, 0)
                elif edge > -0.22:
                    put(x, y, LIGHT[2])

    # The snow in front.
    for x in range(W):
        g = ground(x, f)
        for y in range(g, H):
            put(x, y, SNOW if y < g + 3 else SNOW2 if y < g + 6 or dither(x, y) > (y - g) / 16 else SNOW3)
    return im


sheet = Image.new("RGBA", (W * FRAMES, H * 3))
for row in range(3):
    for f in range(FRAMES):
        sheet.paste(frame(row, f), (W * f, H * row))
sheet.quantize(120, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(sys.argv[1], optimize=True)
