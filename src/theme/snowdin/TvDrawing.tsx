// A little old TV out in the snow, on the sled somebody brought it on, with a cable all the way to the library. Switched
// on it shows what's on and lights up the snow around it, and the snowman turns to it and has popcorn. Switched off, the
// snow slowly piles up on it. Pixels like the town's (scenes.ts), and placed in it: 1 here is 1 there.
import { useEffect, useRef } from "react";
import type { TvDrawingProps } from "../themes";

/** Where it stands in the town (as on a 427-wide scene; the ground starts at y 63). Its button is there too: home.css. */
const TV = { x: 175, y: 44, w: 26, h: 21 };
/** The piece of the town drawn here: from the lamp to past the snowman. */
const AREA = { x: 160, y: 28, w: 68, h: 50 };
/** Its screen, and the town's snowman. */
const SCREEN = { x: 180, y: 47, w: 16, h: 12 };
const MAN = { x: 214, y: 64 };
const SCALE = 3;
/** Between two pictures, and while it's off. */
const FRAME_MS = 40;
const LOOK_MS = 160;
/** The snow on it is as high as it gets after this long. */
const SNOWED_IN_MS = 9 * 60_000;

const C = {
  wood: "#8b5a36", wood2: "#71462a", wood3: "#4a2c1a", top: "#a06c44", dark: "#1a1016",
  glass: "#10131f", shine: "#2c3652", snow: "#f3f7ff", snow2: "#c9d6ec", snow3: "#97abcf",
  red: "#d8404a", red2: "#8f2733", runner: "#c9b994", metal: "#8f9bb5", knob: "#efe6cf",
  coal: "#1d1d26", orange: "#ff9a3c", corn: "#ffe9a8", cable: "#20202e", arm: "#7a5233",
};
/** How high the snow gets, from the left of it to the right. */
const CAP = [1, 2, 3, 3, 4, 4, 4, 5, 5, 4, 4, 5, 5, 5, 4, 4, 4, 3, 4, 4, 3, 3, 3, 2, 1];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Everything that doesn't move. */
function set(dot: (x: number, y: number, w: number, h: number, c: string) => void) {
  const { x, y } = TV;
  // The aerial: two rods out of a little foot, the right one a bit bent.
  for (let i = 0; i < 7; i++) dot(x + 12 - i, y - 2 - i, 1, 1, C.metal);
  for (let i = 0; i < 6; i++) dot(x + 15 + i, y - 2 - i, 1, 1, C.metal);
  dot(x + 21, y - 7, 2, 1, C.metal);
  dot(x + 5, y - 9, 1, 1, C.knob);
  dot(x + 23, y - 7, 1, 1, C.knob);
  dot(x + 11, y - 1, 6, 1, C.wood3);
  // The side it shows, the top, and the front.
  dot(x, y + 1, 3, 16, C.wood3);
  dot(x + 1, y + 1, 1, 15, C.wood2);
  dot(x + 1, y, 24, 1, C.top);
  dot(x + 3, y + 1, 22, 16, C.wood);
  dot(x + 3, y + 1, 22, 1, C.top);
  dot(x + 3, y + 16, 22, 1, C.wood2);
  dot(x + 24, y + 2, 1, 15, C.wood2);
  dot(x + 7, y + 16, 6, 1, C.wood3);
  // Round the screen.
  dot(SCREEN.x - 1, SCREEN.y - 1, SCREEN.w + 2, SCREEN.h + 2, C.dark);
  // Two dials (the lower one has seen better days), and the speaker.
  dot(x + 22, y + 3, 2, 2, C.knob);
  dot(x + 23, y + 4, 1, 1, C.wood3);
  dot(x + 22, y + 7, 2, 2, C.knob);
  dot(x + 22, y + 7, 1, 1, C.wood3);
  for (let i = 0; i < 3; i++) dot(x + 22, y + 11 + i * 2, 2, 1, C.wood3);
  // The sled, and its rope in the snow.
  dot(x - 2, y + 17, 29, 1, C.red);
  dot(x - 2, y + 18, 29, 1, C.red2);
  dot(x + 2, y + 19, 1, 1, C.runner);
  dot(x + 12, y + 19, 1, 1, C.runner);
  dot(x + 22, y + 19, 1, 1, C.runner);
  dot(x - 3, y + 20, 28, 1, C.runner);
  dot(x - 4, y + 19, 1, 1, C.runner);
  dot(x - 5, y + 18, 1, 1, C.runner);
  dot(x - 1, y + 21, 7, 1, C.snow);
  dot(x + 13, y + 21, 9, 1, C.snow);
}

