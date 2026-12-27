/* Snowdin's TV and the night it stands in, all in pixels.
 *
 * Everything is painted in its daylight colours, with a note of what it is and which way it faces. The night, the picture's
 * light, the fire and the lamp are then worked out for every pixel, in a few dithered steps, so the snow really takes the
 * colours of what's on. The TV is a layer of its own, so it can shiver and hop. One world, two sizes: the whole window when
 * you're with it, and small on the home page. */
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
const rgb = (() => { const m = new Map(); return (h) => { let v = m.get(h); if (!v) { const n = parseInt(h.slice(1), 16); m.set(h, v = [n >> 16, n >> 8 & 255, n & 255]); } return v; }; })();
const noise = (n, s = 0) => { const x = Math.sin((n + s * 7919.37) * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const GROUND = 1, THING = 2, BODY = 3, LIGHT = 4, FAR = 5, SKY = 6;
const BULB = ["#ff5050", "#ffe04a", "#4fd66f", "#56b8ff", "#ff9a3c"], SNOW = "#f3f7ff", SNOW2 = "#c9d6ec", SNOW3 = "#97abcf", INK = "#160d14";
/** Pixel pictures: rows of letters. */
const PIC = {
  heart: [".RR.RR.", "RRRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."],
};
const INKS = { K: INK, W: "#ffffff", w: "#cfd3e6", R: "#ff2b2b" };

const Z = ["####", "..#.", ".#..", "####"];
/** The dog, curled up nose to tail: a few round shapes with a line drawn round them. */
const DOG = (() => { const W = 40, H = 19, m = new Map(), el = (cx, cy, rx, ry, dark = .5) => { for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05 && y < H - 1 && y >= 0) m.set(x + y * W, (y - cy) / ry > dark ? "#c3c9e2" : "#ffffff"); };
  const edge = (x0, x1, y0, y1) => { const add = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!m.has(x + y * W) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => m.has(x + a + (y + b) * W) && x + a >= 0 && x + a < W)) add.push([x, y]); return add; };
  const out = [], flush = () => { for (const [x, y] of edge(-1, W, -1, H)) out.push([x, y, INK]); for (const [i, c] of m) out.push([i % W, i / W | 0, c]); m.clear(); };
  el(15, 10.5, 14, 7.6, .62); flush(); // its back
  for (const [ex, d] of [[23, -1], [33, 1]]) for (let j = 0; j < 6; j++) for (let i = 0; i <= Math.min(4, j); i++) m.set(ex + (d < 0 ? i : -i) + (j + 1) * W, j > 2 && i > 0 && i < 3 ? "#f3a8ba" : "#ffffff"); // ears
  el(28, 11, 7.6, 6, .7); el(33, 13.5, 4, 3, .7); flush();
  el(8, 14.6, 8, 3.4, .5); el(16, 15.6, 5, 2.4, .5); flush(); // its tail, round to the front
  out.push([36, 12, INK], [37, 12, INK], [36, 13, INK], [37, 13, INK], [33, 15, INK], [34, 15, INK], [24, 13, "#f3b6c4"], [25, 13, "#f3b6c4"]);
  return { px: out, W, H, eye: [[25, 10], [26, 11], [27, 11], [28, 10], [31, 10], [32, 11], [33, 10]], open: [[27, 9], [27, 10], [32, 9], [32, 10]] }; })();

function newLayer(W, H) { return { W, H, c: new Uint8ClampedArray(W * H * 3), k: new Uint8Array(W * H), n: new Int8Array(W * H) }; }
function pen(L, kind) {
  const dot = (x, y, c, nx = 0, k = kind) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= L.W || y >= L.H) return; const i = y * L.W + x, v = rgb(c); L.c[i * 3] = v[0]; L.c[i * 3 + 1] = v[1]; L.c[i * 3 + 2] = v[2]; L.k[i] = k; L.n[i] = clamp(nx, -1, 1) * 100; };
  return { dot, rect(x, y, w, h, c, nx = 0, k = kind) { x = Math.round(x); y = Math.round(y); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c, nx, k); } };
}

