// Three takes on the Hollow's Eve TV, all in the theme's own hand (its pumpkins, trees, ghost and cat). Each is a 1600 x 900
// picture: `back` behind the TV's picture, `front` over it (its edge, whatever stands in front), and where the picture goes.
// (blackCat, moon, moonBats and ironFence are let out of scene.ts by build.mjs.)
// @ts-expect-error see above
import { blackCat, moon, moonBats, ironFence } from "../../../src/theme/hollow/scene";
import { C, ghostShape } from "../../../src/theme/hollow/art";
import { drawPumpkin, pumpkinDefs, type PumpkinSpec } from "../../../src/theme/hollow/pumpkins";
import { faceTree, farTree, owlTree, spiralTree, swingTree } from "../../../src/theme/hollow/trees";
import { house } from "../../../src/theme/hollow/house";
import { tombstone, type Stone } from "../../../src/theme/hollow/tombstones";
import { tuft } from "../../../src/theme/hollow/grass";

export interface Look { id: string; name: string; back: string; front: string; box: [number, number, number, number]; clip: string; css: string }
const BLACK = "#0d0712", RIM = "#43345f", EDGE = "#6a5288";
const rnd = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const n = (v: number) => v.toFixed(1);
const defs = (id: string, more = "") => `<defs>
  <radialGradient id="${id}moon-glow"><stop offset="0" stop-color="#ffe4a3" stop-opacity=".35"/><stop offset=".45" stop-color="#ffb35c" stop-opacity=".12"/><stop offset="1" stop-color="#ff8a2e" stop-opacity="0"/></radialGradient>
  <radialGradient id="${id}moon" cx=".4" cy=".38"><stop offset="0" stop-color="#fff2c9"/><stop offset=".7" stop-color="#f6d98a"/><stop offset="1" stop-color="#e9b862"/></radialGradient>
  <radialGradient id="${id}fog"><stop offset="0" stop-color="#c8b4e6" stop-opacity=".16"/><stop offset="1" stop-color="#c8b4e6" stop-opacity="0"/></radialGradient>
  <radialGradient id="${id}light"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".45"/><stop offset="1" stop-color="#ff7518" stop-opacity="0"/></radialGradient>
  <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0710"/><stop offset=".6" stop-color="#1a1029"/><stop offset="1" stop-color="#33204a"/></linearGradient>
  ${pumpkinDefs(id)}${more}
  <filter id="${id}glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${body}</svg>`;
