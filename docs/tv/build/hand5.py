"""A 5 for Paper's handwriting: the font's own 5 can't be told from its S. Drawn here, by hand, as a pen line.
python docs/tv/build/hand5.py  ->  docs/tv/art/paper/hand5.woff (one letter; build.mjs lays it over the font)"""
import math
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
U, UP, DOWN, WIDE = 2048, 1579, -835, 1060                      # Gochi Hand's own measures, and its 6 (74..1036 by -43..971)
H = 960; r = H * .082                                          # half the pen's width
k = lambda x, y: (x * H * 1.42, y * H)
def curve(ps, n=9):
    out = []; P = [ps[0]] + ps + [ps[-1]]
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(n):
            t = j / n; out.append(tuple(.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3) for q in (0, 1)))
    return out + [ps[-1]]
lines = [curve([k(.60, .955), k(.40, .93), k(.17, .925)]), [k(.17, .925), k(.155, .74), k(.13, .555)], curve([k(.13, .555), k(.27, .60), k(.43, .58), k(.575, .45), k(.585, .27), k(.47, .11), k(.29, .05), k(.10, .12)])]
pen = TTGlyphPen(None)
def poly(p):
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) > 0: p = p[::-1]
    pen.moveTo(tuple(map(round, p[0]))); [pen.lineTo(tuple(map(round, q))) for q in p[1:]]; pen.closePath()
for L in lines:
    for a in L: poly([(a[0] + math.cos(i / 14 * math.tau) * r, a[1] + math.sin(i / 14 * math.tau) * r) for i in range(14)])
    for a, b in zip(L, L[1:]):
        d = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; n = (-(b[1] - a[1]) / d * r, (b[0] - a[0]) / d * r)
        poly([(a[0] + n[0], a[1] + n[1]), (b[0] + n[0], b[1] + n[1]), (b[0] - n[0], b[1] - n[1]), (a[0] - n[0], a[1] - n[1])])
F = FontBuilder(U, isTTF=True); F.setupGlyphOrder([".notdef", "five"]); F.setupCharacterMap({ord("5"): "five"})
F.setupGlyf({".notdef": TTGlyphPen(None).glyph(), "five": pen.glyph()}); F.setupHorizontalMetrics({".notdef": (WIDE, 0), "five": (WIDE, round(.1 * H * 1.42 - r))})
F.setupHorizontalHeader(ascent=UP, descent=DOWN); F.setupNameTable({"familyName": "Librarby Five", "styleName": "Regular"}); F.setupOS2(sTypoAscender=UP, sTypoDescender=DOWN, usWinAscent=UP, usWinDescent=-DOWN); F.setupPost()
F.font.flavor = "woff"; F.save("docs/tv/art/paper/hand5.woff")