/* ---------- The scenery ---------- */
function smallPine(L, cx, base, h, body, snow) {
  const p = pen(L, FAR), tiers = Math.max(3, Math.round(h / 8)), crown = h - 2, th = crown / tiers;
  p.rect(cx, base - 2, 2, 3, "#0d0f1c");
  for (let y = 0; y < crown; y++) { const t = Math.min(tiers - 1, y / th | 0), pos = (y - t * th) / th, half = Math.round(h * .23 * (.3 + .7 * (t + 1) / tiers) * (.3 + .7 * pos)), r = base - 2 - crown + y;
    p.rect(cx - half, r, half * 2 + 1, 1, y + 1 >= Math.round((t + 1) * th) ? snow : body); if (pos > .4) { p.dot(cx - half, r, snow); if (pos > .65) p.dot(cx - half + 1, r, snow); } }
}
/** A big pine up close, its boughs heavy with snow. Remembers where the snow lies, so it can be shaken off. */
function bigPine(L, cx, base, h, seed) {
  const p = pen(L, THING), trunk = Math.round(h * .08), top = base - h, crown = h - trunk, tiers = Math.max(4, Math.round(h / 16)), snow = [];
  p.rect(cx - 3, base - trunk - 4, 6, trunk + 6, "#4a3020"); p.rect(cx + 1, base - trunk - 4, 2, trunk + 6, "#33200f");
  for (let t = tiers - 1; t >= 0; t--) {
    const y0 = top + crown * t / tiers - (t ? 5 : 0), y1 = top + crown * (t + 1) / tiers, max = h * .25 * (.2 + .8 * (t + 1) / tiers) * (.94 + .16 * noise(t, seed));
    for (let y = Math.round(y0); y < y1 + 8; y++) { const pos = (y - y0) / (y1 - y0), half = max * (.12 + .88 * Math.min(1, pos) ** 1.1);
      for (let dx = -Math.ceil(half); dx <= half; dx++) {
        const nx = dx / Math.max(1, half), reach = Math.abs(dx) / max, low = y1 + reach * reach * 5 - 1 + Math.round(noise(dx >> 1, t * 3 + seed) * 3);
        if (y > low) continue;
        const c = low - y < 2 ? "#173c40" : nx + noise(dx >> 1, y * .5 + seed) * .7 > .75 ? "#1f5152" : noise(dx, y * 3 + seed) > .8 ? "#3f8a74" : "#2c6b62";
        const lies = pos > .34 + .2 * noise(dx >> 2, t * 7 + seed) && low - y > 2 + noise(dx >> 1, t + seed * 2) * 3 && Math.abs(nx) > .12 + .3 * noise(t, seed + 3) - (t ? 0 : .5);
        const sc = nx > .45 || low - y < 5 && noise(dx, t) > .4 ? SNOW2 : SNOW;
        p.dot(cx + dx, y, lies ? sc : c, nx); if (lies) snow.push([cx + dx, y, sc, c]);
      } }
  }
  return { x: cx, top, base, half: h * .25, snow, off: 0 };
}
function cabin(L, x, base, w, h) {
  const p = pen(L, FAR); p.rect(x, base - h, w, h, "#4b3226"); for (let y = base - h + 2; y < base; y += 3) p.rect(x, y, w, 1, "#38241c");
  const rh = Math.round(w * .34); for (let r = 0; r < rh; r++) { const half = Math.round((r + 1) / rh * (w / 2 + 3)); p.rect(x + w / 2 - half, base - h - rh + r, half * 2, 1, r % 4 === 3 ? "#8ea3c9" : "#aebfdf"); }
  p.rect(x + w * .7, base - h - rh - 1, 3, rh * .7, "#4a4659"); p.rect(x + w * .7 - 1, base - h - rh - 2, 5, 1, "#c9d6ec");
  for (const wx of w > 20 ? [3, w - 8] : [Math.round(w / 2) - 2]) { p.rect(x + wx - 1, base - h + 2, 7, 6, "#2a1a14"); p.rect(x + wx, base - h + 3, 5, 4, "#ffcf5c", 0, LIGHT); p.dot(x + wx + 1, base - h + 4, "#fff3b8", 0, LIGHT); p.rect(x + wx + 2, base - h + 3, 1, 4, "#2a1a14"); }
  return [Math.round(x + w * .7 + 1), base - h - rh - 4];
}
function ball(p, cx, cy, r, tones) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * .6) { const s = (x * .7 + y) / r; p.dot(cx + x, cy + y, s > .75 ? tones[2] : s > .3 && (s > .45 || (x + y & 1)) ? tones[1] : tones[0], x / r); } }
function snowman(L, x0, base, k = 1, flip = 0) { // looking at the TV: to the left, or `flip`ped
  const x = x0, q = pen(L, THING), F = (a, w = 1) => flip ? 2 * x0 - a - w + 1 : a, p = { dot: (a, y, c, nx = 0) => q.dot(F(a), y, c, flip ? -nx : nx), rect: (a, y, w, h, c) => q.rect(F(Math.round(a), w), y, w, h, c) }, T = [SNOW, SNOW2, SNOW3], [a, b, c] = [11, 8, 6].map((r) => Math.round(r * k)), y2 = base - a * 2 - b + 4, y3 = y2 - b - c + 2;
  for (let i = -a; i <= a; i++) p.dot(x + i, base + 1, SNOW3);
  ball(p, x, base - a, a, T); ball(p, x, y2, b, T); ball(p, x - 1, y3, c, T);
  const s = "#3b7dd8", s2 = "#2a5aa6"; p.rect(x - b + 1, y2 - b, b * 2 - 3, 3, s); p.rect(x - b + 2, y2 - b + 2, b * 2 - 5, 1, s2); p.rect(x + b - 6, y2 - b + 3, 3, Math.round(8 * k), s); p.rect(x + b - 6, y2 - b + 6, 3, 1, "#fff3d8"); // his scarf
  p.dot(x - 4, y3 - 1, INK); p.dot(x - 4, y3 - 2, INK); p.dot(x, y3 - 1, INK); p.dot(x, y3 - 2, INK); p.rect(x - 9, y3, 6, 1, "#ff9a3c"); p.rect(x - 7, y3 + 1, 4, 1, "#e07a20"); for (const [i, j] of [[-4, 3], [-3, 4], [-2, 4], [-1, 3]]) p.dot(x + i, y3 + j, INK);
  p.rect(x - 2, y2 - 1, 2, 2, INK); p.rect(x - 2, y2 + 4, 2, 2, INK);
  for (let i = 0; i < 9 * k; i++) { p.dot(x - b - i + 1, y2 - 1 - (i >> 1), "#5a3a24"); p.dot(x + b + i - 1, y2 + (i >> 2), "#5a3a24"); } p.dot(x - b - 7, y2 - 7, "#5a3a24"); p.dot(x - b - 9, y2 - 3, "#5a3a24");
  p.rect(x - c - 2, y3 - c + 1, c * 2 + 3, 2, "#2b2436"); p.rect(x - c + 1, y3 - c - 7, c * 2 - 3, 8, "#3a3148"); p.rect(x - c + 1, y3 - c - 1, c * 2 - 3, 2, "#c33"); p.rect(x - c + 1, y3 - c - 8, c * 2 - 4, 1, SNOW); // his hat
  return { x, top: y3 - c - 8, base, half: b + 6 };
}
function lamp(L, x, base, h) {
  const p = pen(L, THING); p.rect(x, base - h + 13, 3, h - 13, "#3c3a52", -.3); p.rect(x + 2, base - h + 13, 1, h - 13, "#26243a"); p.rect(x - 2, base - 4, 7, 4, "#3c3a52"); p.rect(x - 3, base - 1, 9, 2, SNOW);
  p.rect(x - 3, base - h + 11, 9, 2, "#3c3a52"); p.rect(x - 2, base - h + 3, 7, 8, "#ffe9a8", 0, LIGHT); p.rect(x - 1, base - h + 5, 3, 4, "#fffbe6", 0, LIGHT); p.rect(x + 1, base - h + 3, 1, 8, "#3c3a52"); p.rect(x - 4, base - h + 1, 11, 2, "#3c3a52"); p.rect(x - 3, base - h, 9, 1, "#3c3a52"); p.rect(x - 3, base - h - 2, 9, 2, SNOW); p.rect(x - 1, base - h - 3, 5, 1, SNOW);
  return { x: x + 1, y: base - h + 7, base };
}

