// Puts the comparison page together: node docs/tv/looks/build.mjs OUT.html
import { build } from "vite"; import { readFileSync as rf, writeFileSync } from "node:fs";
const out = process.argv[2], read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64");
const r = await build({ configFile: false, logLevel: "error", plugins: [{ name: "let-out", transform: (c, id) => (id.replaceAll("\\", "/").endsWith("hollow/scene.ts") ? c + "\nexport { blackCat, moon, moonBats, ironFence };" : null) }],
  build: { write: false, minify: false, lib: { entry: "docs/tv/looks/main.ts", formats: ["iife"], name: "Looks" } } });
const js = [r].flat()[0].output[0].code;
const font = (f, p, m = "") => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/" + p)})}\n`;
const layers = `#real{background-image:url(data:image/webp;base64,${b64("docs/tv/looks/3d.webp")})}`;
let h = read("docs/tv/looks/page.html");
const put = (k, v) => { if (!h.includes(k)) throw new Error(k); h = h.replace(k, () => v); };
put("/*FONTS*/", font("Fell", "@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2") + font("Baloo", "@fontsource-variable/baloo-2/files/baloo-2-latin-wght-normal.woff2", "font-weight:400 800;"));
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LOOKS*/", js); put("/*CSS*/", layers + "\n" + read("src/theme/hollow/styles/scenes.css"));
// (A photo of docs/tv/hollow.html with its picture left out, and where that was.)
put("/*BOX3D*/", JSON.stringify(JSON.parse(read("docs/tv/looks/3d.json")))); writeFileSync(out, h); console.log(Math.round(h.length / 1024), "KB");
