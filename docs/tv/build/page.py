"""Puts a TV's page together: python docs/tv/build/page.py hollow OUT.html (needs `npm install`)."""
import base64, json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); tv = os.path.dirname(here); repo = os.path.dirname(os.path.dirname(tv)); name, out = sys.argv[1:3]
read = lambda *p: open(os.path.join(*p), encoding="utf8").read().replace("\r\n", "\n")
data = lambda kind, *p: f"data:{kind};base64," + base64.b64encode(open(os.path.join(*p), "rb").read()).decode()
font = lambda fam, path, more="": f"@font-face{{font-family:{fam};{more}src:url({data('font/woff2', repo, 'node_modules', path)})}}\n"
s = read(tv, name + ".html")
s = s.replace("/*FONTS*/", font("Fell", "@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2") + font("Baloo", "@fontsource-variable/baloo-2/files/baloo-2-latin-wght-normal.woff2", "font-weight:400 800;"))
s = s.replace("/*SHOWS*/", read(tv, "shows.js")).replace("/*AT*/null", read(tv, "art", name + ".json"))
s = s.replace("</style>", "".join(f'{where} [data-l="{g}"]{{background-image:url({data("image/webp", tv, "art", f"{name}{kind}-{g}.webp")})}}\n' for where, kind in (("#lights", ""), ("#mini", "-mini")) for g in ("room", "candleL", "candleR", "fire", "screen")) + f':root{{--tv:url({data("image/webp", tv, "art", name + "-mini-mask.webp")})}}\n</style>', 1)
# The theme's own cat, as it is in the app.
scene = read(repo, "src/theme/hollow/scene.ts"); i = scene.index("function blackCat("); j = scene.index("\n}\n", i) + 3
js = re.sub(r"(\(|, )(\w+): (string|number)", r"\1\2", scene[i:j]).replace("(cx, r) =>", "(cx, r) =>")
css = read(repo, "src/theme/hollow/styles/scenes.css"); a = css.index("/* The black cat on the gate"); b = css.index("/* Off on a stroll"); k = css.index("@keyframes he-blink {")
s = s.replace("/*CATJS*/", 'const C={slime:"#9cff3a"};\n' + js).replace("/*CATCSS*/", css[a:b] + css[k:css.index("\n}\n", k) + 3] + ".he-cat-walk{display:none}")
open(out, "w", encoding="utf8", newline="\n").write(s); print(len(s) // 1024, "KB")