/* ---------- The TV itself ---------- */
const CORNER = [5, 3, 2, 1, 1];
function drawTV(L, g) {
  const p = pen(L, BODY), { px, py, pw, ph, x0, y0, x1, y1 } = g, w = x1 - x0, h = y1 - y0, inset = (j) => CORNER[Math.min(j, h - 1 - j)] ?? 0;
  for (let j = 0; j < h; j++) { const c = inset(j), y = y0 + j; for (let i = c; i < w - c; i++) { const x = x0 + i, e = Math.min(i - c, w - 1 - c - i), edge = j === 0 || j === h - 1 || e === 0 || (i < (CORNER[Math.min(j - 1, h - j)] ?? 0)) || (i >= w - (CORNER[Math.min(j + 1, h - 2 - j)] ?? 0));
    const grain = noise(y * 3 + (x >> 4) * 17) , knot = noise((x >> 3) + y * 91, 5) > .985;
    let k = grain > .8 ? "#7c4d2c" : grain < .16 ? "#9d6a41" : "#8f5d38"; if (knot) k = "#6b4126"; if (j < 3) k = "#bb8453"; else if (e < 3) k = i < w / 2 ? "#a97548" : "#6b4126"; if (j > h - 4) k = "#5d3a22";
    p.dot(x, y, edge ? "#26150f" : k, (i / w - .5) * 2); } }
  // The black frame round the picture, and its white line (yellow when you point at it).
  const f = g.small ? 4 : 7; for (let j = -f; j < ph + f; j++) for (let i = -f; i < pw + f; i++) { const c = CORNER[Math.min(j + f, ph + f - 1 - j)] ?? 0; if (i < -f + c || i >= pw + f - c) continue; p.dot(px + i, py + j, "#07060c", 0, LIGHT); }
  g.line = []; const o = g.small ? 2 : 4, th = g.small ? 1 : 2; for (let j = -o; j < ph + o; j++) for (let i = -o; i < pw + o; i++) { const e = Math.min(i + o, pw + o - 1 - i, j + o, ph + o - 1 - j); if (e >= th || e < 0) continue; const a = Math.min(i + o, pw + o - 1 - i), b = Math.min(j + o, ph + o - 1 - j); if (a + b < 2) continue; g.line.push([px + i, py + j]); }
  // Under the picture: a darker board, screws, little sound holes.
  const by = py + ph + f + 1, bh = y1 - by - 3; p.rect(x0 + 5, by, w - 10, bh, "#6f4529"); p.rect(x0 + 5, by, w - 10, 1, "#4e2f1b"); p.rect(x0 + 5, by + bh - 1, w - 10, 1, "#a97548");
  if (g.small) for (let i = 0; i < 4; i++) { p.rect(px + pw / 2 - 26 + i * 14, by + 2, 10, 4, "#ff8d2b", 0, LIGHT); p.rect(px + pw / 2 - 25 + i * 14, by + 3, 8, 2, "#0b0810", 0, LIGHT); }
  else for (const s of [x0 + 11, x1 - 24]) for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { p.dot(s + i * 3 + (j & 1), by + 3 + j * 3, "#26150f"); p.dot(s + i * 3 + (j & 1), by + 4 + j * 3, "#8f5d38"); }
  // Its boots.
  for (const [s, bx] of [[-1, x0 + w * .17], [1, x1 - w * .17]]) { const m = g.small ? .6 : 1, bw = Math.round(32 * m), y = y1 + (g.small ? 4 : 10), hh = g.gy - y; p.rect(bx - bw / 2 - 1, y, bw + 2, 3, "#fff3d8"); p.rect(bx - bw / 2 + 1, y + 2, bw - 2, 1, "#d9c9a4"); p.rect(bx - bw / 2 + 1, y + 3, bw - 2, hh - 3, "#7a3b2a", s * .4); p.rect(bx - bw / 2 + (s < 0 ? -4 : 1) * m, y + hh - 4, bw + 3 * m, 4, "#8f4833"); p.rect(bx - bw / 2 + (s < 0 ? -4 : 1) * m, y + hh - 1, bw + 3 * m, 1, "#3c1c18"); }
  // Its scarf, knitted.
  const sy = y1 - (g.small ? 2 : 3), sh = g.small ? 6 : 13; for (let j = 0; j < sh; j++) for (let i = -1; i < w + 1; i++) { if ((j === 0 || j === sh - 1) && (i < 1 || i > w - 2)) continue; const stripe = ((i + 400) % (g.small ? 18 : 34)) < (g.small ? 5 : 9), v = (i + (j & 1) * 2) % 4 < 2; p.dot(x0 + i, sy + j, j === 0 ? stripe ? "#fff9ea" : "#f0604c" : j === sh - 1 ? stripe ? "#bfae8a" : "#8a1f1c" : stripe ? v ? "#fff3d8" : "#e2d2ac" : v ? "#d8402f" : "#b83026", (i / w - .5) * 2); }
  g.scarfY = sy; g.scarfH = sh;
}

