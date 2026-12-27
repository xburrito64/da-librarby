"""Draws clear pixel numbers (and C, G, Z) to go with Pixelify Sans, whose 5 looks like an S and whose 2 is its Z:
python docs/tv/snowdin/make-numbers.py OUT.woff2 (needs fonttools and brotli)."""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
G = {"0": ".###. #...# #...# #...# #...# #...# .###.", "1": "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.", "2": ".###. #...# ....# ...#. ..#.. .#... #####",
     "3": ".###. #...# ....# ..##. ....# #...# .###.", "4": "...#. ..##. .#.#. #..#. ##### ...#. ...#.", "5": "##### #.... ####. ....# ....# #...# .###.",
     "6": "..##. .#... #.... ####. #...# #...# .###.", "7": "##### ....# ...#. ...#. ..#.. ..#.. ..#..", "8": ".###. #...# #...# .###. #...# #...# .###.",
     "9": ".###. #...# #...# .#### ....# ...#. .##..", "C": ".###. #...# #.... #.... #.... #...# .###.", "G": ".###. #...# #.... #.### #...# #...# .###.",
     "Z": "##### ....# ...#. ..#.. .#... #.... #####"}
U, X0, Y0, names = 91.9, 60, -12, {c: f"g{ord(c)}" for c in G}
def draw(rows):
    pen = TTGlyphPen(None)
    for y, row in enumerate(rows.split()):
        x = 0
        while x < 5:  # one box per run, a little taller so no hairline shows between rows
            if row[x] != "#": x += 1; continue
            e = x
            while e < 5 and row[e] == "#": e += 1
            l, r, b, t = (round(v) for v in (X0 + x * U - 5, X0 + e * U + 5, Y0 + (6 - y) * U - 5, Y0 + (7 - y) * U + 5))
            pen.moveTo((l, b)); pen.lineTo((l, t)); pen.lineTo((r, t)); pen.lineTo((r, b)); pen.closePath(); x = e
    return pen.glyph()
f = FontBuilder(1000, isTTF=True); order = [".notdef", *names.values()]
f.setupGlyphOrder(order); f.setupCharacterMap({ord(c): n for c, n in names.items()}); f.setupGlyf({".notdef": TTGlyphPen(None).glyph(), **{names[c]: draw(r) for c, r in G.items()}})
f.setupHorizontalMetrics({n: (586, 60) for n in order}); f.setupHorizontalHeader(ascent=920, descent=-280); f.setupNameTable({"familyName": "Librarby Numbers", "styleName": "Regular"}); f.setupOS2(sTypoAscender=920, sTypoDescender=-280); f.setupPost()
f.font.flavor = "woff2"; f.save(sys.argv[1])