/** The cable through the snow, from the back of the TV to the library's wall. */
function cable(g: CanvasRenderingContext2D) {
  const from = TV.x + TV.w;
  const to = 380;
  g.canvas.width = to - from + 1;
  g.canvas.height = 14;
  const top = 58;
  const at = (x: number) => Math.round(68 + Math.sin((x - from) / 11) * 1.1 + Math.sin((x - from) / 29 + 2) * 1.3);
  let last = at(from + 3);
  for (let x = from + 3; x < to - 2; x++) {
    const y = at(x);
    // Here and there it's under the snow.
    const under = Math.sin(x / 8.3) + Math.sin(x / 19) > 1.25;
    if (!under) {
      g.fillStyle = C.cable;
      g.fillRect(x - from, Math.min(y, last) - top, 1, Math.abs(y - last) + 1);
      g.fillStyle = C.snow3;
      g.fillRect(x - from, Math.max(y, last) + 1 - top, 1, 1);
    }
    last = y;
  }
  g.fillStyle = C.cable;
  g.fillRect(0, 64 - top, 2, 1);
  g.fillRect(1, 65 - top, 2, 1);
  g.fillRect(2, 66 - top, 1, last ? at(from + 3) - 66 : 1);
  // Up the wall, into its socket.
  g.fillRect(to - 2 - from, 60 - top, 1, last - 60 + 1);
  g.fillStyle = C.knob;
  g.fillRect(to - 3 - from, 58 - top, 3, 3);
  g.fillStyle = C.coal;
  g.fillRect(to - 2 - from, 59 - top, 1, 1);
}

