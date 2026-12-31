# Round 5: the TV in the app (begun 2026-12-31)

The 24 mock-ups are the real thing: their pages stay as they are and get real shows. How it fits together:

- **Pages:** `tv/` (was `docs/tv/`). `tv/build.mjs THEME [app]` makes one self-contained page a theme; with `app` the made-up shows
  (`shows.js`) are swapped for `tv/app/` (what's on comes from the app; the picture has a hole for the real video). A small Vite
  plugin serves them as `/tv/<theme>.html`.
- **In the window:** the page sits in a frame of its own (`src/tv/`). Small on Home, moved to the whole window when it's clicked
  (`moveBefore`, so it isn't loaded again). Big: the video is mpv's, under the page, seen through a hole where the screen is.
- **The small picture** (light, puddles, reflections, the little one on Home): a third, hidden mpv draws small frames
  (`src-tauri/src/feed.rs`), fetched by the page one at a time.
- **What's on:** `src-tauri/src/library/tv.rs`, so that a phone or an Android TV can ask for the same one day. A TV day runs from 5:00
  to 5:00, is worked out once and kept (`tv_plan`), so nothing jumps.
- **History:** `tv_log`, only for the TV. Never `watch_log`, `viewings` or `watch`.

Decided while building:
- Only 3 shows in the owner's library are watched *in this app*. So: "Seen elsewhere" for a show is said once and counts on every channel
  (`ui.tvShow.<titleId>`: `all`, `seen`, `off`), with a page of its own in the options.
- Cartoons that are comedies have no story to spoil: any episode ("Any order is fine", as in the mock-ups), unless told otherwise.
- Films only once they're seen (or ticked): coming into the middle of an unseen film spoils it.
- The little one on Home makes no sound.
- Keys that weren't in the mock-ups: left/right for the volume, M for quiet.

Steps: 1 what's on and the diary (Rust, tests) · 2 small frames · 3 pages in the app · 4 Home and going in · 5 controller ·
6 all six themes looked at, checks, installed · 7 sounds (sound-check skill), after he has seen it.

## Where it stands (paused 2026-12-31, on the branch `tv-in-the-app`; master is untouched)

Done: step 1 (`library/tv.rs`, tables of schema 21, 8 tests, tried on a copy of the real library) and step 2 (`feed.rs`, `Canvas` in
`mpv.rs`; measured: 19-33 % of one core for 1080p, up to 75 % for 4K HDR, first picture after about 50 ms once warm; the very first
file gave none within 7 s in the test: probably the drive waking up, look at it again). `docs/tv` moved to `tv`; all six mock-ups build.
Written, never run: `tv/app/shows.js` and `tv/app/build.mjs`.

Next, step 3:
- `tv/app/after.js` + `after.css` (last script in the page): `homeBox()`, page transparent with `#ground` behind it, saved options, volume
  (left/right, M, a sign per theme), `proper`, `restart` (pins what's on: `pin = {key, x}`), `note` (the app keeps the diary), `home`, the
  menu's own pages (what may be on, channels), controller, tells the host every frame what should be playing.
- `src/tv/engine.ts` = `window.__tv` (`data, pace, picture(x), image(id), round`, ...): feed loop, the big mpv, `tv_log`, `tv_put_right`.
- The hole: only when the big video is ready and nothing moves (`live`): `#pic` fades out, scenes under `#tv` get an evenodd clip-path in the
  shape of `#tv` (Velvet's lantern has soft edges: a mask). Not for canvases above it (palace `#art`) and not for "In pixels" (Snowdin).
  Gone in the same frame as `shown` changes, `on` ends or it moves. The feed loads at the press, the big one once it's covered.
- The frame: `moveBefore`, parked before Home's row goes away; a button over it on Home (scrolling, controller), pointer passed on.
- 4K HDR: the feed doesn't tone-map; needs a small correction.
Then vite plugin, Home row `tv`, App (corner player closed first), hints, SPEC sections (5, 3, 15.3, 18, a new one), looks in all themes.