const at = (x: number, y: number, s: number, body: string, more = "") => `<g transform="translate(${x} ${y}) scale(${s})" ${more}>${body}</g>`;
const pk = (id: string, x: number, y: number, spec: PumpkinSpec, warm: [number, number] = [0, 0]) => drawPumpkin(id, x, y, spec, { warm });
const stars = (seed: number, count: number, y: number) => { const r = rnd(seed); let s = ""; for (let i = 0; i < count; i++) s += `<circle class="${r() < .3 ? "tw" : ""}" style="animation-delay:${n(-r() * 5)}s" cx="${n(r() * 1600)}" cy="${n(r() * y)}" r="${n(.6 + r() * 1.3)}" fill="#efe4ff" opacity="${n(.25 + r() * .6)}"/>`; return s; };
const grass = (seed: number, y: number, from = 0, to = 1600, color = "#07040a", h = 16) => { const r = rnd(seed); let s = ""; for (let x = from + r() * 20; x < to; x += 10 + r() * 34) s += tuft(r, x, y + r() * 6, h * (.6 + r() * .7), color, [], false); return s; };
const web = (x: number, y: number, a0: number, a1: number, r: number) => { let s = ""; const k = 6; const p = (i: number, q: number) => { const a = a0 + (a1 - a0) * i / k; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
  for (let i = 0; i <= k; i++) { const [a, b] = p(i, r * (i % 2 ? 1 : .88)); s += `M${n(x)} ${n(y)}L${n(a)} ${n(b)}`; }
  for (let j = 1; j < 6; j++) for (let i = 0; i < k; i++) { const q = r * j / 6.2, [a, b] = p(i, q), [c, d] = p(i + 1, q), [e, f] = p(i + .5, q * .86); s += `M${n(a)} ${n(b)}Q${n(e)} ${n(f)} ${n(c)} ${n(d)}`; } return `<path d="${s}" stroke="#b9a7dc" stroke-width="1.3" fill="none" opacity=".42"/>`; };
/** A candle as the theme draws them, h tall. */
const candle = (id: string, x: number, y: number, w: number, h: number) => `<circle cx="${x}" cy="${y - h - 14}" r="${70 + w}" fill="url(#${id}light)"/><path d="M${x - w / 2} ${y}V${y - h}Q${x} ${y - h - 7} ${x + w / 2} ${y - h}V${y}Z" fill="#f3e6c8"/><path d="M${x + w * .16} ${y}V${y - h - 2}L${x + w / 2} ${y - h}V${y}Z" fill="#cdb78d"/>` +
  `<path d="M${x - w / 2 - 2} ${y - h + 3}Q${x} ${y - h - 10} ${x + w / 2 + 2} ${y - h + 3}q1 ${h * .45} -4 ${h * .45}t-4 -${h * .3}q-3 ${h * .2} -6 0t-6 ${h * .5}q-5 0 -5 -${h * .4}t-${w * .2} 0Z" fill="#fff6dd"/><path d="M${x} ${y - h - 4}v-8" stroke="#2a1a10" stroke-width="2.4"/>` +
  `<g class="flame" style="animation-delay:${n(-x % 3)}s"><path d="M${x} ${y - h - 46}C${x + 5} ${y - h - 32} ${x + 11} ${y - h - 24} ${x + 9} ${y - h - 15}A9 9 0 0 1 ${x - 9} ${y - h - 15}C${x - 11} ${y - h - 25} ${x - 3} ${y - h - 32} ${x} ${y - h - 46}Z" fill="#ff8f22"/><path d="M${x} ${y - h - 32}C${x + 6} ${y - h - 20} ${x + 6} ${y - h - 12} ${x} ${y - h - 9}C${x - 6} ${y - h - 12} ${x - 6} ${y - h - 20} ${x} ${y - h - 32}Z" fill="#ffe58d"/></g>`;
const arch = (x: number, y: number, w: number, h: number) => `M${n(x - w / 2)} ${n(y)}V${n(y - h * .5)}Q${n(x - w / 2)} ${n(y - h * .8)} ${n(x)} ${n(y - h)}Q${n(x + w / 2)} ${n(y - h * .8)} ${n(x + w / 2)} ${n(y - h * .5)}V${n(y)}Z`;
const lit = (id: string, x: number, y: number, w: number, h: number, cls = "") => `<path class="${cls}" d="${arch(x, y, w, h)}" fill="#ffb347" filter="url(#${id}glow)"/><path d="M${x} ${y}V${y - h}M${x - w / 2} ${n(y - h * .42)}H${x + w / 2}" stroke="${BLACK}" stroke-width="3"/><path d="${arch(x, y, w, h)}" fill="none" stroke="${BLACK}" stroke-width="4"/>`;
const eye = (x: number, y: number, r: number, a: string, b: string, act: string) => `<g class="eye" data-act="${act}" data-r="${r * .24}"><circle cx="${x}" cy="${y}" r="${r + 9}" fill="#8a5223" stroke="${BLACK}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${r + 3}" fill="none" stroke="#d79a4b" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${r}" fill="#f7ecd2"/><g class="iris"><circle cx="${x}" cy="${y}" r="${r * .62}" fill="${b}"/><circle cx="${x}" cy="${y}" r="${r * .5}" fill="${a}"/><ellipse cx="${x}" cy="${y}" rx="${r * .11}" ry="${r * .42}" fill="#120608"/></g><circle cx="${x - r * .34}" cy="${y - r * .4}" r="${r * .15}" fill="#fff"/><path class="lid" d="M${x - r - 1} ${y}A${r + 1} ${r + 1} 0 0 1 ${x + r + 1} ${y}Z" fill="#3d2450" stroke="${BLACK}" stroke-width="2"/><path class="lid lid--b" d="M${x - r - 1} ${y}A${r + 1} ${r + 1} 0 0 0 ${x + r + 1} ${y}Z" fill="#33203f" stroke="${BLACK}" stroke-width="2"/></g>`;
/** A rounded rectangle whose lines aren't quite straight. */
const wonky = (x: number, y: number, w: number, h: number, r: number, k: number) => `M${x + r} ${y + k}Q${x + w * .5} ${y - k} ${x + w - r} ${y + k * .4}Q${x + w} ${y} ${x + w - k * .3} ${y + r}Q${x + w + k} ${y + h * .5} ${x + w - k * .5} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h - k * .4}Q${x + w * .5} ${y + h + k} ${x + r} ${y + h - k * .3}Q${x} ${y + h} ${x + k * .5} ${y + h - r}Q${x - k} ${y + h * .5} ${x + k * .4} ${y + r}Q${x} ${y} ${x + r} ${y + k}Z`;

/* ---------- 1. The attic, drawn ---------- */
function attic(): Look {
  const id = "a-", box: Look["box"] = [290, 178, 1020, 574], r = rnd(5);
  let s = defs(id, `<linearGradient id="a-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2b56"/><stop offset="1" stop-color="#2a1836"/></linearGradient><linearGradient id="a-ray" x1="0" y1="0" x2="1" y2=".5"><stop offset="0" stop-color="#a99be0" stop-opacity=".3"/><stop offset="1" stop-color="#a99be0" stop-opacity="0"/></linearGradient>`);
  s += `<rect width="1600" height="900" fill="#1c1229"/>`;
  for (let x = -20, i = 0; x < 1600; i++) { const w = 70 + r() * 50; s += `<rect x="${n(x)}" y="0" width="${n(w)}" height="850" fill="${["#21152f", "#1d122a", "#251835"][i % 3]}" stroke="${BLACK}" stroke-width="4"/>`; if (r() < .6) { const ky = 80 + r() * 640; s += `<ellipse cx="${n(x + w / 2)}" cy="${n(ky)}" rx="7" ry="12" fill="none" stroke="#150c1e" stroke-width="3"/><path d="M${n(x + w / 2 - 16)} ${n(ky - 50)}q-6 50 0 100M${n(x + w / 2 + 16)} ${n(ky - 60)}q6 60 0 120" stroke="#150c1e" stroke-width="2" fill="none"/>`; } x += w; }
  s += `<path d="M-20 70L340 -40H250L-20 20ZM1620 70L1260 -40H1350L1620 20Z" fill="#140b1d" stroke="${RIM}" stroke-width="3"/><rect x="-10" y="846" width="1620" height="60" fill="#140b1d"/><path d="M0 848H1600" stroke="${RIM}" stroke-width="3"/>`;
  // The window, with the moon and the bats in it.
  s += `<clipPath id="a-win"><path d="${arch(116, 560, 160, 400)}"/></clipPath><g clip-path="url(#a-win)"><rect x="20" y="140" width="200" height="440" fill="#2c2050"/>${moon(id, 128, 288, 50)}${moonBats(150, 300)}<path d="M20 500Q80 450 130 480T220 460V580H20Z" fill="#140b1d"/>${farTree(84, 500, 120, 5)}</g>`;
  s += `<path d="${arch(116, 560, 160, 400)}" fill="none" stroke="#120a19" stroke-width="16"/><path d="${arch(116, 560, 176, 416)}" fill="none" stroke="${RIM}" stroke-width="3"/><path d="M116 160V560M36 340H196M36 455H196" stroke="#120a19" stroke-width="9"/><rect x="14" y="556" width="204" height="18" rx="4" fill="#2c1c3a" stroke="${RIM}" stroke-width="3"/>`;
  // Somebody's portrait, whose eyes aren't painted.
  s += `<g transform="rotate(3 1490 330)"><rect x="1418" y="220" width="146" height="190" rx="8" fill="#8a5223" stroke="${BLACK}" stroke-width="5"/><rect x="1432" y="234" width="118" height="162" fill="#2a1c40" stroke="#d79a4b" stroke-width="2.5"/>${drawPumpkin(id, 1491, 372, { size: 84, face: "vampire", palette: "goblin", stem: "tall", unlit: true }, { ground: false, night: true })}<path d="M1440 396Q1450 366 1491 370Q1532 366 1542 396Z" fill="#120a19"/><path d="M1478 372L1491 382L1504 372V394L1491 384L1478 394Z" fill="#b8262f"/><g class="iris" data-r="3"><circle cx="1478" cy="327" r="3.6" fill="#ffd36b"/><circle cx="1504" cy="327" r="3.6" fill="#ffd36b"/></g></g><path d="M1491 222L1500 190" stroke="${BLACK}" stroke-width="3"/>` + web(1600, 0, Math.PI / 2, Math.PI, 190);
  // The hand, round the back of it.
  // The cabinet: a gable with lit windows, two crooked spires, claw feet.
  const wood = `fill="url(#a-wood)" stroke="${BLACK}" stroke-width="6" stroke-linejoin="round"`;
  s += `<path d="M262 836q-40 6 -48 34h34l8-14 8 14h34l8-34ZM1338 836q40 6 48 34h-34l-8-14-8 14h-34l-8-34Z" ${wood}/>`;
  for (const m of [1, -1]) { const X = (x: number) => 800 + m * (x - 800); s += `<path d="M${X(214)} 160L${X(222)} 88Q${X(232)} 40 ${X(212)} 4Q${X(262)} 34 ${X(270)} 88L${X(280)} 160Z" ${wood}/><path d="M${X(222)} 90H${X(270)}M${X(224)} 68L${X(266)} 72M${X(230)} 48L${X(256)} 50" stroke="${EDGE}" stroke-width="3"/>`; }
  s += `<path d="M262 160Q520 130 650 74Q740 34 800 -26Q860 34 950 74Q1080 130 1338 160Z" ${wood}/><path d="M280 152Q530 122 660 66Q742 30 800 -22Q858 30 940 66Q1070 122 1320 152" fill="none" stroke="${EDGE}" stroke-width="3"/>`;
  for (const [x, w, h] of [[690, 24, 44], [724, 26, 58], [876, 26, 58], [910, 24, 44]]) s += lit(id, x, 138, w, h, "he-flicker he-flicker--slow");
  s += `<circle cx="800" cy="98" r="32" fill="#ffb347" filter="url(#a-glow)"/><g stroke="${BLACK}" stroke-width="4">${[0, 45, 90, 135].map((a) => `<path d="M768 98H832" transform="rotate(${a} 800 98)"/>`).join("")}</g><circle cx="800" cy="98" r="9" fill="#ff7518" stroke="${BLACK}" stroke-width="4"/><circle cx="800" cy="98" r="34" fill="none" stroke="${BLACK}" stroke-width="6"/>`;
  s += `<path d="${wonky(206, 142, 1188, 716, 34, 6)}" ${wood}/><path d="${wonky(218, 154, 1164, 692, 28, 5)}" fill="none" stroke="${EDGE}" stroke-width="2.5" opacity=".7"/>`;
  s += `<path d="M232 300q8 100 0 220M1368 280q-8 120 0 260M236 600q6 60 0 120M1364 610q-6 60 0 110" stroke="#21122c" stroke-width="4" fill="none"/>`;
  s += `<path d="${wonky(262, 152, 1076, 626, 46, 5)}" fill="#8a5223" stroke="${BLACK}" stroke-width="6"/><path d="${wonky(268, 158, 1064, 614, 42, 5)}" fill="none" stroke="#d79a4b" stroke-width="3"/>`;
  let front = `<defs>${""}</defs><path d="${wonky(...box, 40, 5)}" fill="none" stroke="${BLACK}" stroke-width="12"/><path d="${wonky(box[0] + 9, box[1] + 9, box[2] - 18, box[3] - 18, 34, 5)}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="10"/>`;
  front += `<path d="M330 214Q420 196 560 198L470 330Q360 320 322 380Q312 280 330 214Z" fill="#fff" opacity=".05"/>`;
  // Below the picture.
  front += `<g class="door" data-act="door"><rect x="286" y="786" width="230" height="52" rx="6" fill="#33203f" stroke="${BLACK}" stroke-width="4"/><text x="312" y="822" font-family="Fell" font-size="29" fill="#ffb35c">Options</text><circle cx="484" cy="812" r="11" fill="none" stroke="#d79a4b" stroke-width="4"/></g>`;
  for (let i = 0; i < 9; i++) front += lit(id, 640 + i * 40, 836, 22, 42);
  front += eye(1156, 812, 25, "#ff9a2b", "#c4480a", "next") + eye(1244, 812, 21, "#9cff3a", "#3f7d12", "power");
  for (const [x, w, h] of [[300, 26, 34], [340, 32, 62], [378, 24, 26], [1226, 24, 28], [1264, 32, 58], [1300, 26, 38]]) front += candle(id, x, 152, w, h);
  front += web(1316, 176, Math.PI / 2, Math.PI, 110) + web(284, 758, -Math.PI / 2, 0, 90);
  front += at(486, 146, 2.7, blackCat("ac", 0, 0));
  let hand = ""; for (let i = 0; i < 4; i++) { const y = 420 + i * 38, l = [66, 88, 84, 58][i]; hand += `<path d="M1412 ${y + 26}Q1410 ${y + 4} ${1396 - l * .3} ${y + 2}L${1396 - l} ${y + 12}" stroke="${BLACK}" stroke-width="24" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M1412 ${y + 26}Q1410 ${y + 4} ${1396 - l * .3} ${y + 2}L${1396 - l} ${y + 12}" stroke="${C.bone}" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${1396 - l * .34}" cy="${y + 2}" r="10" fill="${C.bone}" stroke="${BLACK}" stroke-width="3"/>`; }
  front += `<g class="hand">${hand}</g>`;
  const book = (x: number, y: number, w: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="26" rx="4" fill="${c}" stroke="${BLACK}" stroke-width="4"/><path d="M${x + 16} ${y + 3}V${y + 23}M${x + w - 22} ${y + 3}V${y + 23}" stroke="#d79a4b" stroke-width="3"/>`;
  front += book(28, 866, 190, "#5a2440") + book(44, 840, 160, "#274a3c") + pk(id, 122, 842, { size: 164, face: "classic", stem: "curly", squat: .82, extras: ["leaf"] }) + pk(id, 1500, 886, { size: 150, face: "goofy", palette: "deep", stem: "bent", squat: .9 }) + pk(id, 1402, 892, { size: 66, face: "sleepy", palette: "pale", squat: .8 });
  return { id: "attic", name: "The attic, drawn", back: svg(s), front: svg(defs("a-") + front), box, clip: wonky(0, 0, box[2], box[3], 40, 5), css: "" };
}

/* ---------- 2. The big pumpkin ---------- */
function big(): Look {
  const id = "p-", box: Look["box"] = [322, 246, 956, 538];
  let s = defs(id, `<radialGradient id="p-body" cx=".5" cy=".42" r=".6"><stop offset=".5" stop-color="#1a0620" stop-opacity="0"/><stop offset="1" stop-color="#2a0820" stop-opacity=".78"/></radialGradient>`);
  s += `<rect width="1600" height="900" fill="url(#p-sky)"/>${stars(9, 90, 420)}${moon(id, 176, 190, 96)}${moonBats(200, 190)}`;
  s += `<path d="M0 640Q260 520 520 620T1000 600T1600 520V900H0Z" fill="#1b1026"/><path d="M1180 700Q1330 470 1500 456T1700 520V900H1180Z" fill="#140b1d"/>`;
  s += at(1486, 470, 2.05, house(id, 0, 0)) + owlTree(74, 720, 420) + swingTree(1330, 640, 210) + farTree(330, 600, 130, 3);
  s += at(0, 0, 1, `<g transform="translate(0 -20) scale(2.6)">${ironFence(-6, 640, 290)}</g>`);
  s += `<path d="M0 730Q300 700 700 726T1600 706V900H0Z" fill="#120a17"/>`;
  const stones: [number, number, Stone, number, number][] = [[40, 800, "gothic", 130, -3], [1556, 806, "cat", 104, 5], [1470, 776, "ivyCross", 104, -5]];
  stones.forEach(([x, y, k, h, t], i) => (s += tombstone(k, x, y, h, t, id, i)));
  s += `<g class="peek">${at(1400, 150, 3.9, ghostShape(), 'opacity=".95"')}</g>`;
  s += `<ellipse cx="800" cy="876" rx="800" ry="70" fill="#05020a" opacity=".6"/>` + drawPumpkin(id, 800, 878, { size: 1330, palette: "deep", ribs: 7, squat: .565, stem: "short" }, { ground: false, night: false }).replace(/<g class="he-pumpkin__stem">.*?<\/g>/s, "");
  const W = 1330, H = W * .565, y = 878; let out = ""; for (let i = -3; i <= 3; i++) { const a = Math.abs(i / 3), ry = (H / 2) * (.88 + .12 * (1 - a)); out += `<ellipse cx="${800 + i / 3 * W * .35}" cy="${y - ry}" rx="${W * (.25 - .06 * a)}" ry="${ry}"/>`; }
  s += `<clipPath id="p-out">${out}</clipPath><g clip-path="url(#p-out)"><rect width="1600" height="900" fill="url(#p-body)"/><ellipse cx="420" cy="190" rx="260" ry="46" transform="rotate(-14 420 190)" fill="#ffd9a0" opacity=".2"/></g>`;
  s += `<path d="M728 166C752 150 760 110 752 70C748 40 770 6 812 -14L872 8C842 26 836 52 842 84C848 122 858 150 884 166Q806 190 728 166Z" fill="url(#p-stem)" stroke="#2a3312" stroke-width="5" stroke-linejoin="round"/><path d="M774 160C790 120 784 70 794 30M812 164C818 120 806 70 822 24M846 160C832 120 822 80 836 40" stroke="#36431a" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/><path d="M846 96C910 70 950 96 934 126C922 146 894 134 906 116" stroke="#5f7a2c" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  // The lid, light leaking out along the cut.
  const lid = "M560 186L604 214L650 200L700 224L752 206L800 228L850 206L902 224L950 200L996 214L1040 186";
  s += `<path d="${lid}" stroke="#5a1c04" stroke-width="16" fill="none" stroke-linejoin="round"/><path class="he-flicker" d="${lid}" stroke="#ffd47a" stroke-width="7" fill="none" stroke-linejoin="round" filter="url(#p-glow)"/>`;
  // Two dead twigs for an aerial.
  s += `<g stroke="#2a1a33" stroke-width="9" fill="none" stroke-linecap="round"><path d="M768 60Q700 46 652 -14M706 28L668 40M690 10L694 -20M838 50Q900 40 934 -20M886 26L926 32"/></g>`;
  // Carved: the picture's hole, with the thick of the pumpkin showing.
  const cut = wonky(box[0] - 28, box[1] - 26, box[2] + 56, box[3] + 52, 54, 11);
  s += `<path d="${cut}" fill="#5a1c04"/><path d="${wonky(box[0] - 20, box[1] - 18, box[2] + 40, box[3] + 38, 48, 10)}" fill="#ffbe6a"/><path d="${wonky(box[0] - 20, box[1] - 6, box[2] + 40, box[3] + 26, 48, 9)}" fill="#e8893a"/>`;
  let front = `<path d="${wonky(...box, 42, 8)}" fill="none" stroke="#4a1503" stroke-width="9"/>`;
  // A grin under it, for the sound; its eyes are the dials.
  let teeth = ""; for (let i = -4; i <= 4; i++) { const x = 800 + i * 44, d = Math.abs(i) * -3; teeth += `<path d="M${x - 17} ${824 + d}L${x + 17} ${824 + d}L${x + 4} ${850 + d}L${x - 4} ${850 + d}Z"/>`; }
  front += `<g fill="none" stroke="#5a1c04" stroke-width="10" stroke-linejoin="round">${teeth}</g><g class="he-flicker he-flicker--slow" fill="url(#p-carve)" stroke="#ffd98a" stroke-width="2.5" stroke-linejoin="round">${teeth}</g>`;
  front += eye(1064, 832, 23, "#ff9a2b", "#c4480a", "next") + eye(1136, 824, 19, "#9cff3a", "#3f7d12", "power");
  front += `<g class="door" data-act="door"><path d="M448 806L590 816L586 852L454 842Z" fill="#b84a0b" stroke="#5a1c04" stroke-width="5" stroke-linejoin="round"/><text x="468" y="838" transform="rotate(4 468 838)" font-family="Fell" font-size="28" fill="#ffe08f">Options</text></g>`;
  // The vine it's plugged in by, and everyone who came to watch.
  front += `<path d="M1460 900C1420 850 1500 820 1470 770S1540 720 1600 730" stroke="${C.vine}" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M0 846C80 800 150 880 230 850" stroke="${C.vine}" stroke-width="12" fill="none" stroke-linecap="round"/>`;
  front += pk(id, 92, 874, { size: 176, face: "surprised", stem: "curly", squat: .86, extras: ["leaf"] }) + pk(id, 226, 892, { size: 104, face: "cute", palette: "ghost", squat: .8 }) + pk(id, 330, 900, { size: 66, palette: "goblin", extras: ["warts"], squat: .9 }) +
    pk(id, 1512, 882, { size: 168, face: "wink", palette: "deep", squat: .84, extras: ["candle"] }) + pk(id, 1392, 894, { size: 96, face: "cat", palette: "pale", squat: .86 }) + pk(id, 1306, 900, { size: 56, face: "sleepy", stem: "bent", squat: .8 });
  front += at(1010, 178, 2.9, blackCat("pc", 0, 0)) + grass(21, 902, 0, 1600, "#07040a", 26);
  return { id: "big", name: "The big pumpkin", back: svg(s), front: svg(defs(id) + front), box, clip: wonky(0, 0, box[2], box[3], 42, 8), css: "" };
}

/* ---------- 3. The ghost's own cinema ---------- */
function sheet(): Look {
  const id = "g-", box: Look["box"] = [308, 190, 984, 554];
  let s = defs(id, `<linearGradient id="g-sheet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4efff"/><stop offset=".6" stop-color="#cfc2ea"/><stop offset="1" stop-color="#9a8bc0"/></linearGradient>`);
  s += `<rect width="1600" height="900" fill="url(#g-sky)"/>${stars(4, 120, 560)}${moon(id, 1420, 150, 74)}${moonBats(1440, 150)}<path d="M0 620Q300 540 700 610T1600 560V900H0Z" fill="#1b1026"/>`;
  s += farTree(260, 610, 150, 2) + farTree(1330, 590, 170, 9) + `<g transform="translate(0 0) scale(2.4)">${ironFence(-6, 700, 292)}</g><path d="M0 700Q400 670 800 694T1600 676V900H0Z" fill="#120a17"/>`;
  s += owlTree(118, 800, 690) + faceTree(1500, 800, 620);
  // His sheet, pulled wide between the trees, his face at the top of it.
  const body = "M250 214C330 190 420 186 520 176C620 164 650 128 676 84C704 34 744 12 800 12C856 12 896 34 924 84C950 128 980 164 1080 176C1180 186 1270 190 1350 214C1372 330 1340 480 1356 640C1362 706 1352 764 1366 806L1290 776L1216 818L1140 780L1062 822L984 782L904 826L824 784L744 826L664 782L586 822L508 780L432 818L356 776L236 808C250 740 238 680 246 620C260 480 232 330 250 214Z";
  s += `<g class="cloth">${[1, -1].map((m) => { const X = (x: number) => (m > 0 ? x : 1600 - x); return `<path d="M${X(300)} 196C${X(250)} 190 ${X(200)} 170 ${X(150)} 150L${X(136)} 176C${X(190)} 220 ${X(230)} 260 ${X(256)} 330Z" fill="#d9cdf2" stroke="${C.ghostEdge}" stroke-width="5" stroke-linejoin="round"/><path d="M${X(146)} 146C${X(120)} 116 ${X(92)} 130 ${X(98)} 152C${X(76)} 160 ${X(82)} 192 ${X(108)} 186L${X(140)} 178Z" fill="#efe8ff" stroke="${C.ghostEdge}" stroke-width="5" stroke-linejoin="round"/><path d="M${X(140)} 142Q${X(126)} 162 ${X(132)} 184" stroke="#8c7cb4" stroke-width="6" fill="none" stroke-linecap="round"/>`; }).join("")}<path d="${body}" fill="url(#g-sheet)" stroke="${C.ghostEdge}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `<path d="M300 250Q286 480 296 740M1300 250Q1316 480 1304 740M432 818Q430 780 436 752M586 822Q590 784 584 752M744 826Q742 786 748 752M904 826Q908 786 900 752M1062 822Q1060 786 1066 752M1216 818Q1220 780 1212 752" stroke="#8c7cb4" stroke-width="4" fill="none" stroke-linecap="round" opacity=".6"/>`;
  s += `<g class="face"><g class="blinks"><ellipse cx="760" cy="82" rx="13" ry="18" fill="#1a1024"/><ellipse cx="840" cy="82" rx="13" ry="18" fill="#1a1024"/><circle cx="764" cy="75" r="4.5" fill="#fff"/><circle cx="844" cy="75" r="4.5" fill="#fff"/></g><ellipse class="mouth" cx="800" cy="128" rx="13" ry="16" fill="#1a1024"/><ellipse cx="732" cy="114" rx="15" ry="9" fill="#ffb3c7" opacity=".75"/><ellipse cx="868" cy="114" rx="15" ry="9" fill="#ffb3c7" opacity=".75"/></g></g>`;
  let front = `<path d="${wonky(...box, 16, 7)}" fill="none" stroke="#9b8cc4" stroke-width="5" opacity=".8"/>`;
  // Everybody in front of it, from behind, with the picture round their edges.
  const dark = (inner: string) => `<g class="row">${inner}</g>`;
  let row = `<path d="M0 846Q400 826 800 842T1600 834V900H0Z" fill="#0b0612"/>`;
  const stones: [number, number, Stone, number, number][] = [[180, 880, "plain", 118, -4], [330, 888, "cat", 100, 3], [1270, 884, "plain", 112, 4], [1420, 884, "gothic", 134, -2]];
  stones.forEach(([x, y, k, h, t], i) => (row += tombstone(k, x, y, h, t, id, i)));
  const back = (x: number, y: number, size: number, extras: PumpkinSpec["extras"] = [], palette: PumpkinSpec["palette"] = "deep") => drawPumpkin(id, x, y, { size, palette, extras, squat: .84, stem: "bent" }, { ground: false, night: true });
  row += back(66, 896, 130, [], "orange") + back(464, 902, 104, ["bow"], "pale") + back(596, 906, 90, [], "deep") + back(1010, 906, 96, [], "orange") + back(1138, 902, 104, ["leaf"], "goblin") + back(1542, 898, 130, ["hat"], "deep");
  front += dark(row) + grass(33, 904, 0, 1600, "#07040a", 24);
  // The projector on the middle stone, with the cat minding it.
  front += `${tombstone("slab", 800, 930, 84, 0, id, 1)}<g stroke="${BLACK}" stroke-width="4" class="door" data-act="next"><rect x="746" y="786" width="108" height="100" fill="#000" fill-opacity="0" stroke="none"/><rect x="752" y="838" width="96" height="44" rx="6" fill="#4a2b56"/><g class="reel"><circle cx="772" cy="818" r="22" fill="#2c1c3a"/><path d="M772 800V836M754 818H790" stroke="${EDGE}"/></g><g class="reel"><circle cx="824" cy="814" r="26" fill="#2c1c3a"/><path d="M824 792V836M802 814H846" stroke="${EDGE}"/></g><circle cx="800" cy="858" r="10" fill="#ffd36b" filter="url(#g-glow)"/></g>`;
  front += at(912, 896, 2.5, blackCat("gc", 0, 0));
  return { id: "sheet", name: "The ghost's cinema", back: svg(s), front: svg(defs(id) + front), box, clip: wonky(0, 0, box[2], box[3], 16, 7), css: "" };
}
export const looks: Look[] = [attic(), big(), sheet()];
