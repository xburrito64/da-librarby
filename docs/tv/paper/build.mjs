// Puts Paper's TVs together in one file: node docs/tv/paper/build.mjs OUT.html
// The page itself (channels, guide, menu, diary...) is Neon's (docs/tv/neon/page.html); this swaps the clothes and the TVs.
import { existsSync, readFileSync as rf, writeFileSync } from "node:fs";
const read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64"); let h = read("docs/tv/neon/page.html");
const put = (k, v) => { if (h.split(k).length !== 2) throw new Error(h.split(k).length - 1 + "x " + k); h = h.replace(k, () => v); }, cut = (a, b, v) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); h = h.slice(0, i) + v + h.slice(j); };
const face = (f, p, m = "") => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/" + p + ".woff2")})}\n`, V = "@fontsource-variable/", F = "@fontsource/", W = "font-weight:100 900;", I = "font-style:italic;";
put('data-theme="neon"', 'data-theme="paper"'); put("<title>Da Librarby TV: Neon</title>", "<title>Da Librarby TV: Paper</title>");
put("/*FONTS*/", face("Chakra", V + "inter/files/inter-latin-wght-normal", W) + face("Mono", V + "inter/files/inter-latin-wght-normal", W) + face("Show", V + "fraunces/files/fraunces-latin-opsz-normal", W) + face("Show", V + "fraunces/files/fraunces-latin-opsz-italic", W + I)
  + face("Play", V + "playfair-display/files/playfair-display-latin-wght-normal", "font-weight:400 900;") + face("Play", V + "playfair-display/files/playfair-display-latin-wght-italic", "font-weight:400 900;" + I)
  + face("Std", F + "old-standard-tt/files/old-standard-tt-latin-400-normal", "font-weight:400;") + face("Std", F + "old-standard-tt/files/old-standard-tt-latin-700-normal", "font-weight:700;") + face("Std", F + "old-standard-tt/files/old-standard-tt-latin-400-italic", "font-weight:400;" + I)
  + face("Frak", F + "unifrakturmaguntia/files/unifrakturmaguntia-latin-400-normal") + face("Hand", F + "gochi-hand/files/gochi-hand-latin-400-normal") + `@font-face{font-family:Hand;unicode-range:U+35;src:url(data:font/woff;base64,${b64("docs/tv/art/paper/hand5.woff")})}\n`);
put("</style>", read("docs/tv/paper/skin.css") + "</style>"); cut('<div id="home">', '<div id="cap">', read("docs/tv/paper/home.html").trim());
put('id="fx" width="640" height="360"', 'id="fx" width="1280" height="720"'); put("pc.scale(2,2);", "pc.scale(2,2);fx.scale(2,2);"); put('["lines","With scanlines"]', '["lines","In print dots"]'); put('<span>On tonight</span>', '<span>What\'s on</span>');
const tvs = ["front", "doodle", "popup", "fold"].filter((f) => existsSync(`docs/tv/paper/${f}.js`));
cut("Object.assign(opt,{auto", "\n", 'Object.assign(opt,{auto:"no",zaps:{front:"spin",doodle:"rub",popup:"page",fold:"crane"},look:"real",sun:"clock",worm:"eats",pen:"blue",friend:"busy",world:"channel",hour:"clock",paper:"white",wind:"some",small:"off",day:"clock"});');
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LIGHT*/", "window.HOMEBOX=(w,h)=>{const s=w<900,H2=Math.min(h*.6,(s?w-32:w*.64-56)*9/16),W2=H2*16/9;return[w-W2-(s?16:56),148,W2,H2]};document.fonts.forEach?.(f=>f.load());");
put("/*TVS*/", read("docs/tv/velvet/ink.js") + tvs.map((f) => read(`docs/tv/paper/${f}.js`)).join("\n")); put("Promise.all(TVS.map(l=>l.build?.()))", "Promise.all([...document.fonts].map(f=>f.load())).then(()=>Promise.all(TVS.map(l=>l.build?.())))");
put("/*THUMBS*/{}", `{${tvs.filter((f) => existsSync(`docs/tv/art/paper/thumb-${f}.webp`)).map((f) => `${f}:"data:image/webp;base64,${b64(`docs/tv/art/paper/thumb-${f}.webp`)}"`).join(",")}}`);
writeFileSync(process.argv[2], h); console.log(Math.round(h.length / 1024), "KB");
