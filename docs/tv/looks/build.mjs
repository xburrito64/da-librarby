// Puts the Hollow's Eve TV mock-up together (all four TVs, in one file): node docs/tv/looks/build.mjs OUT.html
import { build } from "vite"; import { readFileSync as rf, writeFileSync, existsSync } from "node:fs";
const out = process.argv[2], read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64"), webp = (p) => `url(data:image/webp;base64,${b64(p)})`;
// (The theme's own cat, moon and fence, which scene.ts keeps to itself.)
const r = await build({ configFile: false, logLevel: "error", plugins: [{ name: "let-out", transform: (c, id) => (id.replaceAll("\\", "/").endsWith("hollow/scene.ts") ? c + "\nexport { blackCat, moon, moonBats, ironFence };" : null) }],
  build: { write: false, minify: false, lib: { entry: "docs/tv/looks/main.ts", formats: ["iife"], name: "Looks" } } });
const js = [r].flat()[0].output[0].code;
const font = (f, p, m = "") => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/" + p)})}\n`;
let css = "";
for (const [where, kind] of [["#rooms", ""], ["#mini3", "-mini"]]) for (const g of ["room", "candleL", "candleR", "fire", "screen"]) css += `${where} [data-g="${g}"]{background-image:${webp(`docs/tv/art/hollow${kind}-${g}.webp`)}}\n`;
css += `#rooms #far3 [data-g="room"]{background-image:${webp("docs/tv/art/hollow-wide.webp")}}\n`;
css += `:root{--tv:${webp("docs/tv/art/hollow-mini-mask.webp")}}\n`;
for (const id of ["attic", "big", "sheet", "real"]) if (existsSync(`docs/tv/art/thumb-${id}.webp`)) css += `.th-${id}{background-image:${webp(`docs/tv/art/thumb-${id}.webp`)}}\n`;
let h = read("docs/tv/looks/page.html");
const put = (k, v) => { if (!h.includes(k)) throw new Error(k); h = h.replace(k, () => v); };
put("/*FONTS*/", font("Fell", "@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2") + font("Baloo", "@fontsource-variable/baloo-2/files/baloo-2-latin-wght-normal.woff2", "font-weight:400 800;"));
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LOOKS*/", js); put("/*CSS*/", css + read("src/theme/hollow/styles/scenes.css")); const cat = JSON.parse(read("docs/tv/art/hollow-cat.json")); cat.sheets = ["room", "candle"].map((k) => `data:image/webp;base64,${b64(`docs/tv/art/hollow-cat-${k}.webp`)}`); put("/*CAT*/null", JSON.stringify(cat));
put("/*AT*/null", read("docs/tv/art/hollow.json"));
writeFileSync(out, h); console.log(Math.round(h.length / 1024), "KB");
