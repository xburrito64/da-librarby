// Makes src-tauri/src/library/filler.json: which episodes of which shows are filler, or partly, with the
// episode names the app needs to line its seasons up with the list. Shows without filler are left out.
//
// The data is SkipTheFiller's (https://skipthefiller.com), CC BY 4.0. Download anime.json from
// https://github.com/animecannonhunter-hash/anime-filler-list-data first, then:
//   node scripts/make-filler.mjs <path to anime.json>
// Afterwards: raise FILLER_VERSION in src-tauri/src/library/mod.rs, run the filler checks (SPEC §6.6),
// and put the new date in SPEC §6.6.
import { readFileSync, writeFileSync } from "node:fs";

const shows = JSON.parse(readFileSync(process.argv[2], "utf8"));
const nameless = (episode) => /^episode \d+$/i.test(episode.title);

const ranges = (numbers) => {
  const out = [];
  for (const n of numbers) {
    const last = out[out.length - 1];
    if (last && last[1] === n - 1) last[1] = n;
    else out.push([n, n]);
  }
  return out;
};

const list = [];
for (const show of shows) {
  const episodes = [...show.episodes].sort((a, b) => a.number - b.number);
  const of = (type) => episodes.filter((e) => e.type === type).map((e) => e.number);
  const filler = of("Filler");
  const mixed = of("Mixed");
  if ((filler.length === 0 && mixed.length === 0) || episodes.every(nameless)) continue;
  const titles = [];
  for (const e of episodes) titles[e.number - 1] = nameless(e) ? "" : e.title;
  list.push({ name: show.title, filler: ranges(filler), mixed: ranges(mixed), titles: Array.from(titles, (t) => t ?? "") });
  console.log(`${show.title}: ${filler.length} filler, ${mixed.length} mixed of ${episodes.length}`);
}
writeFileSync("src-tauri/src/library/filler.json", `[\n${list.map((s) => JSON.stringify(s)).join(",\n")}\n]\n`);