export default function TvDrawing({ on, seen, offSince, picture }: TvDrawingProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const line = useRef<HTMLCanvasElement>(null);
  useEffect(() => cable(line.current!.getContext("2d")!), []);

  /** How high the snow lies on it (0 to 1), and what's sliding off. */
  const snow = useRef(0);
  const bits = useRef<Bit[]>([]);
  const light = useRef([0, 0, 0]);
  const since = useRef(0);

  useEffect(() => {
    since.current = performance.now();
    if (!on || snow.current < 0.1) return;
    // Switched on, it gets warm: the snow comes off in front.
    CAP.forEach((most, i) => {
      const h = Math.round(most * snow.current);
      for (let k = 0; k < h; k++) bits.current.push({ x: TV.x + i, y: TV.y - 1 - k, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 14 });
    });
    snow.current = 0;
  }, [on]);

  useEffect(() => {
    if (!seen) return;
    const g = canvas.current!.getContext("2d")!;
    const small = document.createElement("canvas");
    small.width = SCREEN.w;
    small.height = SCREEN.h;
    const s = small.getContext("2d")!;
    const one = document.createElement("canvas");
    one.width = one.height = 1;
    const tint = one.getContext("2d", { willReadFrequently: true })!;
    tint.imageSmoothingQuality = "high";
    let seenAs = [70, 84, 130];
    let looked = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dot = (x: number, y: number, w: number, h: number, c: string, a = 1) => {
      g.globalAlpha = a;
      g.fillStyle = c;
      g.fillRect(x - AREA.x, y - AREA.y, w, h);
    };

    const draw = (now: number, dt: number) => {
      g.clearRect(0, 0, AREA.w, AREA.h);
      const age = now - since.current;
      // What's on, as small as the screen; and the colour of its light.
      const pic = on ? picture() : null;
      let to = on ? [70, 84, 130] : [0, 0, 0];
      if (pic) {
        s.imageSmoothingQuality = "high";
        s.drawImage(pic, (640 - 480) / 2, 0, 480, 360, 0, 0, SCREEN.w, SCREEN.h);
        // (What colour it is is only looked at now and then, and gone over to softly: reading a picture back takes time.)
        if (now - looked > LOOK_MS) {
          looked = now;
          tint.drawImage(small, 0, 0, 1, 1);
          const px = tint.getImageData(0, 0, 1, 1).data;
          seenAs = [px[0], px[1], px[2]];
        }
        to = seenAs;
      }
      const ease = still ? 1 : Math.min(1, dt * 9);
      light.current = light.current.map((v, i) => v + (to[i] - v) * ease);
      const [r, gg, b] = light.current;
      const most = Math.max(r, gg, b, 1);
      // (A dark scene still glows a little, in its own colour.)
      const k = on ? Math.min(1, 0.35 + most / 210) : most / 255;
      const colour = `rgb(${[r, gg, b].map((v) => Math.round(70 + (v / most) * 185)).join(",")})`;

      // Its light: in the air around it, and on the snow in front.
      if (k > 0.03) {
        const cx = SCREEN.x + SCREEN.w / 2;
        const cy = SCREEN.y + SCREEN.h / 2;
        for (let y = AREA.y; y < AREA.y + AREA.h; y++)
          for (let x = AREA.x; x < AREA.x + AREA.w; x++) {
            const ground = y >= 64;
            const d = ground ? Math.hypot((x - cx - 2) / 27, (y - 62) / 12) : Math.hypot((x - cx) / 25, (y - cy) / 19);
            if (d >= 1) continue;
            const a = (1 - d) * k * (ground ? 0.8 : 0.34);
            const step = Math.floor(a * 6 + BAYER[(y & 3) * 4 + (x & 3)] / 16) / 6;
            if (step > 0) dot(x, y, 1, 1, colour, step);
          }
      }

      set(dot);

      // The screen: coming on from a line in the middle, going off to one.
      const { x, y, w, h } = SCREEN;
      dot(x, y, w, h, C.glass);
      if (on) {
        const open = Math.min(1, age / 260);
        const rows = Math.max(1, Math.round(h * open));
        const from = Math.floor((h - rows) / 2);
        g.globalAlpha = 1;
        if (pic) g.drawImage(small, 0, from, w, rows, x - AREA.x, y + from - AREA.y, w, rows);
        else for (let j = from; j < from + rows; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, 1, 1, Math.random() < 0.5 ? "#5d6a8c" : "#39435f");
        dot(x, y, w, 1, "#ffffff", 0.16);
        dot(x + 1, y + 1, 2, 1, "#ffffff", 0.5);
      } else {
        if (age < 420 && since.current > 0) {
          const left = 1 - age / 420;
          const wide = Math.max(1, Math.round(w * left));
          dot(x + Math.round((w - wide) / 2), y + 6, wide, 1, "#ffffff", left);
        }
        dot(x + 2, y + 2, 3, 1, C.shine);
        dot(x + 2, y + 3, 1, 2, C.shine);
        dot(x + 12, y + 9, 2, 1, C.shine, 0.6);
      }
      for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) dot(cx, cy, 1, 1, C.dark);
      if (on) dot(TV.x + 24, TV.y + 15, 1, 1, "#ff5050");

      // The snow on it.
      if (!on) snow.current = Math.max(snow.current, Math.min(1, (now - offSince) / SNOWED_IN_MS));
      const lies = snow.current;
      CAP.forEach((most, i) => {
        const high = Math.round(most * lies);
        if (high === 0) return;
        dot(TV.x + i, TV.y - high + 1, 1, high, C.snow);
        if (i > 20 || i % 7 === 3) dot(TV.x + i, TV.y, 1, 1, C.snow2);
      });
      if (lies > 0.6) {
        // (Some hangs over the front.)
        dot(TV.x + 6, TV.y + 1, 4, 1, C.snow);
        dot(TV.x + 7, TV.y + 2, 2, 1, C.snow2);
        dot(TV.x + 16, TV.y + 1, 3, 1, C.snow);
        dot(TV.x - 2, TV.y + 16, 2, 1, C.snow);
        dot(TV.x + 25, TV.y + 16, 2, 1, C.snow);
      }
      for (const bit of bits.current) {
        bit.vy += 110 * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        dot(Math.round(bit.x), Math.round(bit.y), 1, 1, C.snow);
      }
      bits.current = bits.current.filter((bit) => bit.y < 66);

      if (on) snowman(now, colour, k);
      g.globalAlpha = 1;
    };

    /** The town's snowman, turned to the TV: his face is drawn over, and he holds his popcorn. */
    const snowman = (now: number, colour: string, k: number) => {
      const { x, y } = MAN;
      dot(x - 1, y - 20, 1, 1, C.snow);
      dot(x + 1, y - 20, 1, 1, C.snow);
      dot(x + 1, y - 19, 2, 1, C.snow);
      const blinks = now % 5200 < 130;
      dot(x - 2, y - 20, 1, 1, blinks ? C.snow2 : C.coal);
      dot(x, y - 20, 1, 1, blinks ? C.snow2 : C.coal);
      dot(x - 4, y - 19, 3, 1, C.orange);
      // The TV's light along his side.
      for (const [dx, dy, h] of [[-3, -20, 3], [-2, -22, 1], [-4, -14, 4], [-3, -16, 1], [-5, -7, 5], [-4, -9, 1]]) dot(x + dx, y + dy, 1, h, colour, 0.75 * k);
      // A bag of popcorn in his hand. Every few seconds one goes up to his mouth.
      const bx = x - 11;
      const by = y - 19;
      dot(bx, by + 1, 5, 1, C.corn);
      dot(bx + 1, by, 2, 1, C.corn);
      dot(bx + 4, by, 1, 1, "#fff3d0");
      for (let i = 0; i < 5; i++) dot(bx + i, by + 2, 1, i === 0 || i === 4 ? 3 : 4, i % 2 ? C.snow : C.red);
      dot(x - 8, y - 15, 4, 1, C.arm);
      const t = (now % 4300) / 620;
      if (t < 1 && !still) dot(Math.round(bx + 2 + (x - 3 - bx - 2) * t), Math.round(by - 1 + 2 * t - Math.sin(Math.PI * t) * 5), 1, 1, C.corn);
    };

    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 2) return;
      draw(now, Math.min(0.1, (now - last) / 1000));
      last = now;
    };
    draw(performance.now(), 0.1);
    // Off, it only has to move until it's dark and the snow came to rest; after that the snow grows, a pixel at a time.
    let calm = 0;
    let growing = 0;
    frame = requestAnimationFrame(tick);
    if (!on || still) {
      calm = window.setTimeout(() => {
        cancelAnimationFrame(frame);
        growing = window.setInterval(() => draw(performance.now(), 0.1), still && on ? 1000 : 6000);
      }, 1500);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(calm);
      window.clearInterval(growing);
    };
  }, [seen, on, offSince, picture]);

  const place = { left: (AREA.x - TV.x) * SCALE, top: (AREA.y - (TV.y - 8)) * SCALE, width: AREA.w * SCALE, height: AREA.h * SCALE };
  return (
    <>
      <canvas ref={line} className="sd-tv" style={{ left: TV.w * SCALE, top: (58 - TV.y + 8) * SCALE, width: (380 - TV.x - TV.w + 1) * SCALE, height: 14 * SCALE }} />
      <canvas ref={canvas} className="sd-tv" width={AREA.w} height={AREA.h} style={place} />
    </>
  );
}