/* ---------- Putting a world together ---------- */
function makeWorld(W, H, home) {
  const room = newLayer(W, H), set = newLayer(W, H), g = { small: home }, t = { trees: [], small: home };
  if (home) { g.ph = Math.round(Math.min(H * .31, W * .5 * 9 / 16)); g.pw = Math.round(g.ph * 16 / 9); g.gy = Math.round(H * .605); g.py = g.gy - g.ph - 26; g.px = Math.min(W - g.pw - 56, Math.round(W * .6)); if (W < 330) g.px = Math.round((W - g.pw) / 2); }
  else { const T = 46, B = 66; g.ph = Math.min(H - T - B, Math.floor((W - 76) * 9 / 16)); g.pw = Math.round(g.ph * 16 / 9); g.px = Math.round((W - g.pw) / 2); g.py = Math.round(T + (H - T - B - g.ph) * .62); g.gy = g.py + g.ph + 26 + 9 + 16; }
  const m = home ? 9 : 18; g.x0 = g.px - m; g.x1 = g.px + g.pw + m; g.y0 = g.py - (home ? 7 : 11); g.y1 = g.py + g.ph + (home ? 15 : 27);
  drawTV(set, g);
  const p = pen(room, SKY), hz = home ? g.gy - 26 : Math.round(g.py + g.ph * .66);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = y / hz * 5 + B4[(y & 3) * 4 + (x & 3)] - .5; p.dot(x, y, ["#0a0b19", "#0c0d1f", "#101228", "#161936", "#1d2145", "#262b55", "#2d3361"][clamp(Math.floor(v), 0, 6)]); }
  t.stars = Array.from({ length: Math.round(W * hz / 420) }, (_, i) => [noise(i, 3) * W | 0, noise(i, 4) ** 1.4 * hz * .9 | 0, noise(i, 5)]).filter(([x, y]) => room.k[y * W + x] === SKY);
  const hill = (base, amp, ph, c, rim, kind = FAR) => { const q = pen(room, kind); for (let x = 0; x < W; x++) { const y = Math.round(base - amp * (Math.sin(x / 41 + ph) + .6 * Math.sin(x / 17 + ph * 2.3))); q.rect(x, y, 1, H - y, c); q.dot(x, y, rim); } };
  hill(hz - 20, 4, 1, "#1b2547", "#3a4a78"); for (let x = 2, i = 0; x < W; x += 5 + noise(i, 8) * 5, i++) smallPine(room, x | 0, hz - 16 + 3 * Math.sin(x / 41 + 1) * -1, 16 + noise(i, 9) * 16 | 0, "#101a33", "#33456b");
  t.smoke = [cabin(room, home ? Math.round(W * .40) : Math.round(g.x0 * .6 - 12), hz - 5, 24, 12)]; if (home) t.smoke.push(cabin(room, Math.round(W * .40) + 34, hz - 6, 16, 9));
  hill(hz - 7, 3, 4, "#33436f", "#7f96bb"); for (let x = 6, i = 0; x < W; x += 13 + noise(i, 18) * 16, i++) if (Math.abs(x - (home ? W * .45 : g.x0 * .6)) > 24 && Math.abs(x - (home ? 0 : W - 38)) > 16) smallPine(room, x | 0, hz - 2, 22 + noise(i, 19) * 18 | 0, "#16243f", "#7f96bb");
  // The ground: soft drifts, darker further back.
  const q = pen(room, GROUND), top = (x) => Math.round(hz - 2 + 2 * Math.sin(x / 31) + 1.4 * Math.sin(x / 13 + 2));
  for (let x = 0; x < W; x++) for (let y = top(x); y < H; y++) { const d = (y - hz) / Math.max(20, g.gy + 14 - hz), drift = Math.sin(x / 26 + y / 5 + Math.sin(y / 9) * 2) + Math.sin(x / 11 - y / 3) * .4, v = clamp(d * 1.5 + .25) * 2 + drift * .28 + B4[(y & 3) * 4 + (x & 3)] * .7; q.dot(x, y, y === top(x) ? SNOW : v > 1.45 ? SNOW : v > .8 ? SNOW2 : "#aebfdf"); }
  for (let i = 0; i < W * (H - hz) / 520; i++) { const x = noise(i, 31) * W | 0, y = hz + 5 + noise(i, 32) * (H - hz - 6) | 0, w = 3 + noise(i, 33) * 9 | 0; q.rect(x, y, w, 1, SNOW3); q.rect(x + 1, y - 1, w - 1, 1, SNOW); }
  // It walked here by itself: its prints, out of the woods.
  const from = home ? [W + 4, hz + 12] : [W + 2, hz + 9], to = [g.x1 - (g.x1 - g.x0) * .17 + 16, g.gy + 1], n = home ? 7 : 10; for (let i = 0; i < n; i++) { const u = i / n, x = from[0] + (to[0] - from[0]) * u, y = from[1] + (to[1] - from[1]) * u ** 1.5 + (i & 1 ? 3 : -1), s = .5 + .5 * u; q.rect(x, y, 7 * s, 3 * s + .5 | 0, "#8296c2"); q.rect(x, y + 3 * s, 7 * s, 1, SNOW); }
  t.prints = [Math.min(from[0], to[0]), hz + 6, 40, 30];
  // Its shadow in the snow, and the snow pushed up round its boots.
  for (let y = -3; y < 5; y++) for (let x = g.x0 - 2; x < g.x1 + 2; x++) { const e = Math.min(x - g.x0 + 2, g.x1 + 1 - x) / 14, v = Math.min(1, e) * (1 - Math.abs(y) / 6); if (v > B4[((g.gy + y) & 3) * 4 + (x & 3)] * .8) q.dot(x, g.gy + y, "#6a7db0"); }
  // Up close.
  if (home) { t.trees.push(bigPine(room, W - 12, g.gy + 6, 118, 4), bigPine(room, W - 40, g.gy - 8, 84, 9)); if (g.px > 150) t.man = snowman(room, g.x0 - 36, g.gy + 7, .85, 1); t.lamp = lamp(room, Math.round(W * .36), g.gy - 6, 46); }
  else { const sp = g.x0; t.trees.push(bigPine(room, sp - 4, hz + 9, Math.round(H * .24), 2), bigPine(room, Math.round(W - sp * .72), hz + 11, Math.round(H * .33), 5), bigPine(room, -16, hz + 34, Math.round(H * .62), 4), bigPine(room, W + 6, hz + 36, Math.round(H * .68), 9));
    t.lamp = lamp(room, Math.round(W - sp * .62), Math.min(H - 26, hz + 46), 62); t.man = snowman(room, Math.round(W - sp * .36), H - 10); t.fire = { x: Math.round(sp * .48), y: H - 13 };
    const f = pen(room, THING), { x: fx, y: fy } = t.fire; for (let i = -13; i <= 13; i++) for (let j = -3; j <= 4; j++) if (i * i / 170 + j * j / 16 < 1) q.dot(fx + i, fy + j, "#59506a"); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, x = fx + Math.cos(a) * 12, y = fy + 1 + Math.sin(a) * 4; f.rect(x - 2, y - 1, 5, 3, "#7d7f95"); f.rect(x - 2, y - 2, 4, 1, i > 4 ? SNOW : "#a3a6bd"); } f.rect(fx - 9, fy - 1, 18, 3, "#6b4126"); f.rect(fx - 7, fy - 3, 14, 2, "#8b5a36"); f.dot(fx - 9, fy, "#d9a066"); f.dot(fx + 8, fy, "#d9a066"); }
  for (let i = 0; i < 26; i++) { const c = i & 1 ? g.x0 + (g.x1 - g.x0) * .17 : g.x1 - (g.x1 - g.x0) * .17, x = Math.round(c + (noise(i, 61) - .5) * (home ? 26 : 52)), r = 1 + noise(i, 62) * (home ? 2 : 3.4) | 0; for (let j = 0; j <= r; j++) pen(set, BODY).rect(x - r + j, g.gy + 1 - j, (r - j) * 2 + 1, 1, j ? SNOW : SNOW2); }
  // At home the snow fades into the page underneath.
  if (home) for (let y = g.gy + 12; y < H; y++) for (let x = 0; x < W; x++) if (B4[(y & 3) * 4 + (x & 3)] < (y - g.gy - 12) / 26) room.k[y * W + x] = 0;
  // The lights on a string, from the woods to its corners.
  t.bulbs = []; const cord = (ax, ay, bx, by, sag) => { const n = Math.max(3, Math.round(Math.abs(bx - ax) / 9)); for (let i = 0; i <= n * 6; i++) { const u = i / n / 6, x = Math.round(ax + (bx - ax) * u), y = Math.round(ay + (by - ay) * u + Math.sin(u * Math.PI) * sag); t.cord.push([x, y]); if (i % 6 === 3) t.bulbs.push([x, y + 1, t.bulbs.length]); } }; t.cord = [];
  if (!home) { cord(0, g.y0 + 6, g.x0 + 3, g.y0 + 5, 14); cord(g.x1 - 4, g.y0 + 5, W, g.y0 + 2, 14); }
  // How much of each light reaches each pixel.
  const N = W * H, wt = t.wt = new Float32Array(N), wf = t.wf = new Float32Array(N), wl = t.wl = new Float32Array(N), zone = t.zone = new Float32Array(N), cx = g.px + g.pw / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, k = room.k[i]; if (!k || k === SKY || k === LIGHT) continue; const nx = room.n[i] / 100, side = x < cx ? 1 : -1, dx = Math.max(0, g.px - x, x - g.px - g.pw), sc = home ? .55 : 1;
    zone[i] = clamp((x - g.px) / g.pw, 0, .999) * 12;
    if (k === GROUND) { const dy = Math.max(0, y - g.gy - 2), back = y < g.gy - 3 ? .22 + .5 * clamp((y - hz) / (g.gy - hz)) ** 2 : 1; wt[i] = 1.05 * Math.exp(-dx / (52 * sc)) * Math.exp(-dy / (44 * sc)) * back; }
    else if (k === THING) wt[i] = .72 * Math.exp(-dx / (62 * sc)) * (.22 + .78 * clamp(nx * side * 1.2 + .3)); else wt[i] = .16 * Math.exp(-dx / 40);
    if (t.fire) { const d = Math.hypot(x - t.fire.x, (y - t.fire.y + 5) * (k === GROUND ? 1.9 : 1)), face = k === GROUND ? 1 : k === THING ? .3 + .7 * clamp(nx * Math.sign(t.fire.x - x) + .4) : .2; wf[i] = 1.15 * Math.exp(-((d / 34) ** 1.25)) * face; }
    if (t.lamp) { const b = k === GROUND, d = b ? Math.hypot(x - t.lamp.x, (y - t.lamp.base) * 2.2) : Math.hypot(x - t.lamp.x, y - t.lamp.y); wl[i] = (b ? .75 : .6 * (.35 + .65 * clamp(nx * Math.sign(t.lamp.x - x) + .4))) * Math.exp(-((d / (home ? 20 : 27)) ** 1.4)); } }
  for (let y = g.y0; y < Math.min(H, g.gy + 1); y++) for (let x = Math.max(0, g.x0 - 2); x < Math.min(W, g.x1 + 2); x++) { const i = y * W + x; if (set.k[i] !== BODY) continue; const d = Math.hypot(Math.max(0, g.px - x, x - g.px - g.pw), Math.max(0, g.py - y, y - g.py - g.ph)); t.st ??= new Float32Array(N); t.st[i] = .5 * Math.exp(-Math.max(0, d - (home ? 3 : 6)) / (home ? 4 : 7)); }
  const cap = []; for (let i = 0; i < g.x1 - g.x0 - 6; i++) { const e = Math.min(i, g.x1 - g.x0 - 7 - i); cap.push(Math.min(e < 3 ? 2 + e : 9, Math.round((home ? 3 : 4) + 1.6 * Math.sin(i / 19) + 1.2 * Math.sin(i / 8 + 1) + noise(i >> 2, 44)))); }
  return Object.assign(t, { W, H, g, room, set, hz, cap, full: [...cap], pile: new Uint8Array(W), bits: [], out: new ImageData(W, H), muff: 1, ears: 0, flinch: 0, sx: 0, sy: 0 });
}

