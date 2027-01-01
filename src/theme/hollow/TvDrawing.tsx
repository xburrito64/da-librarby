// An old tube TV somebody left among the pumpkins: a bit crooked, one leg sunk in, the aerial bent, a vine on its way up
// it. Switched on it shows what's on and lights up the patch around it. Switched off it's dark, mostly. It stands in the
// pumpkin patch (scene.ts) as on a 1440-wide scene; the two smallest pumpkins there are drawn again in front of it.
import { useEffect, useRef } from "react";
import type { TvDrawingProps } from "../themes";
import { C } from "./art";
import { drawPumpkin, pumpkinDefs } from "./pumpkins";

/** Between two pictures. */
const FRAME_MS = 40;
const LOOK_MS = 160;
/** The picture as drawn (shown at 42 by 33, sharp on any screen). */
const W = 126;
const H = 99;

/** The set, 140 by 120: the patch's ground is at about y 104. */
const ART = (() => {
  // The screen's outline: a tube's, bulging on all sides.
  const glass = "M43 56Q64 52.6 85 56Q88 69.5 85 83Q64 86.4 43 83Q40 69.5 43 56Z";
  const edge = "#6a4a86";
  return (
    `<defs>${pumpkinDefs("tvp")}` +
    `<linearGradient id="tv-wood" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="#5b3a3c"/><stop offset="0.5" stop-color="#402634"/><stop offset="1" stop-color="#25141f"/></linearGradient>` +
    `<radialGradient id="tv-warm-l" cx="0" cy="0.85" r="0.5"><stop offset="0" stop-color="#ff8a2e" stop-opacity="0.5"/><stop offset="1" stop-color="#ff8a2e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="tv-warm-r" cx="1" cy="0.8" r="0.5"><stop offset="0" stop-color="#ff8a2e" stop-opacity="0.55"/><stop offset="1" stop-color="#ff8a2e" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="tv-dark" cx="0.42" cy="0.35" r="0.8"><stop offset="0" stop-color="#2a2138"/><stop offset="0.6" stop-color="#130d1c"/><stop offset="1" stop-color="#08050d"/></radialGradient>` +
    `<radialGradient id="tv-tube" cx="0.5" cy="0.5" r="0.72"><stop offset="0.62" stop-color="#05030a" stop-opacity="0"/><stop offset="1" stop-color="#05030a" stop-opacity="0.72"/></radialGradient></defs>` +
    `<ellipse cx="71" cy="105" rx="40" ry="5" fill="#050208" opacity="0.6"/>` +
    `<g transform="rotate(-5 70 76)">` +
    // The aerial: one rod straight, the other bent.
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M70 43L52 21" stroke="#0d0812" stroke-width="3.4"/><path d="M73 43L88 29L101 31" stroke="#0d0812" stroke-width="3.4"/><path d="M70 43L52 21" stroke="#8b7aa6" stroke-width="1.5"/><path d="M73 43L88 29L101 31" stroke="#8b7aa6" stroke-width="1.5"/></g>` +
    `<circle cx="52" cy="21" r="2.2" fill="#c9bde6" stroke="#0d0812"/><circle cx="101" cy="31" r="2.2" fill="#c9bde6" stroke="#0d0812"/>` +
    `<path d="M62 47Q62 40 71.5 40T81 47Z" fill="#2b1a2a" stroke="#0d0812" stroke-width="1.4"/>` +
    // Its legs, splayed.
    `<path d="M47 90L42 106M95 90L101 104" stroke="#0d0812" stroke-width="5.4" stroke-linecap="round"/><path d="M47 90L42 106M95 90L101 104" stroke="#3a2230" stroke-width="2.8" stroke-linecap="round"/>` +
    // The cabinet, lit from both sides by its neighbours.
    `<path id="tv-case" d="M41 46H101Q107.500 46 107.500 52V88Q107.500 94 101 94H41Q34.500 94 34.500 88V52Q34.500 46 41 46Z" fill="url(#tv-wood)" stroke="#0d0812" stroke-width="2"/>` +
    `<path d="M41 46H101Q107.500 46 107.500 52V88Q107.500 94 101 94H41Q34.500 94 34.500 88V52Q34.500 46 41 46Z" fill="url(#tv-warm-l)"/><path d="M41 46H101Q107.500 46 107.500 52V88Q107.500 94 101 94H41Q34.500 94 34.500 88V52Q34.500 46 41 46Z" fill="url(#tv-warm-r)"/>` +
    `<path d="M40 48.400H102" stroke="${edge}" stroke-width="1.100" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M50 90.500q12-1.400 24 0M39 51q-1.400 14 0 30" stroke="#1a0e16" stroke-width="0.900" fill="none" opacity="0.7" stroke-linecap="round"/>` +
    // (A crack, from when it landed here.)
    `<path d="M107 60l-4.500 3 2 3.500-4 3" stroke="#0d0812" stroke-width="1" fill="none" stroke-linejoin="round"/>` +
    // Dials and the speaker.
    `<circle cx="97.500" cy="58" r="4" fill="#d9a35a" stroke="#0d0812" stroke-width="1.200"/><path d="M97.500 58l2-2.600" stroke="#4a2410" stroke-width="1.300" stroke-linecap="round"/>` +
    `<circle cx="97.500" cy="69.500" r="3.100" fill="#b57f42" stroke="#0d0812" stroke-width="1.200"/><path d="M97.500 69.500l-2 1" stroke="#4a2410" stroke-width="1.200" stroke-linecap="round"/>` +
    `<path d="M93.500 78h8M93.500 81.300h8M93.500 84.600h8" stroke="#150b13" stroke-width="1.300" stroke-linecap="round"/>` +
    `<circle class="he-tv__lamp" cx="97.500" cy="89.400" r="1.300"/>` +
    `</g>` +
    `<g class="he-tv__off" transform="rotate(-5 70 76)"><path d="${glass}" fill="url(#tv-dark)"/>` +
    `<g class="he-tv__eyes" fill="#ffc24d"><ellipse cx="59" cy="71" rx="2.300" ry="2.900"/><ellipse cx="68.500" cy="71" rx="2.300" ry="2.900"/><g fill="#1a0d08"><ellipse cx="59" cy="71" rx="0.700" ry="2.300"/><ellipse cx="68.500" cy="71" rx="0.700" ry="2.300"/></g></g></g>`
  );
})();

