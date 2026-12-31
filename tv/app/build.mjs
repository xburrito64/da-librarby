// A theme's TVs for the app itself: node tv/app/build.mjs THEME OUT.html  (vite.config.ts does it for every build)
// Takes the page as the mock-up builds it and swaps the made-up shows for the real ones; the TVs stay exactly what they are.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const THEMES = { hollow: "looks", snowdin: "snowdin", neon: "neon", velvet: "velvet", paper: "paper", mochi: "mochi" };
const read = (p) => readFileSync(p, "utf8").replaceAll("\r\n", "\n");

export function tvPage(theme) {
  const dir = mkdtempSync(join(tmpdir(), "tv-")), file = join(dir, "tv.html");
  let h;
  try {
    execFileSync(process.execPath, [`tv/${THEMES[theme]}/build.mjs`, file], { stdio: ["ignore", "ignore", "inherit"] });
    h = read(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const put = (from, to) => {
    if (h.split(from).length !== 2) throw new Error(`${theme}: ${h.split(from).length - 1} times: ${from.slice(0, 80)}`);
    h = h.replace(from, () => to);
  };
  // The made-up shows go, with what works out when they're on. (The little helpers for drawing stay.)
  const shows = read("tv/shows.js"), at = (s) => { const i = shows.indexOf(s); if (i < 0) throw new Error(s); return i; };
  put(shows, shows.slice(0, at("const nowMin")) + "const TAU=Math.PI*2;\n" + shows.slice(at("const el="), at("const S={")) + read("tv/app/shows.js"));
  put(/\["blade","moon","crumb","winter","garden","tram"\]\.forEach\(.*\n/.exec(h)[0], "");
  put('<canvas width="640" height="360" data-c=', '<canvas width="176" height="99" data-c=');
  h = h.replaceAll("channels.at(-1).n+1", "nextN()");
  if (theme === "hollow") {
    put("${rewound?1:Math.min(100,(m-x.at)/x.len*100)}", "${rewound?(Date.now()-rewoundAt)/6e4/x.len*100:Math.min(100,(m-x.at)/x.len*100)}");
    put("if(cut%4===3)", "if(false)");
  } else put("done=rewound?0:", "done=rewound?(Date.now()-rewoundAt)/6e4:");
  if (theme === "hollow") put('const r=$("#slot").getBoundingClientRect()', "const r=homeBox()");
  else if (theme === "snowdin") {
    put("const w=innerWidth,h=innerHeight,hm=isHome();k=Math.max(2,Math.round(Math.min(w/(hm?600:540),h/330)));", "const hm=isHome(),B=homeBox(),w=hm?B.width:innerWidth,h=hm?B.height:innerHeight;stage.style.left=hm?B.left+'px':0;stage.style.top=hm?B.top+'px':0;k=Math.max(hm?1:2,Math.round(Math.min(w/(hm?300:540),h/(hm?169:330))));");
    put("rT=setTimeout(()=>{fit();body.classList.remove(\"now\")},90)", "fit();rT=setTimeout(()=>body.classList.remove(\"now\"),90)");
    // (Its own little place on the home page: the whole of the frame, not a corner of a page.)
    put("g.ph = Math.round(Math.min(H * .31, W * .5 * 9 / 16));", "const gy = Math.round(H * ({ plough: .955, shop: .935 }[id] ?? .885)); g.ph = Math.round(Math.min(H * .6, W * .62 * 9 / 16, gy - (L.under ?? 26) - ({ plough: 24, shop: (L.over ?? 12) + 17 }[id] ?? 0)));");
    put("g.gy = Math.round(H * .605);", "g.gy = gy;");
    put("g.px = Math.min(W - g.pw - 56, Math.round(W * .6)); if (W < 330) g.px = Math.round((W - g.pw) / 2);", "g.px = Math.round((W - g.pw) / 2);");
    // (A low window: narrower buttons, so smaller words on them.)
    put("width:Math.floor(bw)*k+\"px\"}));", "width:Math.floor(bw)*k+\"px\",fontSize:bw<64?Math.max(5,9.6*bw/66)*k+\"px\":\"\"}));");
    // The little pictures of the TVs in the options show what's on, too.
    put('S.crumb(p.getContext("2d"),4)', 'const sid=find(looking()).x?.s.id,ok=!!stillOf(sid);S[sid](p.getContext("2d"),4)');
    put("sw,sh,0,0,220,140)}return thumbs[l.id]}", "sw,sh,0,0,220,140);if(!ok){delete thumbs[l.id];return o}}return thumbs[l.id]}");
    put("if (B4[(y & 3) * 4 + (x & 3)] < (y - g.gy - 12) / 26) room.k[y * W + x] = 0;", "if (false) room.k[y * W + x] = 0;");
  } else {
    if (!h.includes("window.HOMEBOX=")) put("const AT=", "window.HOMEBOX=1;const AT=");
    put("if(isHome()&&window.HOMEBOX){return HOMEBOX(w,h)}", "if(isHome()){const b=homeBox();return[b.left,b.top,b.width,b.height]}");
    put("b=HOMEBOX(w,h),k=homeK", "q=homeBox(),b=[q.left,q.top,q.width,q.height],k=homeK");
    put("round ${(window.HOMEROUND??0)*k}px", "round ${host.round()*k}px");
    if (!h.includes('id="plate"')) put('<div id="say"', '<div id="plate"></div><div id="say"');
    // Only the one that's out is made ready beforehand; the others when they're picked.
    put("for(const l of TVS){dress(l);", "for(const l of[L]){");
    put("dress(first);body.classList.remove('swapping')", "body.classList.remove('swapping')");
  }
  if (theme === "paper") {
    put("id?NEWS[id]:NONEWS", "id?news(id):NONEWS");
    put("id?GRADES[id]:", "id?markOf(id):");
  }
  put('value="${draft.name}"', 'value="${plain(draft.name)}"');
  return h.replace("</head>", () => `<style>${read("tv/app/after.css")}</style></head>`).replace("</body>", () => `<script>${read("tv/app/after.js")}</script></body>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const h = tvPage(process.argv[2]);
  writeFileSync(process.argv[3], h);
  console.log(process.argv[2], Math.round(h.length / 1024), "KB");
}
