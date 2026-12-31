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

## Where it stands (2026-12-31, on the branch `tv-in-the-app`; master is untouched)

Done: step 1 (`library/tv.rs`), step 2 (`feed.rs`, `Canvas`), and step 3 runs in the dev copy: `src/tv/` (engine, row on Home, the TV over
the whole window, controller), `tv/app/` (`shows.js` real shows, `after.js`/`after.css` last in every page, `build.mjs`, `vite.mjs`).
Looked at frame by frame with real episodes (Home, growing, big, a zap, up close): all four of Hollow's Eve, all four of Snowdin.

How it works, found while trying it:
- The big video is only shown once mpv has told its position three times since it was ready (`big.told`): before that it's the old picture.
- What covers the screen between two channels is held until the new picture is there (up to 2.6 s).
- A reel used again starts empty, or the last picture of that programme flashes by.
- Hollow's page must be done with its resize before it grows (`grow()` two frames later), or it jumps.

Next:
- Neon, Velvet (soft edges of the lantern, `#art` above), Paper, Mochi in the same way.
- The options' own pages (channels, what may be on, diary, find box), sleep timer, power, from the beginning, watch it properly, end of a
  programme, F11, resize, theme change, corner player closed first, controller and mouse in turns.
- The plough's roof is cut off on Home (Snowdin). 4K HDR correction with a real file. Smoothness on Home.
- SPEC sections (3, 5, 12, 15.3, 15.4, 17, 18, a new one), a migration on a fresh copy, then master and install.