/* ---------- Every frame of it ---------- */
/** s: what's going on. {t, col: 12 colours of what's on, lit 0..1, lampOn, sky, dog, wind, flakes, point, bulbs} */
function drawWorld(w, s) {
  const { W, H, room, set, g, wt, wf, wl, zone, st, out } = w, d = out.data, t = s.t, C = s.col, fire = w.fire ? .84 + .12 * noise(t * 9 | 0, 1) + .1 * Math.sin(t * 5) : 0, lampL = s.lampOn ? 1 : 0, S = 7, A = [.33, .38, .62];
  const sky = s.sky !== "clear", au = [];
  if (sky) for (let x = 0; x < W; x++) au.push([w.hz * (w.small ? .42 : .27) + w.hz * (w.small ? .13 : .1) * Math.sin(x * .013 + t * .10) + 5 * Math.sin(x * .041 - t * .16), .5 + .5 * Math.sin(x * .29 + 3 * Math.sin(x * .06 + t * .25) + t * .4), w.hz * (.34 + .09 * Math.sin(x * .021 + t * .07)), w.hz * (w.small ? .74 : .56) + 8 * Math.sin(x * .019 - t * .09), .5 + .5 * Math.sin(x * .23 - 2 * Math.sin(x * .05 - t * .2) + 2)]);
  // (What the TV stands in front of isn't worked out; it only ever moves a few pixels.)
  const hx0 = g.x0 + 8, hx1 = g.x1 - 8, hy0 = g.y0 + 8, hy1 = g.y1 - 8;
  for (let y = 0, i = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, i++, o += 4) {
    if (x === hx0 && y >= hy0 && y < hy1) { const n = hx1 - hx0; x += n - 1; i += n - 1; o += (n - 1) * 4; continue; }
    const k = room.k[i]; if (!k) { d[o + 3] = 0; continue; } d[o + 3] = 255; let r = room.c[i * 3], gg = room.c[i * 3 + 1], b = room.c[i * 3 + 2]; const B = B4[(y & 3) * 4 + (x & 3)];
    if (k === SKY) { if (sky) { const a = au[x]; let u = (a[0] - y) / a[2], v = u > 0 && u < 1 ? Math.min(1, u * 9) * (1 - u) ** 1.4 * (.45 + .55 * a[1]) : 0; v = Math.floor(v * 5 * s.aur + B) / 5; let u2 = (a[3] - y) / (a[2] * .7), v2 = u2 > 0 && u2 < 1 ? Math.min(1, u2 * 9) * (1 - u2) ** 1.6 * (.3 + .5 * a[4]) : 0; v2 = Math.floor(v2 * 5 * s.aur + B) / 5; if (v > 0) { const q = clamp(u * 1.5); r += v * (40 + 110 * q); gg += v * (205 - 130 * q); b += v * (120 + 90 * q); } if (v2 > 0) { r += v2 * 60 * u2 + v2 * 10; gg += v2 * 130; b += v2 * 110; } } }
    else if (k !== LIGHT) { const a = wt[i] * s.lit, e = wf[i] * fire, l = wl[i] * lampL, qa = a > .01 ? Math.floor(a * S + B) / S : 0, qe = e > .01 ? Math.floor(e * S + B) / S : 0, ql = l > .01 ? Math.floor(l * S + B) / S : 0, far = k === FAR; const am = k === THING ? 1.25 : 1; let R = far ? 1 : A[0] * am, G = far ? 1 : A[1] * am, L = far ? 1 : A[2] * am;
      if (qa) { const c = C[Math.min(11, zone[i] + B | 0)]; R += qa * c[0]; G += qa * c[1]; L += qa * c[2]; } if (qe) { R += qe * 1.05; G += qe * .56; L += qe * .16; } if (ql) { R += ql * .95; G += ql * .74; L += ql * .36; } r *= R; gg *= G; b *= L; }
    else if (!lampL && w.lamp && Math.abs(x - w.lamp.x) < 6 && Math.abs(y - w.lamp.y) < 7) { r *= .2; gg *= .2; b *= .3; }
    d[o] = r; d[o + 1] = gg; d[o + 2] = b; }
  const put = (x, y, c, a = 1) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4, v = typeof c === "string" ? rgb(c) : c; if (a >= 1 || !d[o + 3]) { d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; } else { d[o] += (v[0] - d[o]) * a; d[o + 1] += (v[1] - d[o + 1]) * a; d[o + 2] += (v[2] - d[o + 2]) * a; } d[o + 3] = 255; };
  const near = (x) => C[clamp((x - g.px) / g.pw, 0, .999) * 12 | 0];
  /** A colour as it looks in this night at x, y. */
  const dim = (c, x, y, up = 0) => { const v = rgb(c), f = w.fire ? fire * .8 * Math.exp(-((Math.hypot(x - w.fire.x, y - w.fire.y) / 44) ** 1.3)) : 0, a = up * s.lit, n = near(x); return [v[0] * (.76 + f + a * n[0]), v[1] * (.72 + f * .55 + a * n[1]), v[2] * (.88 + f * .2 + a * n[2])]; };
  for (const [x, y, q] of w.stars) { const v = .35 + .65 * q, b = q > .8 ? .5 + .5 * Math.sin(t * 2 + q * 90) : 1; if (room.k[y * W + x] === SKY) put(x, y, "#eef4ff", v * b * .9); }
  for (const [n, [x, y]] of w.smoke.entries()) for (let i = 0; i < 6; i++) { const u = (t * .16 + i / 6 + n * .3) % 1; put(x + Math.sin(u * 5 + n) * 3 * u + u * 6 * s.wind, y - u * 24, "#8d92b4", .55 * (1 - u)); put(x + 1 + Math.sin(u * 5 + n) * 3 * u + u * 6 * s.wind, y - u * 24, "#8d92b4", .4 * (1 - u)); }
  // Falling snow behind it.
  for (const f of s.flakes) if (!f.near) put(f.x * W, f.y * H, "#dfe8fb", f.a);
  // The string of lights.
  for (const [x, y] of w.cord) put(x, y, "#3a3858"); for (const [x, y, n] of w.bulbs) { const on = s.bulbs === "still" ? 1 : s.bulbs === "chase" ? ((t * 5 | 0) + n) % 4 ? .35 : 1 : .55 + .45 * Math.sin(t * 2.2 + n * 2.1), c = BULB[n % 5]; for (let j = -5; j <= 8; j++) for (let i = -6; i <= 6; i++) { const r = Math.hypot(i, j - 2); if (r < 6.5) put(x + i, y + j, c, Math.ceil((1 - r / 6.5) * 3) / 3 * .3 * on); } put(x, y, "#3a3858"); for (let j = 1; j < 5; j++) for (let i = -1; i < 2; i++) if (j < 4 || !i) put(x + i, y + j, c, .35 + .65 * on); if (on > .6) put(x, y + 1, "#ffffff", .8); }
  if (w.fire) { const { x, y } = w.fire, f = t * 10 | 0; for (let i = -7; i <= 7; i++) { const h = (1 - (Math.abs(i) / 8) ** 1.5) * (11 + 8 * noise(i * 3 + f, 2) + 3 * Math.sin(t * 7 + i)); for (let j = 0; j < h; j++) { const u = j / h, m = Math.abs(i) / 8 + u; put(x + i + Math.round(Math.sin(t * 6 + j * .4) * u * 1.6 + u * s.wind * 2), y - 2 - j, m < .42 ? "#fff3b0" : m < .7 ? "#ffd23f" : m < 1 ? "#ff9a2e" : "#ff5a1e"); } }
    for (let i = 0; i < 7; i++) { const u = (t * (.28 + i * .03) + i * .37) % 1; put(x + Math.sin(i * 4 + u * 7) * 7 + u * 12 * s.wind, y - 14 - u * 52, u < .5 ? "#ffd23f" : "#ff7a2e", 1 - u); } }
  for (const e of s.eyes ?? []) { put(e[0], e[1], "#fffbe0"); put(e[0] + 3, e[1], "#fffbe0"); }

  // ----- The TV: feelers, the set, and what it wears
  const sx = w.sx, sy = w.sy, tone = (c, x, y) => dim(c, x, y, .1), cxT = (g.x0 + g.x1) / 2, k = w.small ? .55 : 1;
  for (const e of [-1, 1]) { const droop = w.ears + w.flinch * .9, a = (.62 + .5 * droop + .05 * Math.sin(t * 1.3 + e)) , len = 33 * k, bx = cxT + e * 7 * k + sx, by = g.y0 + sy - 1; let x = bx, y = by; for (let i = 0; i < len; i++) { const u = i / len, dir = a + u * (.25 + droop * 1.1); x += Math.sin(dir) * e; y -= Math.cos(dir); put(x, y, dim("#aeb3cc", x, y)); if (!w.small) put(x + 1, y, dim("#6a6f8d", x, y)); } const R = w.small ? 2 : 4; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const r = Math.hypot(i, j) + noise(i * 7 + j * 3, 5) * .9; if (r <= R + .3) put(x + i, y + j, dim(i + j > R * .7 ? "#d9a21f" : i + j < -R * .5 ? "#fff0a0" : "#ffd23a", x, y)); } if (e < 0) w.tip = [x, y]; }
  for (let y = Math.max(0, g.y0 - 1); y < Math.min(H, g.gy + 2); y++) for (let x = Math.max(0, g.x0 - 6); x < Math.min(W, g.x1 + 7); x++) { if (x === g.px + 4 && y >= g.py + 4 && y < g.py + g.ph - 4) x = g.px + g.pw - 4; const i = y * W + x, kind = set.k[i]; if (!kind) continue; const X = x + sx, Y = y + sy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = (Y * W + X) * 4; let R = 1, G = 1, L = 1; if (kind === BODY) { const B = B4[(y & 3) * 4 + (x & 3)], a = Math.floor(st[i] * s.lit * S + B) / S, c = near(x), fl = w.fire ? Math.floor(fire * .6 * Math.exp(-(x - g.x0) / 34) * clamp((y - g.py) / g.ph * 1.2) * S + B) / S : 0; R = .62 + a * c[0] + fl; G = .6 + a * c[1] + fl * .5; L = .76 + a * c[2] + fl * .1; } d[o] = set.c[i * 3] * R; d[o + 1] = set.c[i * 3 + 1] * G; d[o + 2] = set.c[i * 3 + 2] * L; d[o + 3] = 255; }
  for (const [x, y] of g.line) put(x + sx, y + sy, s.point ? "#fff200" : s.lit > .05 ? "#ffffff" : "#8f93b5");
  // Earmuffs, over its ears or pushed up.
  const my = g.py + g.ph * .46 - w.muff * 0 - (1 - w.muff) * (g.ph * .46 + (w.small ? 4 : 5)); for (const e of [-1, 1]) { const mx = (e < 0 ? g.x0 - 4 * k : g.x1 + 3 * k) + sx, rx = 12 * k, ry = 27 * k; if (w.muff > .1) for (let y = g.y0 + 2; y < my; y++) for (let i = 0; i < 3 * k; i++) put((e < 0 ? g.x0 - 1 - i : g.x1 + i) + sx, y + sy, tone(i ? "#c9cbe0" : "#7a7f9e", mx, y));
    for (let j = -ry - 1; j <= ry + 1; j++) for (let i = -rx - 1; i <= rx + 1; i++) { const r = Math.hypot(i / rx, j / ry) + (noise((i * 5 | 0) + (j | 0) * 13, 6) - .5) * .2; if (r > 1) continue; const l = i / rx * .55 + j / ry * .75 + (noise((i | 0) + (j | 0) * 9, 8) - .3) * .7; put(mx + i, my + sy + j, tone(r > .9 ? "#a83a60" : l < -.35 ? "#ffc2d2" : l < .45 ? "#ff8fab" : "#dc6388", mx + i, my + j)); } } w.muffY = my;
  // Snow on top, as deep as you've left it alone.
  w.cap.forEach((h, i) => { for (let j = 0; j < h; j++) { const x = g.x0 + 3 + i, y = g.y0 - j; put(x + sx, y + sy, dim(j === 0 && noise(i, 41) > .5 || (w.cap[i + 1] ?? 0) < j ? SNOW2 : SNOW, x, y, .0)); } if (h > 3 && noise(i >> 1, 42) > .62) for (let j = 1; j < 2 + noise(i, 43) * 3; j++) put(g.x0 + 3 + i + sx, g.y0 + j + sy, dim(SNOW2, g.x0 + i, g.y0)); });
  // Somebody's asleep up there.
  if (s.dog && !w.small) { const X = Math.round(g.x1 - (g.x1 - g.x0) * .26), i0 = X - g.x0 - 3, Y = g.y0 - Math.min(...w.cap.slice(i0 + 4, i0 + 34)) - 17 + sy, br = Math.sin(t * 1.5) > .2 ? 1 : 0; const lit = (c, x, y) => rgb(c).map((v, n) => v * [.86, .87, .98][n]); for (const [x, y, c] of DOG.px) put(X + x + sx, Y + y + (y < 7 && x < 20 && br ? 1 : 0), lit(c)); for (const [x, y] of s.dog === 2 ? DOG.open : DOG.eye) put(X + x + sx, Y + y, INK); if (s.dog === 1) for (let n = 0; n < 2; n++) { const u = (t * .3 + n * .5) % 1; Z.forEach((row, y) => [...row].forEach((c, x) => c === "#" && put(X + 38 + u * 8 + x + sx, Y - u * 16 + y, "#dfe8fb", 1 - u))); } w.dogAt = [X, Y - 2, DOG.W, DOG.H + 2]; } else w.dogAt = null;
  // The ends of its scarf in the wind.
  const tx = g.x0 + (g.x1 - g.x0) * .3 + sx, ty = g.scarfY + 1 + sy; for (const [q, len, wd, off] of [[0, 27 * k, 10 * k, 0], [1, 20 * k, 8 * k, 9 * k]]) for (let j = 0; j < len; j++) { const sh = Math.round(Math.sin(t * 2.4 + j * .28 + q) * j * .11 + j * s.wind * .5), stripe = (j / k | 0) % 9 > 5; for (let i = 0; i < wd; i++) { if (j > len - 3 && (i & 1)) continue; put(tx + off + i + sh, ty + j, tone(i === 0 || i >= wd - 1 ? stripe ? "#cdbb90" : "#8a1f1c" : stripe ? (i + j & 1 ? "#fff3d8" : "#e2d2ac") : i + j & 1 ? "#d8402f" : "#b83026", tx, ty + j)); } }
  for (let j = -1; j < g.scarfH + 1; j++) for (let i = -2; i < 16 * k; i++) put(tx + i + 1, ty + j - 1, tone(i < -1 || i > 15 * k - 1 ? "#8a1f1c" : j < 1 ? "#f0604c" : (i + j) & 1 ? "#d8402f" : "#c4362a", tx, ty));
  for (let x = 0; x < W; x++) for (let j = 0; j < w.pile[x] / 2; j++) put(x, g.gy + 4 - j, dim(j ? SNOW : SNOW2, x, g.gy, .5));
  for (const b of w.bits) { const c = dim(b.c ?? SNOW, b.x, b.y, .35); put(b.x, b.y, c); if (b.big) { put(b.x + 1, b.y, c); put(b.x, b.y + 1, c); put(b.x + 1, b.y + 1, dim(SNOW2, b.x, b.y, .35)); } }
  return out;
}
/** Lets things fall; snow lands in front of it and stays a while. */
function moveBits(w, dt) { w.bits = w.bits.filter((b) => { b.vy += 230 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < b.floor) return true; if (b.stay) { const x = b.x | 0; if (w.pile[x] < 9) w.pile[x] += 1; } return false; }); }
/** Knocks some of the snow off its head. */
function knock(w, much) { const { g, cap } = w; for (let i = 0; i < cap.length; i++) { const lose = noise(i >> 3, performance.now() | 0) < much ? 1 + Math.random() * 3 | 0 : 0; for (let j = 0; j < lose && cap[i] > 1; j++) { cap[i]--; if (Math.random() < .5) w.bits.push({ x: g.x0 + 3 + i, y: g.y0 - cap[i], vx: (Math.random() - .5) * 50, vy: -30 - Math.random() * 40, floor: g.gy + 2 + Math.random() * 8, stay: 1 }); } } }
function shakeTree(w, n) { const T = w.trees[n], L = w.room; if (!T || performance.now() < T.off) return false; T.off = performance.now() + 16000; for (const [x, y, sc, c] of T.snow) { if (x < 0 || y < 0 || x >= w.W || y >= w.H) continue; const i = (y * w.W + x) * 3, v = rgb(sc); if (L.c[i] !== v[0] || L.c[i + 2] !== v[2] || Math.random() < .2) continue; const b = rgb(c); L.c[i] = b[0]; L.c[i + 1] = b[1]; L.c[i + 2] = b[2]; if (Math.random() < .13) w.bits.push({ x, y, vx: (Math.random() - .5) * 24, vy: Math.random() * 20, floor: T.base + Math.random() * 6, big: Math.random() < .4 }); } T.bare = T.snow.slice(); return true; }
/** Snow settling again, on its head and in the trees. */
function settle(w) { for (let n = 0; n < w.cap.length / 60; n++) { const i = Math.random() * w.cap.length | 0; if (w.cap[i] < w.full[i] + 3 && (w.cap[i - 1] ?? 9) >= w.cap[i] && (w.cap[i + 1] ?? 9) >= w.cap[i]) w.cap[i]++; } for (let n = 0; n < 6; n++) { const x = Math.random() * w.W | 0; if (w.pile[x]) w.pile[x]--; }
  for (const T of w.trees) if (T.bare?.length && performance.now() > T.off - 12000) for (let n = 0; n < 60 && T.bare.length; n++) { const [x, y, sc] = T.bare.splice(Math.random() * T.bare.length | 0, 1)[0]; if (x < 0 || y < 0 || x >= w.W || y >= w.H || w.room.k[y * w.W + x] !== THING) continue; const i = (y * w.W + x) * 3, v = rgb(sc); if (w.room.c[i + 2] > 150) continue; w.room.c[i] = v[0]; w.room.c[i + 1] = v[1]; w.room.c[i + 2] = v[2]; } }
