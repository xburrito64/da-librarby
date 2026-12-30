// Puts the Snowdin TVs mock-up together in one file: node docs/tv/snowdin/build.mjs OUT.html
import { existsSync, readFileSync as rf, writeFileSync } from "node:fs";
const read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"); let h = read("docs/tv/snowdin/page.html");
const put = (k, v) => { if (!h.includes(k)) throw new Error(k); h = h.replace(k, () => v); };
put("/*FONTS*/", `@font-face{font-family:Numbers;font-weight:400 700;src:url(data:font/woff2;base64,${rf("docs/tv/snowdin/numbers.woff2").toString("base64")})}@font-face{font-family:Pixelify;font-weight:400 700;src:url(data:font/woff2;base64,${rf("node_modules/@fontsource-variable/pixelify-sans/files/pixelify-sans-latin-wght-normal.woff2").toString("base64")})}`);
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*WORLD*/", ["world", "shy", "folk", "shop", "ice", "plough"].filter((f) => existsSync(`docs/tv/snowdin/${f}.js`)).map((f) => read(`docs/tv/snowdin/${f}.js`)).join("\n"));
writeFileSync(process.argv[2], h); console.log(Math.round(h.length / 1024), "KB");
