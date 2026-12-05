// Screenshots of the running dev copy of the app, in one or every theme, for checking how something
// looks without touching the owner's own app. Talks to the app's web view over its debugging port
// (the dev copy started with scripts/dev-copy.ps1 opens port 9333). Needs Node 22+ (built-in WebSocket).
//
// Usage:
//   node scripts/shot.mjs [--themes all|velvet,paper] [--do "<js run in the page first>"]
//                         [--wait 1500] [--name home] [--out .debug/shots] [--port 9333]
//                         [--size 1440x900]
// Examples:
//   node scripts/shot.mjs --themes all --name home
//   node scripts/shot.mjs --themes snowdin,hollow --do "document.querySelector('.card')?.click()" --wait 2500 --name showpage
//
// Themes are switched with the dev-only hook `window.__da.forceTheme` (src/main.tsx): shown for now,
// never saved. Pictures go to <out>/<name>-<theme>.png.

const THEMES = ["velvet", "paper", "neon", "mochi", "snowdin", "hollow"];

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, a, i, all) => (a.startsWith("--") ? [...pairs, [a.slice(2), all[i + 1]]] : pairs), []),
);
const port = Number(args.port ?? 9333);
const wait = Number(args.wait ?? 1500);
const name = args.name ?? "shot";
const out = args.out ?? ".debug/shots";
const themes = !args.themes ? [null] : args.themes === "all" ? THEMES : args.themes.split(",");
const [width, height] = (args.size ?? "").split("x").map(Number);

const { mkdirSync, writeFileSync } = await import("node:fs");
const { join, resolve } = await import("node:path");

const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => null);
const page = targets?.find((t) => t.type === "page");
if (!page) {
  console.error(`No app page on port ${port}. Is the dev copy running (scripts/dev-copy.ps1)?`);
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, fail) => ((ws.onopen = ok), (ws.onerror = fail)));
let nextId = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  pending.get(msg.id)?.(msg);
  pending.delete(msg.id);
};
const send = (method, params = {}) =>
  new Promise((ok, fail) => {
    const id = ++nextId;
    pending.set(id, (msg) => (msg.error ? fail(new Error(`${method}: ${msg.error.message}`)) : ok(msg.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const run = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (width && height) await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
mkdirSync(out, { recursive: true });
try {
  for (const theme of themes) {
    if (theme) {
      const ok = await run(`window.__da ? (window.__da.forceTheme(${JSON.stringify(theme)}), true) : false`);
      if (!ok) throw new Error("This build has no window.__da (only dev builds do).");
      await sleep(800);
    }
    if (args.do) await run(args.do);
    await sleep(wait);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    const file = join(out, `${name}${theme ? `-${theme}` : ""}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    console.log(resolve(file));
  }
} finally {
  if (args.themes) await run("window.__da?.forceTheme(null)").catch(() => {});
  if (width && height) await send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  ws.close();
}