/** What's in front of the picture: the tube's rim and shine, the vine, and the little pumpkins. */
const FRONT = (() => {
  const glass = "M43 56Q64 52.6 85 56Q88 69.5 85 83Q64 86.4 43 83Q40 69.5 43 56Z";
  const warm = { warm: [0.4, 0.4] as [number, number] };
  return (
    `<g transform="rotate(-5 70 76)"><path d="${glass}" fill="url(#tv-tube)"/><path d="${glass}" fill="none" stroke="#0d0812" stroke-width="3.400"/><path d="${glass}" fill="none" stroke="#8a6238" stroke-width="1"/>` +
    `<path d="M46.500 66Q45.800 60 49 58.800Q55 57.400 61 57.400" stroke="#fff" stroke-width="1.700" stroke-linecap="round" fill="none" opacity="0.34"/></g>` +
    // The vine, out of the patch and up the side.
    `<g fill="none" stroke-linecap="round"><path d="M22 106Q32 101 36 103T40 92Q34 82 39 74T37 58Q36 50 43 46T56 45" stroke="#0d0812" stroke-width="3.600"/><path d="M22 106Q32 101 36 103T40 92Q34 82 39 74T37 58Q36 50 43 46T56 45" stroke="#56702a" stroke-width="1.800"/><path d="M56 45q4 0 4-3t-3-2-1 3" stroke="#56702a" stroke-width="1.200"/></g>` +
    `<g fill="#4f6a28" stroke="#0d0812" stroke-width="0.900" stroke-linejoin="round"><path d="M37.500 74q-9-5-11 2 1 3 3 2.500 1 3.500 4 2.500 3-1 4-7Z"/><path d="M38 57q-8-8-11-1 0 3 2.500 3 0 3.500 3.500 3 3.500-.8 5-5Z"/><path d="M46 45.500q-2-9 5-9 2.500.8 2 3 3 1 1.800 3.600-2 2.600-8.800 2.400Z"/></g>` +
    `<g stroke="#8aa84a" stroke-width="0.600" fill="none" opacity="0.8"><path d="M36 74.600l-6 1.600M36.500 57.300l-5.500 .4M47.500 44.500l3-4"/></g>` +
    drawPumpkin("tvp", 62, 100 + 1, { size: 11, palette: "pale", stem: "bent", squat: 0.8 }, warm) +
    drawPumpkin("tvp", 76, 103, { size: 8, palette: "orange", stem: "short", squat: 0.72, tilt: -10 }, warm) +
    // Grass round its feet.
    `<path d="M36 108q1-7-2-12 5 4 5 12M44 109q0-6 3-10-1 5 1 10M97 107q0-7-3-11 5 3 6 11M104 107q0-6 4-11-1 6 0 11" fill="#0d0812" stroke="${C.coal}" stroke-width="0.500"/>`
  );
})();

