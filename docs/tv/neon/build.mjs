// Puts Neon's TV mock-up together in one file: node docs/tv/neon/build.mjs OUT.html
import { existsSync, readFileSync as rf, writeFileSync } from "node:fs";
const read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64"); let h = read("docs/tv/neon/page.html");
const put = (k, v) => { if (!h.includes(k)) throw new Error(k); h = h.replace(k, () => v); }, font = (f, p, m) => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/" + p)})}\n`;
put("/*FONTS*/", [500, 600, 700].map((w) => font("Chakra", `@fontsource/chakra-petch/files/chakra-petch-latin-${w}-normal.woff2`, `font-weight:${w};`)).join("") + font("Mono", "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2", "font-weight:100 800;"));
const names = ["room", "screen", "patches", "edge", "mini", "pink", "bolt", "cyan", "pink2", "steam0", "steam1", "steam2", "vend", "bot", "face"];
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LIGHT*/", read("docs/tv/neon/light.js")); put("/*AT*/null", read("docs/tv/art/neon/neon.json")); put("/*ART*/null", `{${names.map((n) => `${n}:"data:image/webp;base64,${b64(`docs/tv/art/neon/neon-${n}.webp`)}"`).join(",")}}`);
const tvs = ["alley", "drive", "cabinet", "text"].filter((f) => existsSync(`docs/tv/neon/${f}.js`)); put("/*TVS*/", tvs.map((f) => read(`docs/tv/neon/${f}.js`)).join("\n"));
put("/*THUMBS*/{}", `{${tvs.filter((f) => existsSync(`docs/tv/art/neon/thumb-${f}.webp`)).map((f) => `${f}:"data:image/webp;base64,${b64(`docs/tv/art/neon/thumb-${f}.webp`)}"`).join(",")}}`);
writeFileSync(process.argv[2], h); console.log(Math.round(h.length / 1024), "KB");
