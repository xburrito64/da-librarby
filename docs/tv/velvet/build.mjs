// Puts Velvet's TVs together in one file: node docs/tv/velvet/build.mjs OUT.html
// The page itself (channels, guide, menu, diary...) is Neon's (docs/tv/neon/page.html); this swaps the clothes and the TVs.
import { existsSync, readFileSync as rf, writeFileSync } from "node:fs";
const read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64"); let h = read("docs/tv/neon/page.html");
const put = (k, v) => { if (h.split(k).length !== 2) throw new Error(h.split(k).length - 1 + "x " + k); h = h.replace(k, () => v); }, cut = (a, b, v) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); h = h.slice(0, i) + v + h.slice(j); };
const font = (f, p, m) => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/@fontsource-variable/" + p)})}\n`;
put('data-theme="neon"', 'data-theme="velvet"'); put("<title>Da Librarby TV: Neon</title>", "<title>Da Librarby TV: Velvet</title>");
put("/*FONTS*/", font("Chakra", "manrope/files/manrope-latin-wght-normal.woff2", "font-weight:200 800;") + font("Mono", "manrope/files/manrope-latin-wght-normal.woff2", "font-weight:200 800;") + font("Show", "fraunces/files/fraunces-latin-soft-normal.woff2", "font-weight:100 900;") + font("Show", "fraunces/files/fraunces-latin-soft-italic.woff2", "font-weight:100 900;font-style:italic;") + [["Lime", "limelight"], ["Toon", "ribeye"], ["Quill", "fondamento"]].map(([f, p]) => `@font-face{font-family:${f};src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${p}/files/${p}-latin-400-normal.woff2`)})}\n`).join(""));
put("</style>", read("docs/tv/velvet/skin.css") + "</style>"); cut('<div id="home">', '<div id="cap">', read("docs/tv/velvet/home.html").trim());
put('id="fx" width="640" height="360"', 'id="fx" width="1280" height="720"'); put("pc.scale(2,2);", "pc.scale(2,2);fx.scale(2,2);"); put("(w>900?236:0)", "0");
cut("Object.assign(opt,{auto", "\n", 'Object.assign(opt,{auto:"no",zaps:{palace:"curtain",premiere:"fan",cartoon:"iris",lantern:"whale"},house:"out",film:"clean",crowd:"lively",torch:"follow",small:"off",look:"real",beams:"sweep",rays:"film",guests:"come",beat:"dance",leak:"on",scratch:"some",parade:"sea",pace:"calm",hands:"on"});');
const tvs = ["palace", "premiere", "cartoon", "lantern"].filter((f) => existsSync(`docs/tv/velvet/${f}.js`)), art = ["room", "house", "foot", "corn", "torch", "ghost", "screen", "patches", "curtain-foot", "curtain-house", "curtain-ghost"];
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LIGHT*/", read("docs/tv/velvet/stage.js")); put("/*TVS*/", read("docs/tv/velvet/ink.js") + tvs.map((f) => read(`docs/tv/velvet/${f}.js`)).join("\n"));
put("/*AT*/null", read("docs/tv/art/velvet/palace.json")); put("/*ART*/null", `{${art.map((n) => `"${n}":"data:image/webp;base64,${b64(`docs/tv/art/velvet/palace-${n}.webp`)}"`).join(",")}}`);
put("/*THUMBS*/{}", `{${tvs.filter((f) => existsSync(`docs/tv/art/velvet/thumb-${f}.webp`)).map((f) => `${f}:"data:image/webp;base64,${b64(`docs/tv/art/velvet/thumb-${f}.webp`)}"`).join(",")}}`);
writeFileSync(process.argv[2], h); console.log(Math.round(h.length / 1024), "KB");