export default function TvDrawing({ on, seen, picture }: TvDrawingProps) {
  const screen = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!seen || !on) return;
    const g = screen.current!.getContext("2d")!;
    const lights = [air.current!, ground.current!].map((c) => c.getContext("2d")!);
    const tiny = document.createElement("canvas");
    tiny.width = tiny.height = 4;
    const s = tiny.getContext("2d", { willReadFrequently: true })!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const light = [90, 90, 140];
    let to = [80, 84, 110];
    let looked = 0;
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < (still ? 1000 : FRAME_MS - 2)) return;
      const ease = still ? 1 : Math.min(1, ((now - last) / 1000) * 9);
      last = now;
      const pic = picture();
      if (pic) {
        // (The sides of a wide picture are left out: it's an old TV.)
        g.drawImage(pic, (640 - 458) / 2, 0, 458, 360, 0, 0, W, H);
        // (What colour it is is only looked at now and then, and gone over to softly: reading a picture back takes time.)
        if (now - looked > LOOK_MS) {
          looked = now;
          s.drawImage(pic, 0, 0, 4, 4);
          const px = s.getImageData(0, 0, 4, 4).data;
          to = [0, 1, 2].map((c) => px.filter((_, i) => i % 4 === c).reduce((a, v) => a + v, 0) / 16);
        }
      } else {
        // Looking for it.
        for (let y = 0; y < H; y += 3)
          for (let x = 0; x < W; x += 3) {
            const v = 30 + Math.random() * 130;
            g.fillStyle = `rgb(${v * 0.9},${v * 0.85},${v})`;
            g.fillRect(x, y, 3, 3);
          }
      }
      for (let c = 0; c < 3; c++) light[c] += (to[c] - light[c]) * ease;
      const most = Math.max(...light, 1);
      const a = Math.min(1, 0.3 + most / 190);
      const colour = `rgba(${light.map((v) => Math.round(50 + (v / most) * 205)).join(",")},${a.toFixed(3)})`;
      for (const l of lights) {
        l.clearRect(0, 0, 1, 1);
        l.fillStyle = colour;
        l.fillRect(0, 0, 1, 1);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [seen, on, picture]);

  return (
    <span className="he-tv">
      <canvas ref={air} className="he-tv__light" width={1} height={1} />
      <svg className="he-tv__svg" viewBox="0 0 140 120" width="140" height="120" dangerouslySetInnerHTML={{ __html: ART }} />
      <canvas ref={screen} className="he-tv__screen" width={W} height={H} />
      <canvas ref={ground} className="he-tv__light he-tv__light--ground" width={1} height={1} />
      <svg className="he-tv__svg" viewBox="0 0 140 120" width="140" height="120" dangerouslySetInnerHTML={{ __html: FRONT }} />
    </span>
  );
}
