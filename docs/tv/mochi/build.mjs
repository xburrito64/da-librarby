// Puts Mochi's TVs together in one file: node docs/tv/mochi/build.mjs OUT.html
// The page itself (channels, guide, menu, diary...) is Neon's (docs/tv/neon/page.html); this swaps the clothes and the TVs.
import { existsSync, readdirSync, readFileSync as rf, writeFileSync } from "node:fs";
const read = (p) => rf(p, "utf8").replaceAll("\r\n", "\n"), b64 = (p) => rf(p).toString("base64"); let h = read("docs/tv/neon/page.html");
const put = (k, v) => { if (h.split(k).length !== 2) throw new Error(h.split(k).length - 1 + "x " + k); h = h.replace(k, () => v); }, cut = (a, b, v) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) throw new Error(a); h = h.slice(0, i) + v + h.slice(j); };
const face = (f, p, m = "") => `@font-face{font-family:${f};${m}src:url(data:font/woff2;base64,${b64("node_modules/" + p + ".woff2")})}\n`, V = "@fontsource-variable/", W = "font-weight:100 900;";
put('data-theme="neon"', 'data-theme="mochi"'); put("<title>Da Librarby TV: Neon</title>", "<title>Da Librarby TV: Mochi</title>");
put("/*FONTS*/", face("Chakra", V + "nunito/files/nunito-latin-wght-normal", W) + face("Mono", V + "nunito/files/nunito-latin-wght-normal", W) + face("Show", V + "fredoka/files/fredoka-latin-wght-normal", W) + face("Baloo", V + "baloo-2/files/baloo-2-latin-wght-normal", W));
put("</style>", read("docs/tv/mochi/skin.css") + "</style>"); cut('<div id="home">', '<div id="cap">', read("docs/tv/mochi/home.html").trim());
put('id="fx" width="640" height="360"', 'id="fx" width="1280" height="720"'); put("pc.scale(2,2);", "pc.scale(2,2);fx.scale(2,2);"); put('["lines","With scanlines"]', '["lines","In sprinkles"]'); put('<span>On tonight</span>', '<span>What\'s on</span>');
const tvs = ["bunny", "knit", "cloud", "treats"].filter((f) => existsSync(`docs/tv/mochi/${f}.js`));
cut("Object.assign(opt,{auto", "\n", 'Object.assign(opt,{auto:"no",zaps:{bunny:"dough",knit:"wool",cloud:"wash",treats:"noren"},look:"real",day:"clock",crowd:"all",small:"off",yarn:"berry",cat:"plays",sky:"clock",sheep:"some",speed:"slow",chef:"in"});');
put("/*SHOWS*/", read("docs/tv/shows.js")); put("/*LIGHT*/", "window.HOMEROUND=34;window.HOMEBOX=(w,h)=>{const s=w<900,H2=Math.min(h*.6,(s?w-32:w*.64-56)*9/16),W2=H2*16/9;return[w-W2-(s?16:56),112,W2,H2]};document.fonts.forEach?.(f=>f.load());");
const DA = process.env.BUNNY ?? "docs/tv/art/mochi/bunny", parts = readdirSync(DA).filter((f) => /^bunny-.*webp$/.test(f));
put("/*AT*/null", read(DA + "/bunny.json")); put("/*ART*/null", `{${parts.map((f) => `"${f.slice(6, -5)}":"data:image/webp;base64,${b64(`${DA}/${f}`)}"`).join(",")}}`);
put("/*TVS*/", read("docs/tv/velvet/ink.js") + read("docs/tv/mochi/dough.js") + tvs.map((f) => read(`docs/tv/mochi/${f}.js`)).join("\n")); put("Promise.all(TVS.map(l=>l.build?.()))", "Promise.all([...document.fonts].map(f=>f.load())).then(()=>Promise.all(TVS.map(l=>l.build?.())))");
put("/*THUMBS*/{}", `{${tvs.filter((f) => existsSync(`docs/tv/art/mochi/thumb-${f}.webp`)).map((f) => `${f}:"data:image/webp;base64,${b64(`docs/tv/art/mochi/thumb-${f}.webp`)}"`).join(",")}}`);
writeFileSync(process.argv[2], h); console.log(Math.round(h.length / 1024), "KB");
