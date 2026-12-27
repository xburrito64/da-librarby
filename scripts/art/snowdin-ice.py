# Draws Snowdin's spoiler veil: a picture frozen in ice, with a heart in the middle that beats until the ice
# breaks. One strip of frames, played by theme/snowdin/styles/veil.css.
#   python scripts/art/snowdin-ice.py src/theme/snowdin/art/ice.png        (needs Pillow)
import math, random, sys
from PIL import Image

W, H, FRAMES, BREAK = 80, 45, 22, 8  # BREAK: the frame in which it shatters
random.seed(12)
CX, CY = 40, 21
HEART = [".XX...XX.", "XXXX.XXXX", "XXXXXXXXX", "XXXXXXXXX", ".XXXXXXX.", "..XXXXX..", "...XXX...", "....X...."]

# The pieces it breaks into: small near the heart, bigger outside.
seeds = []
for ring, (r, n) in enumerate([(7, 5), (19, 8), (36, 11)]):
    for i in range(n):
        a = 2 * math.pi * (i + 0.5 * (ring % 2) + random.uniform(-0.22, 0.22)) / n
        seeds.append((CX + math.cos(a) * r * 1.25, CY + math.sin(a) * r * 0.8))
piece = [[min(range(len(seeds)), key=lambda k: (x - seeds[k][0]) ** 2 + ((y - seeds[k][1]) * 1.15) ** 2) for x in range(W)] for y in range(H)]
crack = [[(x + 1 < W and piece[y][x] != piece[y][x + 1]) or (y + 1 < H and piece[y][x] != piece[y + 1][x]) for x in range(W)] for y in range(H)]
far = lambda x, y: math.hypot((x - CX) / 1.25, (y - CY) / 0.8)

# The snow lying on the sill, and hanging over the top.
sill = [round(5 + 2.2 * math.sin(x * 0.11 + 1) + 1.3 * math.sin(x * 0.31) + 3.2 * max(0, (abs(x - CX) - 22) / 18)) for x in range(W)]
roof = [round(2.4 + 1.1 * math.sin(x * 0.23 + 2) + 0.8 * math.sin(x * 0.57)) for x in range(W)]
for x, n in [(6, 9), (7, 6), (15, 6), (27, 5), (55, 6), (64, 8), (65, 5), (74, 10), (75, 7), (73, 5)]:
    roof[x] = max(roof[x], n)

mix = lambda a, b, t: tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
dither = lambda x, y: [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y % 4][x % 4] / 16
shade = [random.choice([-1, -1, 0, 0, 0, 1]) for _ in seeds]
SNOW, SNOW2, SNOW3 = (255, 255, 255), (216, 232, 250), (168, 200, 236)


def ice(x, y):
    """The clear ice itself: see-through, so the picture's colours glow in it."""
    level = (x * 0.35 + y) / 72 + (dither(x, y) - 0.5) * 0.22
    c = [(150, 205, 246), (112, 172, 228), (78, 134, 204), (56, 102, 176)][max(0, min(3, int(level * 4)))]
    c = mix(c, (255, 255, 255) if shade[piece[y][x]] > 0 else (30, 60, 130), 0.16 * abs(shade[piece[y][x]]))
    a = 0.66
    band = (x + y * 1.0) % 200
    if 20 <= band < 25 or 28 <= band < 30 or 78 <= band < 80:  # light on it
        c, a = mix(c, (255, 255, 255), 0.6), 0.85
    edge = min(x, W - 1 - x, y * 1.2, (H - 1 - y) * 1.2)
    if edge < 9 and dither(x, y) > edge / 9 + 0.12:  # frost creeping in from the edge
        c, a = mix(c, (236, 247, 255), 0.72), 0.94
    return c + (round(a * 255),)


def snow(x, y):
    top = H - sill[x]
    if y >= top:
        return SNOW if y - top < 2 else SNOW2 if y - top < 4 or dither(x, y) > 0.5 else SNOW3
    if y < roof[x]:
        return SNOW3 if y == roof[x] - 1 else SNOW2 if y == roof[x] - 2 and dither(x, y) > 0.4 else SNOW
    return None


