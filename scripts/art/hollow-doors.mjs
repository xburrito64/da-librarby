// Draws the three doors of "What shall we watch?" in Hollow's Eve (theme/hollow/styles/tonight.css): old
// planks, iron hinges, something to knock with, and a barred window that somebody may be looking out of.
//   node scripts/art/hollow-doors.mjs src/theme/hollow/art
import { writeFileSync } from "node:fs";

const LOOKS = [
  { wood: ["#4a2f63", "#3b244f", "#54376f"], line: "#1d1029", knock: "skull", eyes: null },
  { wood: ["#6d3a1f", "#592d17", "#7b4526"], line: "#2a1209", knock: "ring", eyes: null },
  { wood: ["#36502f", "#2a4025", "#405f38"], line: "#121e10", knock: "bat", eyes: "#ffd27a" },
];
const IRON = "#17121c";
const SHINE = "#4d4557";

function planks({ wood, line }) {
  const xs = [0, 42, 78, 121, 160, 200];
  let out = "";
  for (let i = 0; i < 5; i++) {
    const [x, to] = [xs[i], xs[i + 1]];
    out += `<path d="M${x} 0H${to}V300H${x}z" fill="${wood[[0, 1, 2, 1, 0][i]]}"/>`;
    const mid = (x + to) / 2;
    // The grain, and a knot in some.
    out += `<path d="M${mid - 8} 0C${mid - 12} 90 ${mid - 3} 170 ${mid - 9} 300M${mid + 7} 0C${mid + 12} 110 ${mid + 3} 210 ${mid + 9} 300" stroke="${line}" stroke-opacity=".35" stroke-width="1.6" fill="none"/>`;
    if (i % 2 === 0) out += `<ellipse cx="${mid}" cy="${200 + i * 17}" rx="5" ry="9" fill="none" stroke="${line}" stroke-opacity=".5" stroke-width="1.8"/>`;
    if (i > 0) out += `<path d="M${x} 0V300" stroke="${line}" stroke-width="3"/><path d="M${x + 2.4} 0V300" stroke="#fff" stroke-opacity=".07" stroke-width="1.4"/>`;
  }
  // A bite out of the bottom of one.
  return `${out}<path d="M78 300l6-9 8 3 7-10 9 8 6-3 7 11z" fill="#08050c"/>`;
}

const hinge = (y) => `<g transform="translate(0 ${y})"><path d="M0-7H96c16 0 25-15 14-22-8-5-17 3-12 10M96 7H0V-7M96 7c16 0 25 15 14 22-8 5-17-3-12-10M96-7q18 7 0 14" fill="${IRON}" stroke="${IRON}" stroke-width="4" stroke-linejoin="round"/><path d="M2-5H96" stroke="${SHINE}" stroke-width="2"/>${[14, 48, 82].map((x) => `<circle cx="${x}" r="3.600" fill="${SHINE}"/><circle cx="${x}" cy="1.200" r="2.600" fill="${IRON}"/>`).join("")}</g>`;

const KNOCKERS = {
  ring: `<circle cx="164" cy="160" r="9" fill="${IRON}"/><circle cx="164" cy="177" r="15" fill="none" stroke="${IRON}" stroke-width="6"/><path d="M152 170a15 15 0 0 1 9-7" stroke="${SHINE}" stroke-width="2" fill="none"/>`,
  skull: `<path d="M146 152a18 17 0 0 1 36 0c0 7-3 11-6 13v8h-24v-8c-3-2-6-6-6-13z" fill="#e9dfca"/><circle cx="157" cy="153" r="4.600" fill="${IRON}"/><circle cx="171" cy="153" r="4.600" fill="${IRON}"/><path d="M164 158l-3 6h6zM158 167v6M164 167v6M170 167v6" fill="${IRON}" stroke="${IRON}" stroke-width="1.600"/><circle cx="164" cy="186" r="13" fill="none" stroke="${IRON}" stroke-width="5"/>`,
  bat: `<path d="M164 152c2-4 4-6 5-9l3 7c8-6 17-5 24 0-6 2-8 7-8 12-5-3-9-2-11 2-3-3-6-3-8 0l-5 6-5-6c-2-3-5-3-8 0-2-4-6-5-11-2 0-5-2-10-8-12 7-5 16-6 24 0l3-7c1 3 3 5 5 9z" fill="${IRON}" transform="translate(-6 0)"/><circle cx="158" cy="184" r="12" fill="none" stroke="${IRON}" stroke-width="5"/>`,
};

function peep(eyes) {
  const look = eyes
    ? `<g fill="${eyes}"><ellipse cx="90.500" cy="62" rx="6.500" ry="6"/><ellipse cx="109.500" cy="62" rx="6.500" ry="6"/></g><g fill="#1a0d05"><ellipse cx="90.500" cy="62" rx="1.600" ry="5"/><ellipse cx="109.500" cy="62" rx="1.600" ry="5"/></g>`
    : `<path d="M66 84Q100 60 134 84" fill="#ff7518" opacity=".22"/>`;
  return `<path d="M62 88V58a38 32 0 0 1 76 0v30z" fill="#08050c" stroke="${IRON}" stroke-width="7"/>${look}<path d="M81 30v56M100 25v62M119 30v56" stroke="${IRON}" stroke-width="4.500"/><path d="M80 31v54M99 26v60M118 31v54" stroke="${SHINE}" stroke-width="1.200"/>`;
}

LOOKS.forEach((look, i) => {
  const shade = `<defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".75" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient></defs><path d="M0 0H200V300H0z" fill="url(#s)"/>`;
  writeFileSync(`${process.argv[2]}/door-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" preserveAspectRatio="none">${planks(look)}${hinge(58 + 60)}${hinge(248)}${peep(look.eyes)}${KNOCKERS[look.knock]}${shade}</svg>\n`);
});