def heart(put, state, dx=0, dy=0):
    if state is None:
        return
    fill, light, rim = {"cold": ((126, 158, 204), (176, 204, 236), (44, 78, 140)), "warm": ((214, 74, 96), (255, 170, 180), (60, 40, 90)), "red": ((255, 0, 0), (255, 140, 140), (70, 0, 20))}[state[0]]
    rows = HEART
    if state[1]:  # the beat: one dot bigger all round
        big = [[False] * 13 for _ in range(12)]
        for j, r in enumerate(HEART):
            for i, ch in enumerate(r):
                if ch == "X":
                    for oy in (0, 1, 2):
                        for ox in (0, 1, 2):
                            if (ox == 1) or (oy == 1):
                                big[j + oy][i + ox] = True
        rows = ["".join("X" if v else "." for v in r) for r in big]
    h, w = len(rows), len(rows[0])
    on = lambda i, j: 0 <= j < h and 0 <= i < w and rows[j][i] == "X"
    x0, y0 = CX - (11 if state[1] else 9) // 2 + dx, CY - (10 if state[1] else 8) // 2 + dy
    for j in range(-1, h + 1):
        for i in range(-1, w + 1):
            if on(i, j):
                put(x0 + i, y0 + j, (light if (i, j) in ((2, 1), (1, 2), (2, 2)) else fill) + (255,))
            elif any(on(i + a, j + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                put(x0 + i, y0 + j, rim + (255,))


# How far the cracks have come, and the heart, before it breaks.
BEFORE = [(0, ("cold", 0)), (0, ("warm", 1)), (0, ("warm", 0)), (9, ("red", 1)), (9, ("red", 0)), (20, ("red", 1)), (23, ("red", 0)), (99, ("red", 1))]
push = []
for sx, sy in seeds:
    d = max(3, math.hypot(sx - CX, sy - CY))
    push.append(((sx - CX) / d * random.uniform(2.0, 3.4), (sy - CY) / d * 1.7 - random.uniform(0.6, 1.9), max(0, d / 26 - 0.35)))
bits = [(random.uniform(0, 2 * math.pi), random.uniform(1.6, 5.2), random.choice([SNOW, SNOW2, (150, 205, 246)])) for _ in range(46)]
flakes = [(x, y, random.uniform(0.2, 1.6), random.uniform(-0.5, 0.5), random.randint(0, 3)) for y in range(H) for x in range(W) if snow(x, y)]

frames = []
for f in range(FRAMES):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = im.load()

    def put(x, y, c):
        if 0 <= x < W and 0 <= y < H:
            px[x, y] = c

    if f < BREAK:
        reach, h = BEFORE[f]
        shiver = [0, 0, 0, 1, 0, -1, 0, 1][f]
        for y in range(H):
            for x in range(W):
                c = ice(x, y)
                if crack[y][x] and far(x, y) < reach + 2.5 * math.sin(math.atan2(y - CY, x - CX) * 5):
                    c = (240, 250, 255, 255)
                elif y and crack[y - 1][x] and far(x, y - 1) < reach - 2:
                    c = mix(c, (24, 48, 110), 0.5) + (240,)
                put(x, y, c)
        for x, y, *_ in flakes:
            put(x + (shiver if y < H - 12 else 0), y, snow(x, y) + (255,))
        heart(put, h)
    else:
        t = f - BREAK + 1
        # The pieces fly off and fall, the near ones first.
        for y in range(H):
            for x in range(W):
                k = piece[y][x]
                vx, vy, wait = push[k]
                s = max(0, t - wait * 2.2)
                nx, ny = round(x + vx * s), round(y + vy * s + 0.66 * s * s)
                gone = s > 7 and dither(x, y) < (s - 7) / 5
                if not gone:
                    put(nx, ny, (240, 250, 255, 255) if crack[y][x] and s > 0 else ice(x, y)[:3] + (225 if s > 0 else 255,))
        # The snow comes loose and trickles down.
        for x, y, v, drift, wait in flakes:
            s = max(0, t - 1 - wait * 0.7)
            nx, ny = round(x + drift * s), round(y + v * s + 0.24 * s * s)
            if (s < 4 or (x * 7 + y * 3) % 11 > s - 4) and (y > H - 12 or s < 12):
                put(nx, ny, snow(x, y) + (255,))
        for a, v, c in bits:
            r = v * t * (1 - t * 0.028)
            if t < 9 and not (t > 5 and (t + round(v * 9)) % 2):
                put(round(CX + math.cos(a) * r * 1.3), round(CY + math.sin(a) * r * 0.8 + 0.1 * t * t), c + (255,))
        # The heart is free: it hops, flickers, and leaves the picture alone.
        if t <= 5 or t in (7, 9):
            heart(put, ("red", t == 1), 0, [0, -2, -3, -3, -2, 0, -1, 0, 0, 0][t - 1])
    if f == FRAMES - 1:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    frames.append(im)

strip = Image.new("RGBA", (W * FRAMES, H))
for i, im in enumerate(frames):
    strip.paste(im, (i * W, 0))
strip.save(sys.argv[1], optimize=True)
print(len(frames), "frames")
