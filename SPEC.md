# Da Librarby — Spec sheet

The single source of truth for **what the app does, how it is built, and why**. Written for future
Claude sessions first, and readable for the owner too.

**How to use this document**

- Read **§1 Overview**, **§17 Cleanup candidates** and the **Change log** (§20) at the start of every
  session, then the sections that touch the work at hand.
- Every change to the app updates this file **in the same commit**: rewrite the section that
  describes the changed behaviour so it stays true (this is a description of *now*, not a diary),
  add one dated line to the Change log, and add/remove items in §17 (cleanup) and §18 (ideas).
- The code comments are the detail; this file is the map. When the two disagree, the code wins and
  this file gets fixed.
- Numbers quoted here (timings, limits, versions) come from named constants in the code; the file
  and constant are given so they can be checked.

Last full review: **2026-12-05**. Current release: **v0.5.7** (2026-12-17).

---

## Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Repository map](#3-repository-map)
4. [Where data lives](#4-where-data-lives)
5. [The database](#5-the-database)
6. [Library scanning](#6-library-scanning)
7. [Online info (metadata)](#7-online-info-metadata)
8. [Watching and history](#8-watching-and-history)
9. [The player](#9-the-player)
10. [The library screens](#10-the-library-screens)
11. [Ratings](#11-ratings)
12. [Themes](#12-themes)
13. [Smaller features](#13-smaller-features)
14. [Performance](#14-performance)
15. [Building, testing, installing, releasing](#15-building-testing-installing-releasing)
16. [Decisions and why](#16-decisions-and-why)
17. [Cleanup candidates](#17-cleanup-candidates)
18. [Ideas and plans](#18-ideas-and-plans)
19. [Conventions](#19-conventions)
20. [Change log](#20-change-log)

---

## 1. Overview

**Da Librarby** is a personal, Netflix-style library and player for anime, shows and movies kept on
the owner's own drives. Windows only. Free software (GPL-3.0-or-later), public on GitHub at
`xburrito64/da-librarby`. The owner's sister also uses it (installed from a GitHub release).

What it does, in one breath: point it at folders or whole drives → it works out shows, seasons,
episodes, movies and extras from the folder and file names → fetches covers, descriptions and
episode pictures from **AniList** (anime) and **TMDB** (shows, movies, anime episode details),
saved locally so it works offline → shows everything in themed screens → plays it in a built-in
**mpv** player that remembers progress, tracks, volume and more.

**Priorities set by the owner** (in this order of care):

1. **Themes and looks.** Six switchable themes, some with lots of art and life of their own. New
   interface pieces must work in all of them (§12).
2. **Feeling fast.** Goal: 144 fps with under 0.1 % missed frames (§14).
3. **Doing the right thing by itself.** Folder names are read cleverly, matches are found
   automatically, drives come and go without fuss; the owner fixes things by hand only rarely.

**The owner** is not a programmer: Claude does all technical work, explains in plain language, and
solves problems before asking (see `CLAUDE.md`).

**Tech stack:** Tauri 2 (Rust backend) + React 19 / TypeScript (Vite) frontend, SQLite via
`rusqlite` (bundled), mpv via `libmpv-2.dll` loaded at runtime through our own thin binding.

---

## 2. Architecture

```
┌──────────────────────── one window ("main") ─────────────────────────┐
│  WebView2 page (React)  — transparent background, all controls/UI   │
│  ───────────────────────────────────────────────────────────────    │
│  mpv video — drawn straight into the same native window, underneath  │
└───────────────────────────────────────────────────────────────────────┘
        │  invoke("command", …)                ▲  events ("library:changed", "mpv:property", …)
        ▼                                      │
┌──────────────────────────── Rust (src-tauri) ────────────────────────┐
│ library/   folders → scan → SQLite; watch history; ratings; drives   │
│ metadata/  AniList + TMDB + One Pace → SQLite + images folder        │
│ player.rs + mpv.rs   the visible mpv                                 │
│ skips.rs + openings.rs   where openings and endings are              │
│ thumbnails.rs + fileinfo.rs   a second, hidden mpv (seek pictures,   │
│                               episode frames, file details)          │
│ controller.rs   game controllers, through SDL                        │
│ mini_player.rs, update.rs, grimoire.rs, theme_files.rs, perf.rs      │
└───────────────────────────────────────────────────────────────────────┘
```

**Key idea:** mpv gets the native window handle (`wid`) and draws the video into the app window; the
web page sits on top with a transparent background (`index.css`, `tauri.conf.json`
`"transparent": true`). So the "player" is just the page showing controls over the video, and the
library can show over the video too (the corner player cuts a hole in the page, §9).

**Background threads (Rust):**

| Thread | Started by | Does |
|---|---|---|
| `library-scan` | `library::request_scan` | Scans queued libraries one by one, then kicks metadata |
| `metadata` | `metadata::request` | Works through AniList/TMDB jobs |
| `drive-watcher` | `library::watcher::start` | Every 20 s checks drive letters |
| `mpv-events` | `player::player_init` | Forwards mpv events to the page |
| thumbnails worker | `thumbnails::Thumbs` | Hidden mpv: seek pictures, episode frames, file probes |
| `openings` | `openings::player_listen` | Listens for the opening of what's playing and of the next episode, then ends |

**Events sent to the page** (Rust → frontend):

| Event | Payload | When |
|---|---|---|
| `library:scan` | `{running, library}` | Scan starts/ends per library |
| `library:changed` | `{}` | Anything in the library/metadata/watch data changed |
| `library:finished` | `{titleId, titleName, season, showDone}` | Last unwatched episode of a season just got watched |
| `metadata:status` | `{running, done, total, current, source, error}` | Progress of online lookups |
| `mpv:property` | `{name, value}` | Observed mpv property changed (`time-pos` throttled to ~4/s) |
| `mpv:event` | `{event, …}` | start-file, file-loaded, seek, playback-restart, end-file, shutdown |
| `thumbs:info`, `thumbs:ready` | | Seek pictures ready |
| `player:heard` | `{fileId}` | An opening was found by ear |
| `frame:ready` | `{path, file}` | An episode picture taken from the video is ready |
| `fileinfo:ready` | `{path, info}` | A file's details were read |

**Startup sequence** (`lib.rs` `run`, `main.tsx`):

1. Single-instance plugin (a second launch just focuses the window), window-state plugin (remembers
   size/position/maximized, *not* fullscreen/visibility/decorations), autostart, opener, dialog.
2. Open the database (runs migrations), create `Metadata` (runs one-time "refresh if outdated"
   steps, §7.9), allow image/theme-files/thumbs/frames folders for the asset protocol.
3. Queue a scan of all libraries; start the drive watcher.
4. Window starts **hidden**; the page calls `app_ready` after its first painted frame (so no black
   flash). Safety net: shown after 4 s anyway. Started by Windows at sign-in (`--autostart`) → shown
   minimized.
5. Frontend: `initTheme` (from localStorage first, then DB), preload fonts, interface scale, sounds,
   music, frame meter; render `App`; start mpv right away so playback is instant later.

**Closing:** the close request is held while mpv quits (`player::begin_close`), the mpv event thread
then closes the window; safety net exit after 3 s. The mini player is undone first so the normal
window size is what gets remembered.

---

## 3. Repository map

```
CLAUDE.md                 rules for Claude (read every session)
SPEC.md                   this file
README.md                 user-facing description, install, folder naming, privacy, credits
LICENSE                   GPL-3.0
app-icon.svg              source of the app icon (npx tauri icon app-icon.svg → src-tauri/icons)
docs/release-notes/       one file per published version (vX.Y.Z.md), used as GitHub release text
docs/themes/              design mockups made before building Snowdin and Hollow's Eve
tv/                       the 24 TVs (§10.8), one folder a theme; build.mjs makes one page a theme, app/ is what turns a mock-up into the
                          real thing (shows.js, after.js/.css, build.mjs, vite.mjs). Hollow's Eve: looks/ is the page (build.mjs puts it in one file) with four TVs to
                          switch between, three in the theme's own drawing (scenes.ts) and one built and lit in Blender (build/*.py), each
                          lamp a picture of its own (art/) that the page adds up, so they flicker and take the colour of what's on
                          snowdin/: Snowdin's four TVs, drawn and lit pixel by pixel in code (world.js is what they share, then shy.js,
                          shop.js (its people: folk.js), ice.js, plough.js: one file per TV, page.html works them; numbers.woff2 is a small own
                          font, made by make-numbers.py, because Pixelify's 5 looks like an S)
                          neon/: Neon's four TVs, each in a drawing style of its own (page.html works them, one file per TV):
                          alley.js + light.js: built in Blender (build/neon.py), every lamp a picture of its own (art/neon/) added up on
                          the graphics card; the big screen's light is kept in 8 x 4 patches, so the wet street takes the colours of
                          what's on, where it's on. drive.js: glowing lines, sky and road in a shader, the rest strokes on top.
                          cabinet.js: flat drawing, what stands still is drawn once per size. text.js: a sheet of 192 x 54 letters,
                          drawn by one small shader from a picture of the alphabet
                          velvet/: Velvet's four TVs, a hundred years of cinema. The page is Neon's: build.mjs puts Velvet's clothes (skin.css),
                          home stand-in (home.html) and TVs in it. palace.js + stage.js: built in Blender (build/palace.py), lamps and
                          screen light added up as in the alley (art/velvet/); the closed curtain is a render of its own, squeezed aside
                          in strips. Fades in things that pop up are straight ones: round ones cost a hitch the first time.
                          premiere.js: flat art deco. cartoon.js: ink, twelve drawings a second, coloured by what's on ("color" blend).
                          lantern.js: soft light and blurred shadows. ink.js is what the drawn ones share. While loading, every TV draws
                          a few frames unseen, its zaps too, or the first switch or zap freezes for a moment
                          paper/: Paper's four TVs, what you can do with a sheet of paper. Neon's page and Velvet's ink.js again (build.mjs,
                          skin.css, home.html). front.js: the page is printed once per edition, only what moves is drawn on top.
                          doodle.js: ballpoint lines that boil 12 times a second; it also takes the owner's own drawings.
                          popup.js: layers of card with parallax, five worlds. fold.js: origami in a small WebGL renderer of its own,
                          made of flat faces, a sun with shadows, no models or textures; the picture's plane never moves, so the
                          view can shift around it. window.HOMEBOX(w,h) in the page frames the little TV at home
                          mochi/: Mochi's four TVs, four soft things. Neon's page and Velvet's ink.js again; window.HOMEROUND rounds the
                          little TV's corners. bunny.js + dough.js (dough): everybody modelled and lit in Blender (build/bunny.py,
                          packed by build/pack-bunny.py into art/mochi/bunny/), each part by itself and once per kind of light
                          (sun, low sun, sky, picture, lamps); the page adds the lights up and turns, squashes and pulls the parts
                          as soft sheets. Turning heads, the chick's spin and the seal's roll are rows of pictures. knit.js (wool): the room is a small drawing, one dot per stitch, 12 times a second; a shader
                          turns the dots into knitting. cloud.js (watercolour): painted in thin washes while loading, then only moved.
                          treats.js (stickers): plum outline, white edge. Every effect that covers the picture is baked once, never
                          clipped or filled with a pattern live: that costs a hitch the first time. Each file is one block, so names
                          can't clash with the page
docs/research/            what other watching apps do and what people wish for (other-apps.md)
docs/plans/               what's planned next, in rounds (next-rounds.md)
scripts/
  install.ps1             build release + install for current user (via WMI, see §15)
  install-app.ps1         the install step itself (closes app, silent install, shortcuts)
  setup-mpv.ps1           downloads libmpv-2.dll (pinned shinchiro build 20261005) into src-tauri/lib
  setup-sdl.ps1           downloads SDL3.dll (controllers; pinned 3.4.18, checksum checked) into src-tauri/lib
  stress.ps1              runs the stress test in the installed app (§14)
  perf-report.mjs         turns stress results into a report
  dev-copy.ps1 (+ .json)  runs a separate dev copy with debugging on (§15.4); dev-copy-stop.ps1 stops it
  shot.mjs                screenshots of the dev copy in every theme (§15.4)
  art/                    draws art that ships as a file: Snowdin's ice and presents, Hollow's Eve's three doors
  make-filler.mjs         makes the filler list from SkipTheFiller's data (§6.6)
index.html, vite.config.ts, tsconfig*.json, eslint.config.js (`npm run lint`), package.json (`npm test`: the interface checks, `*.test.ts` beside
                          the code they check)
src-tauri/
  tauri.conf.json         window, identifier com.dalibrarby.app, NSIS currentUser installer, bundles lib/*.dll
  capabilities/default.json  which window/plugin permissions the page has
  Cargo.toml              Rust deps; release profile: LTO, opt 3, panic=abort, strip
  src/lib.rs              app setup, plugins, command list, close handling
  src/library/            mod.rs (state, scan queue, commands), db/ (mod.rs: schema and upgrades;
                          libraries.rs, apply.rs (applying a scan), moves.rs (history follows), read.rs (grids, title pages),
                          search.rs, people.rs (casts and makers)), scan.rs (walk folders), parse.rs (name reading), watch.rs (history),
                          rating.rs, watcher.rs (drives, focus rescans), drives.rs (drive numbers), backup.rs (safety
                          copies), filler.rs + filler.json, asleep.rs (takes back what played to nobody)
  src/metadata/           mod.rs (job runner, commands), store/ (all its DB reads/writes; mod.rs:
                          what needs looking up, AniList cache, settings; saving.rs, versions.rs
                          (re-match markers), tmdb_info.rs, one_pace.rs), anilist.rs,
                          anime_match.rs, tmdb.rs, tmdb_match.rs, onepace.rs, images.rs
  src/player.rs, mpv.rs   visible player; libmpv binding
  src/library/rounds.rs   watching a show again, with its own progress (§8)
  src/skips.rs            where the opening and ending are (chapters, sound, AniSkip; §9.7)
  src/openings.rs         finds an opening by comparing how two episodes sound
  src/library/tv.rs       Da Librarby TV: what's on, channels, diary (§10.8)
  src/feed.rs             the TV's small moving picture: a hidden, silent mpv drawing 640 x 360 frames
  src/thumbnails.rs       hidden mpv worker: seek pictures, episode frames, file probes
  src/fileinfo.rs         what's in a video file (codec, HDR, tracks…), cached as JSON
  src/mini_player.rs      window → small always-on-top video and back
  src/controller.rs       reads game controllers and makes them vibrate, through SDL3.dll (§10.7)
  src/update.rs           GitHub latest-release check
  src/grimoire.rs         drive labels + clipboard for "Copy for Grimoire"
  src/theme_files.rs      per-theme "your own files" folder
  src/perf.rs             stress-test plumbing, CPU/GPU/memory readings
src/
  main.tsx, App.tsx, index.css   entry; App holds player/library/intro switching
  tv/                     the TV in the app: engine.ts (one page in a frame, both players), LittleTv (the one in the drawing on Home), TvScreen (the whole window), api, rules
  library/                api.ts (all invoke wrappers + shared types/helpers), LibraryView.tsx (shell:
                          nav, search, settings, messages), Browse.tsx (home, grids, search, cards),
                          TitlePage.tsx (show/movie page), MovieParts.tsx, EpisodeInfo.tsx,
                          details.tsx, Settings.tsx, WatchStats.tsx, MatchPicker.tsx,
                          BannerPicker.tsx, SafetyCopies.tsx, AwakeNote.tsx, filler.tsx, fillerRules.ts,
                          Veil.tsx + VeilChoices.tsx + veilRules.ts (spoilers), Story.tsx + storyRules.ts
                          (films in place, the story so far, watch again), Tonight.tsx + tonightRules.ts (what shall we
                          watch), titleRules.ts (what the filters go by), HomeSettings.tsx + homeRules.ts (rows, hidden
                          titles), People.tsx + Face.tsx (casts, someone's page), shuffle.ts, grimoire.ts
  player/                 PlayerView.tsx (state and layout, + .css), controls.tsx (volume, menus,
                          next-episode card, questions), rules.ts (its decisions, without a screen), sound.ts
                          (clear voices, night sound), tracks.ts (track names, remembered choices), mpv.ts,
                          corner.ts, thumbs.ts, sitting.ts; one hook per habit: useProgress, useSleepTimer,
                          useUpNext, useSkips, useSaidAgain, useSitting, useSubtitleFixes
  controller/             (§10.7) rules.ts (buttons, sticks, signs, keyboard; no screen needed), pad.ts (who's
                          asked, picked up and put down), moving.ts (the library), usePadPlayer.ts (a video),
                          rumble.ts, PadScreen.tsx (PadHints, PadKeys, PadChoices), PadSign.tsx,
                          PadSettings.tsx, highlight.ts + .css (what's chosen, in each theme), controller.css
  rating/                 Rating.tsx, art.ts, scale.ts, settings.ts
  theme/                  README.md (how themes work), base.css (shared layout: a list of the parts
                          in base/, by screen), velvet/paper/neon/
                          mochi.css, snowdin/, hollow/, theme.ts, themes.ts, options.ts, copy.ts,
                          sound.ts, synth.ts, music.ts, ownFiles.ts, autoscroll.ts
  ui/                     icons.tsx, ContextMenu.tsx, Typed.tsx, UpdateNote.tsx, keyboardNav.ts,
                          scale.ts, settings.ts, transition.ts, useClosing.ts (Esc and the mouse's back button close a dialog)
  perf/                   meter.ts (Ctrl+Shift+P), recorder.ts, stress.ts
.debug/                   (gitignored) local scratch: dev-copy scripts, DB probes, perf results
```

Size (2026-12-06): ~47k lines. Since the split of 2026-12-06 no source file is over ~1,050 lines;
the biggest are `anime_match.rs` (1k), `PlayerView.tsx` (0.9k), `PlayerView.css`, `scan.rs`,
`Settings.tsx`, `TitlePage.tsx`, `Browse.tsx` (~0.8k). The three big stylesheets (`base.css`,
`hollow/hollow.css`, `snowdin/snowdin.css`) are now just ordered lists of `@import`s of their parts
(`base/`, `hollow/styles/`, `snowdin/styles/`); **the order matters** (later rules win ties), and
the build inlines them into one stylesheet. Older code comments saying "see hollow.css (\"The top
bar\")" mean the part that section is in (the list names what each part holds).

---

## 4. Where data lives

| What | Where | Notes |
|---|---|---|
| Library database | `%APPDATA%\com.dalibrarby.app\library.db` | SQLite, WAL. Everything: libraries, titles, watch history, ratings, settings, TMDB key |
| Theme "own files" | `%APPDATA%\com.dalibrarby.app\theme-files\<theme id>\` | Owner's own font/sounds/music, never in the repo |
| Artwork | `%LOCALAPPDATA%\com.dalibrarby.app\images\` | Downloaded once, resized JPEGs (§7.8) |
| Seek-bar pictures | `%LOCALAPPDATA%\com.dalibrarby.app\thumbs\<video key>\<n>.jpg` | Last 40 videos kept |
| Episode frames | `%LOCALAPPDATA%\com.dalibrarby.app\episode-frames\<video key>.jpg` | For episodes with no picture online |
| File details | `%LOCALAPPDATA%\com.dalibrarby.app\file-info\<video key>.json` | `fileinfo::VERSION` = 2 |
| Stress results | `perf` in app data, or `--stress-out` (scripts use `.debug\perf`) | |
| Screenshots | `Pictures\Da Librarby\` | From the player's S key |
| Window size/place | Tauri window-state plugin file in app data | |
| Theme fast-start cache | WebView `localStorage` (`ui.theme`, `ui.seasonal`, `ui.seasonalSkip`) | DB copy is the real one |
| Installed app | `%LOCALAPPDATA%\Da Librarby\da-librarby.exe` (+ `lib\libmpv-2.dll`) | Start Menu + desktop shortcuts |

**Claude's sandbox:** processes Claude starts have their AppData writes redirected to
`%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\{Roaming,Local}`. So `tauri dev` from Claude
uses a private test database. To touch the real data, start a process through WMI
(`Invoke-CimMethod Win32_Process -MethodName Create`) and pass results through a non-AppData folder
(e.g. `.debug`). `scripts/install.ps1` and `stress.ps1` already do this. Python for such scripts:
`py` (it was in `C:\WINDOWS`, now in `WindowsApps`; `python.exe` there is a Store stub).

**Never wipe the `watch` table when cleaning up tests.** The owner's real watch history starts
2026-10-11 (a backup of the earlier test data is at
`%APPDATA%\com.dalibrarby.app\library-before-watch-reset.db`).

---

## 5. The database

`src-tauri/src/library/db/mod.rs`. `SCHEMA_VERSION = 21`, kept in `PRAGMA user_version`. Migrations run
in order in `db::upgrade` (`if version < N { … }`); **add a new step at the end and bump
`SCHEMA_VERSION`; never edit an old step.** Foreign keys on, `ON DELETE CASCADE` from libraries →
titles → seasons/files → meta/watch rows.

**Core rule:** nothing is deleted when files disappear. Rows get `present = 0`, so metadata, watch
history and ratings survive an unplugged drive or a folder that's away for a while, and come back with
the same id when the files are back. Files that turn up somewhere else (moved, renamed, a new drive letter) take
their history along (§6.6). Only "Forget for good" on a folder that was set aside erases history.

### Tables

| Table | Key | Purpose |
|---|---|---|
| `libraries` | id | A folder or drive added in Settings. `path` (unique, normalized like `F:\Anime`), `kind` (`anime`/`shows`/`movies`), `online`, `last_scan`, `removed_at` (set aside), `volume` (its drive's serial number), `first_scan` |
| `titles` | id; unique (library_id, key) | A show or a movie. `key` = path relative to the library, `/`-separated (stable identity). `parent_id` = show it lives in (spin-offs, movies kept in a show folder). `kind` (per title: category folders override the library's), `is_movie`, `name`, `year`, `folder`, `present`, `added_at` |
| `seasons` | id; unique (title_id, key) | A tab on a show page. `key`: `s<N>` (season N, `s0` = Specials) or `g:<folder name>` (arc/group). `number` (null for groups without a season), `label`, `sort` |
| `files` | id; unique path | A video. `role` `episode`/`movie`/`extra`, `season_id`, `episode`/`episode_end` (REAL: 14.5 allowed), `name`, `year`, `sort`, `size`, `mtime`, `present`, `added_at`, `extra_group` (heading), `extra_movie` |
| `settings` | key | Key/value. See list below |
| `provider_cache` | (provider, id) | Raw AniList entries as JSON (`anilist`), One Pace guide (`onepace`/`guide`), MyAnimeList numbers (`mal`, by AniList id), AniSkip's answers (`aniskip`, `<mal id>/<episode>`), openings found by ear (`sound`, by file id, with the file's size) |
| `title_meta` | title_id | Matched info: `provider` (`anilist`/`tmdb`), `provider_id` (NULL = looked, nothing found), `locked` (hand-made), name, description, year, genres (JSON), score, status, studio, color, cover, thumb, banner, `tmdb_id` (TMDB show used for an anime's episodes), `extra` (movie details JSON, `MovieExtra`), `extras_at`, `fallback` (anime matched on TMDB while AniList was down), `banner_tmdb`, `banners_at` |
| `season_meta` | season_id | `provider_ids` (JSON list: AniList entries a season spans, or `[tmdb season number]`), `locked`, name, description, year, score, cover, thumb |
| `file_meta` | file_id | `provider_id`, `provider_episode` (episode number within that AniList entry), `locked`, name, description, year, `air_date`, cover, thumb, `details_at` (when TMDB details were last looked up) |
| `watch` | file_id | Current state: `position`, `duration`, `watched`, `updated_at` |
| `continue_hidden` | title_id | Removed from Continue watching at `hidden_at` |
| `watch_log` | (file_id, hour) | Seconds actually watched per file per hour (watch-time page) |
| `viewings` | (file_id, session) | Each opening of a file: started/ended, seconds, position, finished, `approx` (estimated from before v14) |
| `my_list` | title_id | My List, with `added_at` |
| `promoted_specials` | path | Extras found to be specials (§7.7), with the `name` they were found by |
| `ratings` | (kind, item_id) | kind `title`/`season`/`file`, `score` 10..100 |
| `rating_dismissed` | (kind, item_id) | "How was it?" waved away |
| `banner_choice` | title_id | `anilist`/`tmdb` picked by hand |
| `filler` | file_id | `kind` `filler`/`mixed`, and `hand` when marked by hand |
| `filler_choice` | title_id | `mode` `skip`/`watch` (no row: ask). The view `filler_skipped` lists what's passed over |
| `move_answers` | (old_title, new_title) | "Is this the same show?" answered |
| `title_people` | title_id | Who's in a show and who made it, from TMDB: `tmdb_id` they were looked up for, `people` (JSON: `cast` with name, character, photo; `creators`). Films keep theirs in `title_meta.extra`. No row: not looked up yet |
| `rounds` | (title_id, started_at) | Each time a show was started over (§8). No row: the first time around |
| `tv_channels`, `tv_channel_shows` | id; (title_id, channel_id) | Channels the owner made on the TV: number, name, shows (§10.8) |
| `tv_plan` | (channel, day) | What's on that channel that TV day (5:00 to 5:00), as JSON: worked out once, so nothing jumps |
| `tv_log` | (session, file_id) | The TV's own diary: channel, started, seconds. **Never** mixed with `watch_log`/`viewings`/`watch` |
| `tv_songs` | file_id | Where a file's opening and ending are, for the channel of songs (forgotten when the file's `size` changes) |
| `marks` | file_id | The last mark by hand: `watched`, `at` (so a mark counts in the round it was made in) |

The view `now_watch` is `watch` as it stands in the round being watched: what's older than the round counts as
not watched. **`watch.watched` keeps meaning "ever".** Read `now_watch` for progress, what's next and counts;
read `watch` for "ever", "last watched" and the numbers of the watch-time page.

Image columns hold **file names** inside the images folder; the reads turn them into full paths.

### Settings keys

Only keys starting with `ui.` can be read/written from the page (`metadata::ui_key`), so the page can
never read the TMDB key. Values written by the page are JSON.

| Key | Owner | Meaning |
|---|---|---|
| `tmdb_api_key` | backend | Owner's TMDB key (API key or read-access token) |
| `descriptions_cleaned`, `tmdb_match_version`, `anilist_match_version`, `match_retry_version`, `onepace_version` | backend | One-time refresh markers (§7.9) |
| `filler_version` | backend | Which filler list the marks were made with |
| `backup.*` | backup.rs | The second place, whether it was asked about, what the last copies held |
| `ui.fillerWatched.<titleId>` | filler.tsx | "Watch them" was picked once (the second time it isn't asked again) |
| `ui.veil`, `ui.veil.<titleId>` | veilRules.ts | What the spoiler veil covers (`pictures`, `names`, `texts`): everywhere, and a show's own choice |
| `ui.veilAsked` | veilRules.ts | The one offer of the veil was answered |
| `ui.lookedBack.<titleId>` | Story.tsx | The look back was offered and answered since the show was last watched |
| `ui.home` | homeRules.ts | Home's rows: `order`, and which are `off` (ids that are gone, like the old `tv`, are left out) |
| `ui.hide.<titleId>` | homeRules.ts | Kept off the shelves (follows a moved show) |
| `ui.theme` | theme.ts | Chosen theme id |
| `ui.seasonal` / `ui.seasonalSkip` | theme.ts | October switch on/off; year a theme was picked by hand in October |
| `ui.theme.<id>` | options.ts | That theme's option values |
| `ui.scale`, `ui.scaleAuto` | ui/scale.ts | Interface size % and "grow with the window" |
| `ui.sort` | Browse.tsx | Cover grid sort |
| `ui.volume` | PlayerView | Player volume |
| `ui.subs` | PlayerView | Subtitle size/position/lift |
| `ui.tracks.<titleId>` | PlayerView | Per show: audio/subtitle choice (by language+name), speed, clear voices, night sound, whether its opening is skipped by itself and how often it was skipped by hand |
| `ui.file.<fileId>` | useSubtitleFixes | Subtitle timing of a file, and a subtitle file dropped onto it (follows a moved file) |
| `ui.autoplay` | useUpNext | Seconds before the next episode starts (10 when not set, 0 = off) |
| `ui.stillThere`, `ui.sitting` | useSitting, sitting.ts | "Notice when I fall asleep" on/off; what played to nobody, until answered |
| `ui.aniskip` | skips.rs | Whether AniSkip may be asked |
| `ui.cornerPlayer`, `ui.cornerWidth` | player/corner.ts | Corner player on/off, its width |
| `ui.mini` | mini_player.rs | Mini player position and width |
| `ui.pad` | controller/pad.ts | Controller: vibration (`off`/`soft`/`full`), how much bigger while it's used |
| `ui.tvState` | tv/engine.ts | The TV: `channel`, `on` (only until the app closes: it always starts off), `volume`, `muted` |
| `ui.tv.<theme>` | tv/engine.ts | That theme's TV: which of the four (`tv`), since when (`at`), its options (`opt`) |
| `ui.tvRules` | tv.rs | What may be on: `eps`, `first`, and channels put away (`off`) |
| `ui.tvShow.<titleId>` | tv.rs | A show on the TV: `all` (seen elsewhere), `seen`, `off` |
| `ui.rating` | rating/settings.ts | Rating style and where ratings show |
| `ui.updates`, `ui.updateSkipped` | UpdateNote | Auto update check on/off; version dismissed |

---

## 6. Library scanning

Code: `library/scan.rs` (walks folders), `library/parse.rs` (pure name reading, heavily tested),
`library/db/apply.rs` `apply_scan`, `library/mod.rs` (queue), `library/watcher.rs`.

### 6.1 Libraries and when scans run

- Added in Settings → Library folders: a folder or whole drive plus a kind (guessed from the name:
  "anime" → Anime, "movie/mobie/film" → Movies, else Shows). Paths are normalized (`f:/Anime/` →
  `F:\Anime`, `H:Cartoons` → `H:\Cartoons`). Overlapping libraries are refused.
- Scans run: at startup (all), after adding a library, on "Look for new files", when the window
  comes to the front (at most once a minute, `RESCAN_ON_FOCUS_AFTER`), and when a drive letter
  appears/disappears (checked every 20 s with `GetLogicalDrives`, no disk access, `CHECK_DRIVES_EVERY`).
- **No folder watchers on purpose** (§16). Scanning reads folders without holding the DB lock, then
  applies the result in one transaction touching only what changed (`ScanStats`). A library whose
  folder can't be read is marked offline; nothing is removed.
- After the queue empties, metadata lookup is requested.

### 6.2 How folders become titles

Hidden/system entries and names starting with `.` or `$` are skipped; lists are in natural order
("E2" before "E10"). Video extensions: mkv, mp4, m4v, avi, webm, mov, ts, m2ts, wmv, flv, mpg, mpeg, ogv.

1. **Category folders** directly in the library root (`Anime`, `Cartoons/Shows/TV/Series/Serien`,
   `Movies/Mobies/Films/Filme`…) are scanned as their own kind. So whole drives work as one library.
2. **Shows library (anime/shows):** each folder is a show (`scan_show`); a loose video is a movie.
   Show name from the folder: release tags, year, `S01`/`Season 1-13`, `Complete`, episode ranges
   like `(001-220 + Movies)` removed (`parse::show_title`). Season markers and `Complete` are
  peeled off the end until none is left (`Cosmos (1980) Season 1 S01 (...)` → Cosmos, 1980).
3. **Inside a show folder**, each subfolder is classified (`parse::classify_folder`, only the part
   before a `+` counts, a leading number like `01.` only orders):
   - **Extras** (extras, featurettes, bonus, NC/NCOP, OST, trailers, openings…): listed under
     headings (§6.4). `<Show> S01 Extras` belongs to season 1.
   - **Season N** (`S01`, `Season 2`, `Specials`/`OVA`/`SP` → 0, `Series`/`Episodes` → 1).
   - **Movies** (`Movies`, `<Show> Movies`): every video in it is a movie.
   - **Other** → decided by contents (`classify_other_folder`): mostly OVAs/specials → Specials;
     numbered folder of numbered episodes → a story **arc** (season group, e.g. One Pace arcs,
     Hunter x Hunter's `01. Hunter Exam Arc` keeps season number 1 when all its files say S01);
     has season folders or mostly `SxxEyy` files → a **nested show** (spin-off, `parent_id` set);
     otherwise videos → a **movie in its own folder** (named after the folder unless it's a generic
     "Movie" folder; its subfolders are that movie's extras).
4. **Loose videos in a show folder:** with an episode/season number → episode; otherwise a movie.
   A "movie" smaller than 200 MB (`MOVIE_MIN_BYTES`) or named like an opening/ending is an extra.
5. **Movies kept in a show folder become titles of their own** (`split_movies`), with the show as
   parent, so each gets a movie page and is listed on the Movies tab. A movie in its own folder
   takes that folder's extras along. A folder that is just one movie stays one title.
6. **Movies library:** `Movie (Year)/Movie (Year).mkv`; the biggest video is the movie, the rest
   extras; a folder without videos is a collection folder (each subfolder a movie).
7. `finish()` orders files (episodes by season sort + number, then movies, then extras by heading),
   drops empty seasons, and marks a title `is_movie` when it is exactly one movie and no episodes.

### 6.3 Reading file names (`parse::parse_episode`)

Release tags are stripped first (`strip_tags`: `[Group]`, `(Group)` in front, `(1080p BluRay x265)`,
`.1080p.BluRay.x264-GROUP` tails, underscores as spaces). Then, first match wins:

1. `SxxEyy` (also `S01E01-E03`, `E14.5`, segment letters `S01E01abc`) → season, episode(s), title
   after (or before) the code.
2. Specials by their own number: `OVA 3`, `OAD 2`, `SP 1`, `Special 4` → special.
3. `E05`, `Ep 5`, `Episode 5` (and `Episode 9-15`).
4. Absolute number between dashes: `Naruto - 001 - Title` (absolute = true). An absolute number
   before an "Episode N" wins (`Naruto Shippuden - 290 - Power - Episode 1` is 290).
5. A trailing number.
6. Otherwise the whole name is the title.

Episode titles: dotted names get spaces back, `A+B` → `A + B`, look-alike characters used to dodge
Windows' forbidden characters are turned back (`∶`→`:`, `？`→`?`), language/dub tags after the code
are dropped (`GERMAN.Dubbed.DL` — needs two such words or one "sure" one, so "The German" survives).

Movie names: `Movie 01` numbers removed (`Fairy Tail - Movie 01 - X` → `Fairy Tail - X`), `<Show>
Movie <Name>` → `<Show> - <Name>`. Years in `(2009)` or trailing; `(500) Days of Summer` keeps its
number.

**Parsing changes must be tested against the real folder names** (§15.3).

### 6.4 Extras

Extras get a heading (`ExtraGroup`) from the folders they sit in: an `Extras` folder inside a season
→ that season's label; subfolders of a general Extras folder → their own heading (`Season 01`,
`TV Shorts`), generic names (Featurettes, Bonus…) add no heading; a movie's extras show only on the
movie side. An extras subfolder of 3+ videos named as episodes is a **side series** and becomes its
own tab (`Gurren Lagann - Parallel Works`). OVA folders among extras go to Specials. Extra names drop
the show's name, the folder's name and a leading season (`extra_name`).

### 6.5 What "new" means

A file is **new** for 14 days after it appeared (`NEW_FOR_SECONDS`) and until started, unless it
came with the library's first scan (within 1 hour of the library's first file, `FIRST_SCAN_SECONDS`),
so adding a drive doesn't make everything "new". A title can be new itself (`is_new`) or have
`new_count` new files. A file whose identity changes (other title/season/episode/role) loses its
non-locked `file_meta` so it is looked up again.

---

### 6.6 Nothing gets lost: moves, folders set aside, safety copies, filler (round 1)

*Where this and older text in §5, §8, §9 or §10 disagree, this is how it works now.*

**History follows the files** (`db/moves.rs`). A scan inserts new rows as before; then `carry_over` merges the
history, ratings, My List and hand-made fixes of files that are gone into the new rows of the same files, and
deletes the emptied old rows. Same file = same size (1 MB or more) and same date (2 s, or an hour's shift) or
name. A replaced episode (same show, season, number; old file gone) keeps its place too. The event
`library:moved` gives a quiet note when there was history. While both copies exist nothing happens; once the
old one is deleted the history follows. Not certain (same name, other files, the old drive away or its files
gone, more watched there): `historyOffer` asks once on the show page; "no" is kept in `move_answers`. After "yes", an
episode that was watched counts as watched even if the new file was opened for a moment, so Play goes on after it.

**Drives** (`drives.rs`) are known by volume serial number (`libraries.volume`): the same drive under a new
letter takes its library along (`move_library`); another drive under a known letter counts as not connected,
unless it holds known files. Copied drives share a number, so every match is tried.

**Removing a folder sets it aside** (`libraries.removed_at`, `present = 0`): adding it again brings everything
back. "Forget for good" is separate and says in numbers what is erased.

**Safety copies** (`backup.rs`): `safety-copies\` in the app's data, one a day when something changed (7 days,
4 weeks, 12 months kept), one before every schema change and before going back. An optional second place (asked
once, a cloud folder is warned about) gets the copies without the TMDB key, plus a page readable in any browser.
Bringing one back keeps the look, the key and folders added since.

**What plays next is decided once**, in `watch::up_next`: Play, Continue watching and the player all use it.

**Filler** (`filler.rs`, `filler.json`: SkipTheFiller's open data, CC BY 4.0, snapshot 2026-08-19, 27 shows; made by `scripts/make-filler.mjs`).
Seasons are lined up with the list by episode names (at least 3, and half, must agree). `filler` holds the marks
(`hand` = by hand), `filler_choice` per show skip/watch/ask. "Mixed" counts as story. Skipped filler is never
marked watched, stays visible and playable, and is left out of counts and time left. The question comes on the
show page and on the player's next-episode card. In the interface: `filler.tsx`, `fillerRules.ts` (no drawing,
tested), `theme/base/filler.css`, each theme's own dressing, texts in `copy.ts`.

**Trying it on a copy of a real library:** `MOVES_DB=` / `FILLER_DB=<copy of library.db>` with
`cargo test moves_in_a_real_library` / `filler_in_a_real_library -- --ignored --nocapture`; `ROUNDS_DB=` with
`rounds_in_a_real_library` finishes and restarts every started show and checks that no number moves.

---

## 7. Online info (metadata)

Code: `metadata/mod.rs` (runner + commands), `store/` (all DB reads/writes), `anilist.rs`,
`anime_match.rs`, `tmdb.rs`, `tmdb_match.rs`, `onepace.rs`, `images.rs`.

### 7.1 The job runner

`metadata::request` starts one background thread that loops: collect jobs → do them → look again
until nothing is left. Hand-made fixes ("forced" titles) jump the queue. Each (title, job) runs at
most once per round. Jobs:

- **AniList**: anime titles with anything not looked up (`anime_titles_needing_work`): no
  `title_meta`, a season without `season_meta`, an episode/movie without `file_meta`, or `fallback = 1`.
- **Tmdb** (only with a key): shows/movies needing anything; movies whose `extra` is older than
  `MovieExtra::VERSION` (2); anime movies (cast/facts from TMDB); anime episodes with
  `details_at IS NULL`; titles with extras added since `extras_at` (§7.7).
- **Banner** (only with a key): titles whose full-size TMDB backdrop hasn't been fetched (`banners_at IS NULL`).
- **People** (only with a key, last in line): shows and anime with a TMDB number but no `title_people` row for it.

Progress goes out as `metadata:status` (shown in the nav bar as "Getting info from …"). If a
service is unreachable or the TMDB key is refused, the round stops with an error message and
resumes on the next scan or start.

### 7.2 AniList (anime)

GraphQL, no account, paced 2.1 s apart (`MIN_INTERVAL`, AniList allows 30/min), retries on network
errors/5xx, waits on 429, treats 403/"disabled" as down. Raw entries cached in `provider_cache`:
fresh for 30 days if finished, 2 days if airing. Descriptions lose AniList's HTML and editor notes
("(Source: …)", "Note: …"). Display title: English, else romaji.

**Matching a show folder** (`anime_match::match_show`), because AniList lists each season (even each
half-season "cour") as its own entry while folders group them:

1. **Find the root** (`find_root`): search the folder name (plus "name year", plus "parent name"
   for movies inside a show); best similarity ≥ 0.8 with small bonuses for right format/year;
   then **walk back through prequels** that fit the name at least as well, to the first TV entry
   (so "Kaiji" finds Kaiji 1, but "Naruto Shippuden" doesn't walk back to "Naruto").
2. **Build the chain** (`build_chain`): follow sequels (TV preferred, stepping through movies/OVAs)
   until it covers as many episodes as are on disk.
3. **Number every episode across the run** (`global_numbers`; seasons whose numbers continue the
   count are kept; an episode 0 shifts the season by one) and see which entry each falls into
   (`locate`). Mushoku Tensei S1 (23 eps) → Part 1 (11) + Part 2 (12).
4. **Seasons matched by hand** use their own entries; files without a number get the picked
   one-episode entries by name, else in order.
5. **Specials tab:** files without a whole number (or numbered past the last episode) get the
   show's one-episode specials/OVAs by name (score ≥ 0.85) or one-for-one when exactly one is left.
6. **Spin-off tabs** without a number (Parallel Works) match a related multi-episode entry by name.
7. **Movies in the folder:** among related entries first (similarity ≥ 0.85), then by search.

Similarity (`anime_match::similarity`): normalized (lowercase, punctuation → space, accents folded,
`×` → `x`); equal = 1.0; one starting the other = 0.9 (0.85 when the rest is just a sequel number);
otherwise Sørensen–Dice × 0.95.

AniList gives the show, seasons and movies (names, descriptions, covers, banner, genres, score,
studio, colour). **Episode names, descriptions and pictures for anime come from TMDB** (AniList
doesn't have them), see 7.3.

### 7.3 TMDB (shows, movies, anime episodes)

Needs the owner's key (`tmdb_api_key`; short API key or long read-access token), paced 120 ms,
language en-US. Images: posters `w780`, backdrops `original`, stills `w300`, cast `w185`.

- **TV shows** (`tmdb_match::tv_show` + `match_tv`): show by name (folder year helps), all seasons
  with episodes. Episodes mapped by `map_episodes` in this order of trust: (1) by title (also among
  TMDB's specials, and part by part for combined titles like "Help Wanted & Reef Blower"), (2) in
  order when a season has exactly one TMDB episode per file, (3) by number in the same season,
  (4) by counting across the whole run. When numbers don't fit, (3) is skipped and (4) only used if
  it agrees with the title matches — **no info beats wrong info**.
- **Movies** (`match_movie`): by name + year; details include cast (12 shown, `CAST_SHOWN`),
  directors, writers, composers, producers, companies, countries, release date, original title and
  language, certification (US first), budget/revenue, collection and its parts.
- **A show's people** (`show_people`): `aggregate_credits`, so everyone over all seasons, by how many episodes they were in; the
  first 12 with photos, each with the part they had most, and the show's creators.
- **Anime episodes:** the TMDB show for an anime is found by AniList's names + folder name
  (`anime_show`), then `map_episodes`; descriptions/stills saved into `file_meta`.
- **Anime movies:** AniList first; TMDB adds cast/facts/backdrop. If AniList has no match (Attack on
  Titan: THE LAST ATTACK) or TMDB was picked by hand, everything comes from TMDB (`MovieSource`).
- **Banners:** the best-liked backdrop *without text*, full size (`tmdb.backdrop`). For TMDB titles
  it is the banner; for anime it is kept beside AniList's as `banner_tmdb` (§7.6).

### 7.4 When AniList is down

If AniList answers "unavailable", anime in that round are matched on TMDB like shows
(`tmdb_fallback`) and marked `fallback = 1`; the page says "Info from TMDB for now". Each later
round pings AniList once; when it's back, the fallback match is forgotten (hand-made choices stay)
and the anime is matched on AniList again.

### 7.5 One Pace

The fan re-edit of One Piece (`onepace::is_one_pace`): titles/descriptions from the One Pace team's
episode guide (downloaded from `github.com/ladyisatis/one-pace-metadata`, cached, re-downloaded after
24 h, old copy used when offline). Files are matched by the **manga chapters** in their names
(`One Pace[8-11] - Orange Town - E01.mkv`, brackets are chapters!) or a CRC like `[839FC67B]`.
Pictures/air dates from the One Piece episode each One Pace episode is cut from (on TMDB), using the
first source episode belonging to its arc.

### 7.6 Banners (wide pictures)

For anime with both an AniList and a TMDB banner: AniList's is used unless it's a thin strip (width
< 1280 or ratio > 3:1, most are 1900×400), then TMDB's (`db::pick_banner`, `is_strip`). The owner can
pick in a show page's "Background picture" (`banner_choice`).

### 7.7 Extras that are really specials

When TMDB lists an extra among a show's specials (Gravity Falls shorts, Gurren Lagann's "Kirameki
Yoko Box"), it moves to the Specials tab (`tmdb_match::specials_among` → `store::make_specials`) and
its path goes into `promoted_specials`, so later scans keep it there (`scan::promote_specials`).
Matching is strict: an exact title (also "heading - name") first, else the clearly best one; an extra
fitting several equally stays an extra.

### 7.8 Images

`images.rs`: downloaded once, resized (Lanczos) and saved as JPEG quality 86, written to `.part`
then renamed. Names: `<key>-cover.jpg` (600 px) + `<key>-thumb.jpg` (300 px), `<key>-banner.jpg`
(2560 px), stills `<key>.jpg` (400 px). Keys like `anilist-<id>`, `tmdb-tv-<id>`,
`tmdb-tv-<id>-s<n>e<m>`, `tmdb-person-<id>`, `tmdb-movie-<id>-full`. An image already on disk is
never downloaded again. Episodes with no picture anywhere get one taken from the video itself (§9.6).

### 7.9 Hand-made fixes and re-matching

- **Fix match** (show/movie page) opens `MatchPicker`: search AniList, TMDB TV, TMDB movies, or for
  anime movies AniList then TMDB. Choices: a pick, "no match", or "automatic". Saved as `locked = 1`
  rows that automatic matching never replaces. A season's AniList entries can be set by hand
  (several, in order). (A per-file movie picker that nothing opened was removed on 2026-12-05.)
- **Version markers:** when matching logic improves, a constant is bumped so existing automatic
  matches are redone once at the next start (hand-made choices kept, images reused):
  `ANILIST_MATCH_VERSION` (now 12), `TMDB_MATCH_VERSION` (14, also redoes promoted specials),
  `RETRY_VERSION` (1, retries "nothing found"), `ONE_PACE_VERSION` (2). Each constant's comment
  lists what every version changed. **Bump the right one whenever matching changes.**

---

## 8. Watching and history

Code: `library/watch.rs` (`up_next` decides what plays), `src/library/api.ts` (`canResume`), `PlayerView.tsx`.

- **Resume:** a file stopped at ≥ 30 s (`MIN_RESUME_SECONDS`) and before 90 % (`WATCHED_AT`) resumes
  there. Reaching 90 % marks it watched (the rest is usually credits).
- **Saving:** the player saves every 5 s while playing, on pause, and when leaving the file. Each
  opening of a file is a **session** (`viewings` row). "Play from the beginning" resets position first.
- **Watch time:** each save adds the seconds actually played since the last save to `watch_log`
  (per hour). Jumps (moving more than 4× the time passed + 10 s, `MAX_SPEED`) and going back don't count.
- **Viewings:** count once ≥ 5 minutes were watched (`VIEWING_SECONDS`) or 80 % of a short file.
  History from before viewings existed was estimated once from `watch_log` (`approx`).
- **Marking by hand** (watched/unwatched, a season, a whole title) sets position to 0 either way.
- **Next episode:** next in the show's order, staying among regular episodes (or among specials
  when watching those), past filler where that's skipped (§6.6); none after movies/extras. Shuffle plays a show's episodes (specials left out
  unless that's all there is) in random order.
- **Continue watching** (home row, max 20): per title its latest activity: stopped part-way →
  "resume"; finished → next unwatched episode ("Up next"); opened only briefly → that one again.
  "Remove from Continue watching" hides the title until something of it is watched again.
- **The big Play button** on a show page (`watch::up_next`, the same rule as Continue watching): the episode stopped part-way, else the next
  unwatched after the last finished, else the first.
- **Watching a show again** (`rounds.rs`, `Story.tsx`): once every episode is watched (skipped filler aside), the page's
  main button is "Watch again". That starts a round with its own progress for Play, Continue watching, the season
  cards and covers; the page says "Second time around". Nothing of the first round is copied, changed or
  reset: `stats()` counts one finish per episode per round (`rounds::finishes`), so the watch-time page doesn't move by
  starting one. In a round, unmarking by hand only counts for that round. "Stop this round" (asks once) leaves it again: the
  show is finished, as it was. Rounds, marks and the per-show settings follow a moved show (`db/moves.rs`,
  `TITLE_SETTINGS`). Movies have no rounds: playing one again already just works.
- **Season finished:** when the last unwatched episode of a season becomes watched,
  `library:finished` fires and the library shows the theme's line (`copy.seasonDone`/`showDone`) a
  moment after it's back on screen, with the "save" sound.

---

## 9. The player

Code: `src/player/PlayerView.tsx` (+ `.css`), `controls.tsx`, `tracks.ts`, `mpv.ts`, `corner.ts`, `thumbs.ts`;
the habits as hooks (`use*.ts`) with their decisions in `rules.ts`; `src-tauri/src/player.rs`, `mpv.rs`,
`mini_player.rs`, `thumbnails.rs`, `fileinfo.rs`, `skips.rs`, `openings.rs`.

### 9.1 mpv setup

One mpv for the app's life, started at launch. Options (`player::start_mpv`): `wid` = window,
`config=no` (ignore any mpv.conf), `vo=gpu-next`, `hwdec=auto-safe`, `keep-open`, `idle`,
`force-window`, no OSD/input/cursor handling (our UI does it all), `sub-auto=fuzzy`,
`volume-max=100`, `screenshot-jpeg-quality=92`. `libmpv-2.dll` is searched in the resource dir's
`lib`, next to the exe, and (dev) `src-tauri/lib`. The binding (`mpv.rs`) covers only the handful of
client-API calls needed.

The page talks to mpv only through `player_command` / `player_set_property` / `player_get_property`
and observed properties (`App.tsx` `OBSERVED`: pause, time-pos, duration, track-list, chapter-list,
chapter, volume, mute, speed, eof-reached). **Only what the app itself uses gets through** (`player::takes`, `sets`: commands,
settings and their values; files, no addresses): mpv can also start programs and write files. A new command or setting has to be
added there first. The TV's small player (`feed.rs`) has the same gate.

Files are opened with `aid=auto,sid=auto` as options of their own, so a track picked in one show doesn't
carry over to the next. **Order matters at the end of a file:** `keep-open` pauses there, and pauses again
right after `pause=no`; so "play on" is said after `loadfile` and once more at `start-file` (without that the
next episode sat there paused).

### 9.2 Controls and features

- Controls hide after 2.8 s of no movement; when the mouse leaves for another screen only the
  picture shows. Click = pause, double-click = fullscreen. Mouse wheel = volume.
- Seek bar with **picture previews** (9.5) and chapter marks; time or time remaining; clock.
- **Tracks:** audio and subtitles; the choice is remembered **per show** by language + name and
  re-applied on the next file (`ui.tracks.<titleId>`). **Speed** 0.5–2×, also per show.
- **Volume** remembered globally (`ui.volume`).
- **Subtitles:** size and position (same for everything, `ui.subs`); they move up while the controls
  show (by 9 %).
- **Skip intro / Skip credits** (§9.7), also inside the next-episode card when something follows the ending.
- **What did they say?** (W, or the speech bubble; `useSaidAgain`): 8 seconds back, with full subtitles until
  where it was pressed, then they go again. Prefers the language spoken, then the show's own, then English; never
  signs/forced ones. Pressing again goes further back. Never saved as the show's choice.
- **Clear voices / Night sound** (audio menu, per show; `sound.ts`): off, soft, strong. mpv filters (`af`, labels
  `voices` and `night`), other ones for surround (centre speaker up, rest down) than for stereo (middle up, sides down).
  **What the owner heard (2026-12-27):** night sound works well. Clear voices at the same overall loudness, with only
  the rest turned down, he heard as "the music got quieter, not sure about the voices". So the voices themselves come
  forward now: louder, and crisper around 3 kHz, on the middle channel only. Measured on real scenes through the app's
  own mpv: surround, voices +3/+5 dB (speech range +5/+7) and the rest −4/−8. He then found surround very good, but stereo
  (Japanese voices) worse in quality: `dialoguenhance`, which picks voices out of the mix, changed 24/41 % of that
  scene. Stereo is now plain middle/sides: at most 2 % changed, speech range up about 1.5/3 dB, 4/9 dB less wide,
  1/3 dB louder. The price: music in the middle comes along, so voices stand out less than in surround. Night sound
  takes about 5/7 dB off the quiet-to-loud range of films. Lessons: the first version made stereo 7 dB louder and
  nearly mono; a quick release (300 ms) made the background swell between words, 2.5 s halves that. Switching while playing: no clicks, at most a 15 ms dip.
- **Subtitle timing** (G earlier, H later, 0.1 s; also in the menu), remembered per file; a subtitle file dropped
  onto the video is used and remembered (`useSubtitleFixes`).
- **In this film / In this show** (`CastMenu`, the two people in the bar): who's in it, whom they play, and on a click what
  else here they're in (the same part in other films is said once). Not "who's this": the app doesn't know who's on screen.
- **Fallen asleep** (`useSitting`, `asleep.rs`): Windows' last mouse or key press counts (`GetLastInputInfo`), or the controller's, so
  working with the mini player on is being awake. After 3 episodes and an hour without one, the next episode waits
  and the theme asks if anyone's there; any touch plays it. Back more than 2 minutes later (or after a sleep timer
  that ran out 25+ minutes after the last touch, with another episode begun): "You were last awake around...", in the
  player or on Home (`AwakeNote`). Going back deletes those viewings, takes their time out of `watch_log`, puts
  `watch` back to how it was (unless watched again since), and starts 10 s before the last touch.
- **Next episode card** in the last 40 s (`UP_NEXT_SECONDS`), then autoplay after a countdown
  once the file ends (10 s; 5, 20 or off in Settings → General). Shuffle mode plays the next shuffled one.
- **Sleep timer:** end of this episode, or 15/30/45/60/90 min; the sound fades over 8 s then pauses.
- **Screenshots** (S) to `Pictures\Da Librarby`.
- **Frame step** (`,` / `.`), pausing.
- **Resumed at** note for a few seconds after resuming.
- Interface sounds and theme music are silent during videos.
- **Play intro:** themes may play an animation first (Snowdin's battle start, Hollow's Eve's candle);
  the video starts underneath once the screen is covered (`App.tsx` `start`).

Shortcuts (also listed in Settings → Shortcuts): Space/K pause, ←/→ 5 s (Shift 30 s), J/L 10 s,
`,`/`.` frame, ↑/↓ volume, M mute, N next, S screenshot, W what did they say, G/H subtitles earlier/later, F fullscreen, P mini player, Esc leaves
fullscreen/mini player then goes back to the library, mouse back button = back.

### 9.3 Corner player

Going back to the library while something plays keeps it playing in a box in the bottom right
(on unless turned off in Settings → General, `ui.cornerPlayer`). mpv draws the picture into the box
(video margins) and the library's wrapper gets a `clip-path` with a hole there (`corner.ts`
`cornerHole`). Width default 420 px, min 260, resized by dragging its top-left corner
(`ui.cornerWidth`), box takes the video's shape. It has its own small controls (back to big, stop,
pause, ±10 s, seek, next, volume). While a video plays big, the library is kept but hidden with
`content-visibility: hidden` (not unmounted: re-making it was slow, §14).

### 9.4 Mini player

P (or its button): the **window itself** becomes a small borderless always-on-top video in a screen
corner (default 480 px wide, 24 px margin), because mpv draws into the app window. Its last position
and width are remembered (`ui.mini`), on the screen it was on if still connected. Drag to move,
edges to resize, double-click or Esc back to big. The normal window (size, place, maximized,
fullscreen) is restored afterwards.

### 9.5 Seek-bar pictures (hidden mpv)

`thumbnails.rs`: a second, hidden mpv grabs ~200 frames per video (never closer than 4 s, 320 px
wide), coarse to fine (every 32nd first, then 16th…), the spot being pointed at first. Saved per
video (folder name changes when the file is replaced); only the last 40 videos are kept. The hidden
mpv closes the file when idle so it doesn't keep a drive busy.

### 9.6 Episode frames and file details (same hidden mpv)

- **Episode frames:** for an episode with no picture online, a frame is taken at 30 % of its length
  (then 55 %, 15 % if nearly black, < 6000 bytes), when its row scrolls into view.
- **File details** (`fileinfo.rs`): length, resolution, codec, profile, bit depth, HDR (pq/hlg),
  Dolby Vision profile, colour matrix/primaries/transfer/range, chroma, fps, bitrate, container,
  audio/subtitle tracks (language, codec, channels/layout, profile, bitrate, default/forced/SDH),
  chapters. Read once, saved as JSON. Used by movie pages, episode cards, season "time left", and
  the Grimoire copy.

### 9.7 Openings and endings (`skips.rs`, `openings.rs`, `useSkips.ts`)

Where they are, most trusted first (`skips::find`):

1. **Named chapters** ("Opening", "ED1", "OP Song 5"), if at most 200 s long (one Gurren Lagann episode has an
   "Opening" of 8 minutes). "Intro" doesn't count: that's often a scene.
2. **By ear** (openings only): the longest stretch that sounds the same in two neighbouring episodes. A hidden mpv
   writes the first 7 minutes as small mono sound, faster than real time (1–10 s); that becomes a "sound print"
   (24 pitch bands, 5 a second, kept in `%LOCALAPPDATA%\<app id>\sound-prints`, newest 80), and two prints are
   compared at every shift. Silence is neither for nor against (Lord of Mysteries' opening has 8 s of it in the
   middle). At least 20 s; under 45 s only near the start. Under 60 s more neighbours (±1, ±2) are asked. The end
   snaps back to a chapter mark up to 12 s before (a title card that follows sounds the same too).
3. **Nameless chapters** 84–96 s long, starting in the first 35 % (opening) or last 40 % (ending).
4. **AniSkip** (`api.aniskip.com`, for anime matched on AniList, through the MyAnimeList number AniList knows): only
   for a video as long as the one it was taken from (±2.5 s), or when a chapter here agrees. Answers are kept (180
   days, "nothing" 14 days); the next episode's is asked ahead. Off with `ui.aniskip`.

**Sure** = a name, two sources agreeing, or 60+ s heard. Measured on 78 episodes of the owner's 13 anime: a button
on 68; six of the other ten are Sonny Boy, which has no opening. Chapters alone: 44–53.

Pressing "Skip intro" three times in a show offers once to always do it (also: chapters menu → "Skip it in every
episode"). By itself only when sure, when played into (not after jumping or resuming into it), and never in the first
episode of a season, which often has a new one. A note with "Watch it" goes back.

---

## 10. The library screens

Code: `src/library/*`, `src/ui/*`. Layout and class names are shared; **how it looks is entirely the
theme's** (§12).

### 10.1 Shell (`LibraryView.tsx`)

- **Navigation:** app name (click → Home, or the theme's toy, `brandClick`), tabs Home / Anime /
  Shows / Movies (only kinds that exist) / TV (§10.8; only when something can be on) / Watch time (`copy.statsTab`), search box (typing anywhere
  starts a search; Esc clears), status line (scanning / getting info), Look for new files, Settings.
- **Message box** at the bottom (`say`): season-finished lines, theme lines (`da:say` event), typed out.
- **Toast** for errors. **Update note** in a corner (§13). **"How was it?"** rating notes on Home.
- Esc or the mouse back button closes a show page; arrow keys move between covers/buttons/episodes
  and Enter opens/plays (`ui/keyboardNav.ts`).
- Opening a show page uses a **view transition**: the clicked cover glides into the page's cover
  and back (`ui/transition.ts`); the page's data and cover image are loaded first so it appears complete.
  The page behind stays mounted but isn't drawn (`.view.is-covered`), so closing returns instantly
  to the same scroll position.
- Settings is rendered once, invisibly, a few seconds after startup and after theme changes (warm-up)
  so opening it is smooth.

### 10.2 Home and grids (`Browse.tsx`)

- **Spotlight:** up to 6 random titles with a banner (picked once per visit), rotating every 9 s
  (paused on hover or when hidden), description typed, Play / More info.
- **What shall we watch?** (`Tonight.tsx`, `tonightRules.ts`): a button under the spotlight, in each theme's own words. Three
  cards at once: one you're in the middle of, one never started, one surprise (of another kind if the first two are alike;
  also something rated ≥ 8 and not seen for half a year). Above them how long (one episode, a film, all evening) and a mood
  (only moods with at least 3 titles). Each card says why: on your list, the season (Christmas in December, spooky in
  October), the makers or series of one you loved, alike in most genres, short, well liked, waiting long... never the same reason twice on a
  table. Plus what plays and when it ends ("before midnight", after 20:00). New cards twice; the third time the theme picks, and it comes to the
  middle. Never from a drive that isn't connected, never a hidden title, never the middle of a series (`unseenBefore`). What was
  dealt doesn't come back until the rest is used up. Tried on a copy of the owner's library: before that it could run dry, and said
  "If you liked Naruto" on nearly every anime (half of all anime share three genres).
- **Rows:** offline note, TMDB-key note (shows/movies without a key), then Continue watching (wide cards),
  My List, Your favourites (rated ≥ 8/10, if turned on) and one row per kind with "See all", in the owner's order (right-click a
  row's name: move up, move down, hide; or Settings → General);
  a theme closing line at the end (`homeEnd`, `lateNight` before 5 am, `december`).
- Home stays mounted (hidden) while other pages show, so coming back is instant.
- **Kind pages:** cover grid with count, **Surprise me** (plays something unfinished), sort
  (A–Z ignoring "The/A", recently added, recently watched, newest, your rating; saved), status
  filters (All / Not started / In progress / Finished / New episodes, with counts), My List, Hide finished, Not seen for ages
  (finished, over half a year ago; only shown when there are any), length (films in minutes, shows in episodes), decade and
  genre. Filters are per kind and kept while the app is open.
- **Cards:** cover (or placeholder name), "New"/"N new" badge, progress bar (shows: episodes
  watched; movies: part-way), rating, offline greying; `data-state` (`added`/`new`/`partway`/
  `finished`) and `data-progress` for themes. Right-click: Play, Shuffle, Show details, Rate, Mark
  all watched/unwatched, My List, Open folder, Copy for Grimoire, **Hide from the shelves** (gone from Home, the grids and
  Tonight; search still finds it, and Settings → General lists the hidden ones to bring back).
- **Search** (`db/search.rs`; debounced 120 ms, 12–45 ms in the owner's library in an unoptimised build): titles by folder name, matched name or, for
  anime, AniList's other names ("shingeki no kyojin"); every word must appear, up to 6 words, names starting with the query first; episodes/movies by title (max 60).
  Only when nothing fits, names that nearly do ("Did you mean…", `strsim`: one letter off in a short word, two in a long one). Also
  **people** (with their page), and a genre or studio once enough of it is typed. Themes can add
  secret words (`searchSecrets`) and a "nothing found" line.
- **Empty states** when there are no libraries or nothing was found.

### 10.3 Show and movie pages (`TitlePage.tsx`, `MovieParts.tsx`, `EpisodeInfo.tsx`)

- Header: banner backdrop, cover, eyebrow (kind · year · studio · "From <parent>" link), title,
  matched name if different, tagline, facts (your rating, online score, genres), movie details line,
  directors, description (click to expand; themes may frame it), actions: Play/Resume `S1E3`,
  Shuffle, My List, Check (theme's movie lines, Snowdin), Fix match, Open folder; "where you are"
  line (season, episodes left, about how long: the same `timeLeft()` and file lengths as the season
  card, so the two always agree), minutes left; a note on where the info came from + folder + Background picture link.
- **Season tabs** (+ "Movies & Specials" tab for a show's movies, which are cards of their own
  titles). Opens on the season being watched. Tabs show a tick when all watched and the season's
  rating. Anime seasons show what they're matched to with a Change link.
- **Season card:** name, LV/EP/count bits for themes that use them (Snowdin), episodes/watched/time
  left (lengths from file details or playback), Play/Resume, Mark season watched/unwatched, rating.
- **Episodes:** number, still (online picture or frame from the video), watched tick or progress,
  rating on the picture (optional), name, code, length, state, "Up next", "New", description,
  watched toggle, **i** button → episode card (picture, description, your watching, file details).
- **The spoiler veil** (`Veil.tsx`, `VeilChoices.tsx`, `veilRules.ts`, `theme/base/veil.css`): pictures, titles and
  descriptions of episodes never watched stay covered, each with its own switch (Settings → General, or a show's own
  choice behind "Hide spoilers" in its note line). Off until asked for: offered once, on the first show opened that nobody
  started. Resting the mouse on one for 0.45 s peeks. Watched once, ever = open for good, also in a second round; started
  (≥ 30 s) = only the description stays covered. Also covers the episode card, Continue watching, search, tooltips, the
  rating menu, the filler question, the player's heading and next-episode card.
  Never `filter: blur()`, and no `<canvas>` on the page: the picture's colours are a 16×9 picture made once (`Glow`), only
  near the screen (170 canvases were 170 layers for the graphics card: ~100 missed frames in 3.5 s of scrolling, now about none).
  Letters and cover share one edge (`--veil-r`, letters painted with `background-clip: text`), so neither runs ahead; the
  "…" of a cut-off text comes last. The play button waits until the picture is uncovered.
- **Films in their place** (`filmsAfter` in `storyRules.ts`): a slim card after the episode a film came out after. Only when
  both dates are known and in order; a film more than about two years after the last episode isn't placed.
- **The story so far** (`storySoFar`): offered when a show is opened after more than 30 days, and always behind a link in
  the "where you are" line: the last four finished episodes and where you stopped, nothing beyond.
- **People** (`People.tsx`): shows have a cast at the bottom too ("Voices" for anime), and the makers' names can be clicked. **Someone's
  page**: everything of theirs that's here, whom they play, and how many of those you know. Pages open on top of each other
  and Back goes one step at a time.
- **Extras** (collapsible), grouped under their headings; with both seasons and movies, the Movies
  tab shows movie extras and the seasons the rest.
- **Movie pages** (`tp--movie`): artwork fills the window, then **About** (the film, your copy of it
  down to colour space/audio/subs, your watching incl. each viewing), **Cast**, **More like this**
  (collection, same parent, studio, genres, `similarTitles`).

### 10.4 Settings (`Settings.tsx`)

Sections: **Appearance** (interface size 70–160 % + grow with window; theme cards with live
previews; Hollow's Eve in October switch; the current theme's options; its own-files folder),
**Ratings** (§11), **General** (Start with Windows, Keep playing in the corner, the next episode's countdown, Notice when I
fall asleep, Look up openings online, Hide spoilers, note on automatic finding, Home's rows, hidden titles), **Library folders** (list/add/set aside/bring back/forget, Look for new files, safety copies,
Copy everything for Grimoire),
**Online info** (TMDB key with a step-by-step guide, shown only by its last 4 characters),
**Controller** (§10.7), **Shortcuts**, **About** (version, check for updates, auto-check switch, credits).

### 10.5 Watch time page (`WatchStats.tsx`)

Periods: month / year / all. Tiles: time watched, episodes finished (tally), movies finished, day
streak (candles). Facts: longest day, late-night episodes (finished before 5 am), favourite weekday
and hour, biggest binge (episodes of one show in one sitting, gaps < 75 min). Charts: by
day/month, by hour (+ clock). Most watched (top 6). Your favourites (ratings, average). **Charms**
(achievements with progress). Theme words via `copy.statsFacts`, `statsLine`, `statsEmpty`.

### 10.6 Small UI parts (`src/ui`)

`icons.tsx` (line icons; themes may replace with pixel icons), `ContextMenu.tsx` (right-click menus,
per-item sound), `Typed.tsx` (typing text in themes that want it; click finishes), `scale.ts`
(whole-app zoom via the webview zoom; grows past 1440 px wide unless turned off), `settings.ts`
(`ui.*` get/set), `transition.ts` (view transitions), `keyboardNav.ts`, `UpdateNote.tsx`.

### 10.7 With a controller (`controller.rs`, `src/controller/`)

**Reading them.** A thread of its own in `controller.rs` reads them through SDL (`SDL3.dll`, loaded at runtime like mpv; without it
there's simply no controller support) and sends a `controller` event when something changes. Known as `xbox`, `playstation`,
`switch` or `steam`. **They're only held while the app is in front** (let go after 2 s in the background), so games and Steam have
them for themselves. A press counts as being awake (§9.2, fallen asleep) and keeps the screen on.

**Picked up and put down** (`pad.ts`). The first press shows where you are and presses nothing (a video just pauses). `is-pad` on `<html>`:
no mouse pointer, thicker outlines, everything bigger (`setSofaScale`, 120 % at first, never so much that less than 1060 px is left
across). A sweep of the mouse or a key puts it down; small nudges don't. The size, and a library that fills the screen, only go
back at a real click. Steam can turn a controller into a mouse and keyboard as well: what arrives within 120 ms of a press is dropped.

**The library** (`moving.ts`), with the arrow keys' way of choosing (`ui/keyboardNav.ts`), always in what's in front (menu, dialog, page):

| Button (Xbox) | Does |
|---|---|
| D-pad, left stick | Moves; held on, faster and faster. A slider: less and more |
| A / B | Opens or plays / one step back: menu, page, search, Home, top |
| X / Y | The right-click menu / search, with the keyboard on the screen |
| LB RB / LT RT | The page, season or part of Settings beside it (the TV is one of the pages and is gone through the same way; Settings come after Watch time, and LB leads back out) / a screenful |
| Right stick | Scrolls; pressed, fills the screen |
| View / Menu | "What shall we watch?" / Settings, or back to what plays in the corner |
| Left stick pressed | Peeks under the veil of what's chosen (`is-peek`), else the theme's toy (Snowdin's sign) |

**What's chosen** (`highlight.ts`, `highlight.css`) isn't a box: each theme has something of its own that goes from thing to thing. Hollow's Eve:
a will-o'-the-wisp whose light makes the stone frame glow, embers rising. Snowdin: the heart hops over, the border turns yellow, save
stars twinkle. Neon: brackets lock on, with a "P1". Velvet: a poster's box of bulbs. Paper: the editor's red pencil goes round it. Mochi:
a squishy ring with rabbit ears. Big round covers, simpler on rows and buttons. One element (`.pad-mark`), laid in the page that
scrolls up and down (not in the row, which would cut it off between two). It follows what's chosen like on a rubber band, place and size
at once: the further behind, the faster, so holding a direction never makes it jump; a sliding row takes it along. Going fast it's only
carried, stopping it arrives in style. It waits until the thing can be seen. A new theme needs a look here (Velvet's is the fallback).

**The pointer** (`controller_pointer`): the page asks for none, but Windows only listens once the mouse moves, so it's nudged by a pixel; if it
can still be seen then, it's tucked into the screen's corner and put back when the mouse is used. Only over the app's own window.
Putting the controller down takes the highlight away; where you were is remembered.

**What's chosen is always drawn.** The browser only draws `:focus-visible` for somebody using a keyboard, and doesn't count a controller:
after one mouse click on a button (closing the corner player), or with a window in front that lost the keyboard's attention, nothing was
highlighted any more. So `moving.ts` marks it as well (`data-at`), and **every style rule for it is written
`:is(:focus-visible, [data-at])`: keep it so in new ones.** When what was chosen disappears by itself, the nearest sensible thing is chosen
within a second (`keepWatch`). Picked up again, it goes on from where you were. Watch time's boxes can be stopped at, to read (`READ`).

**A video** (`usePadPlayer.ts`): A pauses, left and right 10 s, the triggers wind (further is faster), LB and RB chapters, X takes what's
offered (skip the opening, next episode; its sign is on the button), Y "What did they say?", Menu sound and subtitles, View the cast, the right stick
volume. Down goes to the buttons on the screen, B leaves them. B again: the library, screen still filled, on what you played it from.

**On the screen:** the hints (`PadHints`, with the signs and colours of the controller in hand; a Switch's A and B are where Nintendo has
them), the keyboard (`PadKeys`, each theme's own: letters that shiver in Snowdin, a board with a wandering light in Hollow's Eve)
and lists as menus (`PadChoices`). Each theme says something of its own when one is picked up, and when its battery is at 15 % or less.

**Vibration** (`rumble.ts`): goes by the theme's sounds, felt also when sounds are off; the three cards feel different in every theme, the end
of a row is a small bump. A PlayStation controller's light takes the theme's colour.

**Tried for real** (2026-12-27): an Xbox controller, with Steam running (its desktop layout empty). Not yet: PlayStation, Switch, Steam Controller. The older Steam Controller (2015) can't vibrate.

### 10.8 Da Librarby TV (`library/tv.rs`, `feed.rs`, `src/tv/`, `tv/`)

The library as channels that are always on. 24 TVs, four a theme; which one, and everything else about the TV, is chosen **on the TV**, not in Settings.

- **Two ways in** (the owner, 2027-01-01; a row with a big TV on Home took too much room and is gone): the tab **TV** between Movies and Watch
  time, in every theme; and a **little drawn TV** in the scene on Home, in the two themes that have one. It fills the window and covers the
  page that was open; Back leads to that page again. It grows out of what was clicked and shrinks back into it (in Snowdin the heart flies
  from there into the dark, and back).
- **It stays off until somebody switches it on:** with every start of the app, and neither way in switches it on. A click on the dark screen
  does (P, or A), and it says so. Left on, it goes on in the drawing, silent, while that can be seen.
- **The little ones** (`LittleTv.tsx`: the button, what it says, when the picture runs; `extras.TvDrawing`: the looks). Snowdin: on a sled under
  the street lamp, its cable through the snow to the library. On: its light on the snow, the snowman turned to it, eating popcorn. Off: snow
  piles up on it over nine minutes, and slides off when it's switched on. Hollow's Eve: crooked among the pumpkins with a bent aerial and a
  vine; on: its light on the patch, and the black cat looks over now and then; off: now and then a pair of eyes in the dark glass.

- **What's on** (`tv.rs`, so another device can ask for the same one day): a TV day runs from 5:00 to 5:00 and is worked out once
  (`tv_plan`). Channels: Everything, Anime, Cartoons, Films, After dark, openings and endings, one show all day, and the owner's own (any
  shows). Channels with too little to show stay away; so Films appears once two films were seen.
- **No spoilers:** only episodes that were seen, unless told otherwise. A show seen elsewhere is said once (`ui.tvShow`). Comedies in
  cartoons have nothing to spoil: any episode.
- **It counts nowhere else.** Its diary (`tv_log`) is its own; coming back to a programme within half an hour is one line. "Watch it
  properly" opens the normal player at that spot, and that does count.
- **Keys:** ↑↓ zap, ←→ volume, digits, G guide, O options, T another TV, B from the beginning, W properly, F up close, P on/off, M quiet,
  F11 full screen, Backspace back. The same in every theme. A controller is the remote (`usePadTv.ts`); LB and RB go on to the next page. A sleep timer fades it out and switches it off.
- **Subtitles** follow the show's own choice; with none, English instead of another language (`readable`). They go above the words about the programme.

How it works:
- Each theme's page is one self-contained file (`/tv/<theme>.html`, made by `tv/app/vite.mjs`), in one frame that is **moved** (`moveBefore`)
  between a parking place (as big as the window, out of sight) and the whole window, never loaded twice. Made a few seconds after the start, it
  runs there for 2.5 s and draws everything once (`warming`): without that the first way in stood still for up to half a second. `window.__tv` (engine) and `tvPage` (page) talk to each other.
- For the little one, and for light, puddles and reflections: pictures from the hidden second player (`feed.rs`). The engine itself works out what
  the little one shows (`little()`); the page sleeps then. Big: the real player under the
  page, seen through a hole cut in the page (`open1` in `after.js`), only once mpv has told its place three times since the file or the place changed.
- What covers the screen between two channels waits for the new picture (up to 2.6 s).
- Out of sight the page stands still: no frames, no CSS animations (`html.still`), and the file is let go after a while.
- All page scripts share one scope: names in `tv/app` must not exist in a theme's page, and names from the library go through `plain()`.
  `src/tv/pages.test.ts` checks both.
- HDR needs no correction in the small picture (compared with the player on the one HDR film, 2026-12-31).

---

## 11. Ratings

Code: `library/rating.rs`, `src/rating/*`.

- One score per item, **10..100** (= 1.0..10.0 in tenths); kinds `title`, `season`, `file`. Styles
  only change how it's shown and picked, never the stored score: **stars** (1–5, halves), **score**
  (1–10 with decimals), **thumbs**, **tier list** (S–F), **theme stickers** (five of the theme's own),
  **feelings** (one sticker: not for me / liked it / loved it). Settings `ui.rating`: style, on
  covers (row / hover / corner / off), on season tabs (corner / under / off), on episode pictures,
  "Your favourites" row (≥ 80).
- Rate from a page (facts), right-click, an episode's card, or the "Rate" window.
- **"How was it?" notes** on Home: things finished by watching (whole title, or a season of a
  multi-season show not yet finished) in the last 30 days, not rated, not dismissed.

---

## 12. Themes

Code: `src/theme/` — read `src/theme/README.md` for the full how-to (adding a theme, CSS variables,
extras API). This section is the summary plus what's not written there.

### 12.1 The six themes

| id | Name | Character | Light/dark |
|---|---|---|---|
| `velvet` (default) | Velvet | Cinematic dark, glass, gold accents | dark |
| `paper` | Paper | Film magazine: warm paper, serif headlines, red spot colour | light |
| `neon` | Neon | Synthwave arcade, sidebar navigation (the owner's favourite when the first four were made) | dark |
| `mochi` | Mochi | Pastel, rounded, floating pill navigation | light |
| `snowdin` | Snowdin | Cozy snowy pixel town after Undertale (fan theme), all pixel text, top navigation | dark |
| `hollow` | Hollow's Eve | Pumpkin patch on Halloween night, smooth vector art, cute with creepy surprises | dark |

- Applied by `data-theme` on `<html>`; `base.css` is the shared layout reading CSS variables; each
  theme sets variables in `[data-theme="x"]` (also drives its preview card) and real-screen rules
  under `:root[data-theme="x"]`. Window title bar follows light/dark.
- **October switch:** Hollow's Eve takes over in October if `ui.seasonal` is on; the chosen theme
  returns in November or as soon as a theme is picked by hand (`ui.seasonalSkip` = that year).
- **Extras** (`ThemeExtras` in `themes.ts`): `options` (own settings; ids `sounds`, `volume`,
  `typing`, `music`, `intro` are understood by the app), `apply`, `copy` (texts, see `copy.ts`),
  `typing`, `sounds` (synth tones or recordings), `icons` (pixel icons), `ownFiles` (owner's own
  font/sounds/music folder), `brandClick`, `PlayIntro`, `TvDrawing` (the little TV in the scene on Home), `Decor` (drawn behind the library).
- **The veil in each theme:** a curtain that gathers as it parts (Velvet); a censor's bar pulled off, then the
  print's dots shrink around the picture in colour (Paper); a channel tuned in: static, a hot line, torn open, locked (Neon); a
  sleeping cloud that wakes and drifts off (Mochi); a heart frozen in ice that beats until it shatters, and that ploughs the snow
  off the words line by line (Snowdin: 22 frames in `snowdin/art/ice.png`, drawn by `scripts/art/snowdin-ice.py`, counted
  as a whole number (`--ice`), so leaving halfway runs back frame by frame); fog, sometimes with eyes in it (Hollow's Eve: the owner's favourite of all of them,
  the measure for the others: slow, overlapping, soft edges. Leave it as it is). Every one has to look right when
  it's left halfway: transitions, not keyframes, for whatever moves. A film
  between the episodes: a signpost on the path in Snowdin, a headstone with its poster in Hollow's Eve. Words in `copy.ts`
  (`veilOffer`, `filmHere`, `lookBack`, `storySoFar`). Covered words need `text-shadow: none`, or they can be read by their shadow.
- **What shall we watch? in each theme** (`base/tonight.css` holds the stage, each theme its own opening): tickets printed and torn off
  (Velvet), a page turned and the critics' stamp (Paper), a slot machine whose reels stop one by one (Neon), capsules that wobble and
  pop (Mochi), presents in the snow (Snowdin: `snowdin/art/presents.png`, a dog looks out of the third), three doors, each of its own,
  eyes behind the third's window (Hollow's Eve: `hollow/art/door-*.svg`). Words in `copy.ts` (`tonight`). The library behind isn't
  drawn while it's open. The times in the CSS (`--opens`) and in `Tonight.tsx` (`FIRST`, `NEXT`) belong together.
- **Rule:** every new interface piece uses theme variables (no fixed colours/fonts) and is checked
  in **all six themes, including the small previews in Settings → Appearance**.

### 12.2 Snowdin (`src/theme/snowdin/`)

Built in 6 stages after a mockup (`docs/themes/snowdin/mockup.html`). Everything is pixel art drawn
from code (1 art px = 3 screen px), **own-made only: nothing from Undertale in the public repo**
(art, sounds, wording). Options: battle start (Encounter play intro), heart colour (soul colours +
any colour), colour only the pointer, music level, sound volume. Pieces: falling snow (`Decor`),
town and forest scenes on canvases with live trees (`scenes.ts`, `woods.ts`: shake snow off,
falling clumps, eyes), the swinging town sign with a sleeping dog (`sign.tsx`), eaves with a
string of lights you can play (`lights.tsx`), a little TV in the town (`TvDrawing.tsx`, §10.8), snow piles on every cover (`covercaps.ts`,
`snowcap.ts`), heart pointer, pixel icons, typed text with `*` marks, square-wave blips
(`sounds.ts`), Check on movie pages, LV/HP stats on season cards, search secrets. Own-files folder:
the owner can drop their own font/sounds/`music*.ogg` (they did add 4 Undertale tracks to their own
folder; never commit such files).

### 12.3 Hollow's Eve (`src/theme/hollow/`)

Built after a mockup (`docs/themes/halloween/mockup.html`); name chosen by the owner; "in between"
cute and creepy; titles and stone tablets in IM Fell English by default, other fonts (Creepster,
Germania One, Cinzel Decorative, …) selectable (`fonts.ts`). Smooth vector art drawn
in code (`art.ts`; art variables are `--he-img-*` — a `--he-pumpkin` image once clobbered the
`--he-pumpkin` colour). Pieces: pumpkin patch scene with haunted house and valley under the
spotlight, graveyard with tomb on show pages (`scene.ts`, `scenes.ts`, `house.ts`, `tomb.ts`,
`tombstones.ts`, `trees.ts`, `grass.ts`, `pumpkins.ts`), the slice of earth under the patch with
buried things (`under.ts`), top bar with Jack the lantern, branch, bats and spider (`logo.ts`,
`branch.ts`, `topbar.ts`, `spider.ts`), a little TV in the patch (`TvDrawing.tsx`, §10.8), black cat (`cat.ts`), falling leaves with rare moments
(`leaves.ts`, `moments.ts`), embers, stone tablets for descriptions (`tablets.ts`), stone frames and
little friends on covers (`frames.ts`, `friends.ts`), custom pointers that turn into what they point
at (`pointer.ts`, `autoscroll.ts` for middle-click scrolling), candle play intro (`Candle.tsx`),
public-domain recordings (`sounds/`, sources in `sounds/CREDITS.md`). Options: spooky surprises,
music, title font, tablet font, pointer, pointer over buttons, pointer turns into things, volume.
Performance machinery: `clock.ts` (steps all little movements together ~36×/s), `freeze.ts`
(scenery holds still behind dialogs and while scrolling), frames/friends pre-rendered as bitmaps in
idle moments (`art.ts` `flatten`/`inTurn`; frames are generated `.he-fr-N` rules, sized ahead for
covers not yet on screen), and the decor's per-cover work keeps running on hidden pages so they
come back ready (§14). The owner mostly uses
it in October and wants more polish on small things like the pumpkins.

### 12.4 Sounds and music

`sound.ts`: theme interface sounds `move`, `select`, `back`, `save`, `nope`, `text`, `reveal` (a card opening); never during a
video or while the app is in the background; elements can ask for one with `data-sfx`. The sound
engine and recordings are prepared quietly ~6 s after start (`warmSounds`), so the first click
doesn't stutter. `music.ts`:
own-files music loops in the library at the theme's music level, several files take turns with
fades; pauses during videos and while minimized.

---

## 13. Smaller features

- **Update check** (`update.rs`, `UpdateNote.tsx`): asks GitHub's latest release a little after start
  and twice a day (switch in About); shows a note with Download (asset ending in `-setup.exe`) and
  Later (skips that version). Installing stays manual.
- **Start with Windows** (autostart plugin, `--autostart` → starts minimized).
- **Single instance**; **window state remembered**; window hidden until first frame.
- **Copy for Grimoire** (`library/grimoire.ts`, `grimoire.rs`): for the owner's own "Grimoire" app.
  A cover's menu (a title + its movies/spin-offs) or Settings → Library folders (everything) copies
  JSON (`app: "Da Librarby", for: "Grimoire", version: 1`) with each file's role, season, episode,
  name, drive + Windows drive label, size, resolution, codec, bit depth, HDR, audio tracks, each
  title's original language, plus every title name in the library. Unread files are read once (30 s
  wait each). Text goes to the clipboard via the backend (the page may lose clipboard rights during
  a long export). **Its shape is checked by `library/grimoire.test.ts`: change Grimoire too if it
  changes.**
- **Open folder / file location** in Explorer from menus and pages.

---

## 14. Performance

Goal (owner, 2026-10-29): **144 fps with under 0.1 % missed frames**. Last measured state
(2026-10-30): whole stress run ~1.07 % missed. Remaining hot spots are one-off GPU-heavy moments in
Hollow's Eve (theme switch, Settings opening, corner player, opening a show) — mainly the pumpkin
patch SVG (~3.7k shapes, 39 blurred) being rasterized; fixing it means splitting the static and
animated parts of the scene.

**Tools:**
- `Ctrl+Shift+P`: live frame meter (fps, missed frames, slowest frame).
- **Stress test:** `powershell -ExecutionPolicy Bypass -File scripts/stress.ps1 -Label <name> -Big 1500`
  (~15 min, hands off; closes and restarts the installed app; results in `.debug/perf`). Routines in
  every theme: idle home, scrolling, row paging, grids, show pages, search, Settings, player, corner
  player; optional second round with the library copied to N titles. Nothing of the owner's is
  changed (progress not saved, muted, theme restored). Report:
  `node scripts/perf-report.mjs .debug/perf baseline` (compare with an earlier run by label).
  **Ask the owner before running it** (it takes over the app for ~15 minutes) unless they said otherwise.
  Quick reruns of one thing: `-Themes hollow -Only home-scroll,settings` (routines: `idle`,
  `home-scroll`, `rows`, `grid`, `show`, `search`, `settings`, `player`; app flags in `perf.rs`).
  The app flag `--stress-stay` keeps it open afterwards (last theme, big library) for a closer look.
  Result files stay local in `.debug/perf` (gitignored); the numbers that matter are copied below.
- **Profiling the installed app:** start it through WMI with the web view's debugging port open
  (`cmd.exe /c set WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333&& start "" "<exe>" <args>`;
  close the app first, or the args go to the running copy), optionally with
  `--stress --stress-only=<routine> --stress-stay`, then record a Chrome trace over the DevTools
  protocol (Node's built-in WebSocket) and sum time per event (style, layout, paint, layerize, GPU).
  The October helper scripts were scratch files and are gone; rebuild them from this description.
- `DA_PROFILE=1` builds keep code readable for profiling.

**Measured (missed frames, baseline 2026-10-29 → 2026-10-30):**

| Hollow's Eve | before | after | | Big library (1,500 titles) | before | after |
|---|---|---|---|---|---|---|
| idle Home | 3.6 % | 0.4 % | | Hollow grid scroll | 56.5 % | 0.5 % |
| Home scroll | 13.2 % | 3.4 % | | Hollow idle | 42.7 % | 1–6 % |
| tab switch | 19.5 % | 4–9 % | | Hollow Home scroll | 51.6 % | 4.1 % |
| search | 11.7 % | 3.5 % | | Hollow tab switch | 94 % | 32.5 % |
| Settings scroll | 18.1 % | 2.6 % | | Snowdin tab switch | 68 % | 15.7 % |
| corner-player browse | 11.6 % | 0.6 % | | Snowdin search | 28 % | 1.9 % |
| show page close | 6.2 % | 1.5 % | | Paper/Neon theme switch | 54 % | 2–6 % |
| show page open | 8.9 % | 10.0 % | | | | |
| Settings open | 25 % | ~17–21 % | | | | |
| corner player open | 27 % | 22.6 % | | | | |
| theme switch | 26.8 % | ~40 % (varies a lot) | | | | |

Opening/closing a show page got a further fix after the last full run (the page behind it kept
but not drawn): by hand 12–34 → 4–16 missed frames opening, 16–20 → 8–11 closing.

**Lessons (keep regressions out):**
- Unique inline custom properties on many elements kill style sharing → per-item looks go into
  generated classes (`.sd-cap-N`, `.he-fr-N`), and a cover's colour sits only on its picture.
- `visibility:hidden`/`display:none` on big subtrees forces full restyles → use `content-visibility`.
- Pictures handed through a variable (`background: var(--x)` with a data/blob URL) are re-read for
  every element → write the concrete `url(...)` into a generated rule.
- Finished animations with fill `both` keep compositor layers (once 137 layers) → entrance
  animations use `backwards`.
- Measuring (`offsetWidth`, `getBoundingClientRect`) in rAF, on hidden pages, or for every cover
  forces layout → use sizes the browser reports (ResizeObserver, IntersectionObserver) and measure
  once per kind of cover.
- Many small CSS animations on SVG parts repaint everything → step them together (`clock.ts`).
- Detailed SVGs with blur/drop-shadow are re-drawn by the graphics card for every cover → flatten
  them to PNGs (`art.ts` `flatten`, shadow baked in, key includes the screen's pixel ratio), **one at a
  time in idle moments** (`inTurn`): flattening all at once once froze the app for 300 ms.
- Big pages: keep them mounted but hidden with `content-visibility: hidden` (keeps the scroll
  position) instead of re-making them: Home on other tabs, the page behind a show page
  (`.is-covered`), the library under the player. Code that walks or measures the page skips
  `.is-covered` parts, and timers on hidden parts pause (Spotlight, Hollow's Eve's friends).
- First-use costs are paid early, in idle moments: fonts (4 s after start), sounds (6 s), an
  invisible render of Settings (8 s, and 3 s after a theme change).
- Opening Settings and switching tabs go through React's `startTransition`.
- Moving scenery holds still while scrolling and carries on afterwards (`freeze.ts` `scrolling()`,
  used by the clock and the spider).
- Whole-page walks skip covers (e.g. the scrollbar redraw on theme change: 1.7 s → 0.2 s with a big
  library).

---

## 15. Building, testing, installing, releasing

### 15.1 Prerequisites (on this PC)

The project lives in `C:\Dev\Da Librarby`, beside the owner's other projects (until 2026-12-22 it was
in `C:\Projects`). Nothing in the repo depends on the location; after moving it again, leave out
`src-tauri/target` (it stores full paths) and let it build fresh.

Blender 5.3 (only to rebuild the TV pictures: `blender -b --factory-startup -P tv/build/hollow.py -- OUT_FOLDER 100 160`, then to webp in
`tv/art` (without more words it makes everything; add `room,wide`, `screen`, `candleL,candleR,fire` or `mini` for a part); its cat: `hollow-cat.py -- OUT 150 72 none all 0/2` and `1/2` at the same time (about four minutes; `none tail` only the tail), then `pack-cat.py`; the page (`cat3`) turns, blends and bends those pictures in a small shader, so nothing it does moves in steps; `grown.py` has the shapes for living things; Neon's alley: `tv/build/neon.py -- OUT 100 110`, about six minutes, then `tv/build/pack-neon.py -- OUT tv/art/neon`;
Velvet's palace the same way with `palace.py` and `pack-palace.py`; Mochi's bunny with `bunny.py -- OUT 1 80 PART` once per part (plate, body, bits, tum, bear, chick, seal; two at a time, three fill the graphics memory), then `pack-bunny.py -- OUT tv/art/mochi/bunny`; all run by Blender; the mock-up's own fonts `@fontsource/limelight`, `@fontsource/ribeye`, `@fontsource/unifrakturmaguntia`, `@fontsource/old-standard-tt`, `@fontsource/gochi-hand` and `@fontsource-variable/playfair-display` (all from npm, free licences) come with `npm install`), Rust (rustup), Node.js, Visual Studio C++ build tools, `libmpv-2.dll` in `src-tauri/lib`
(`scripts/setup-mpv.ps1`, pinned to shinchiro release 20261005, ~120 MB, not in git), `SDL3.dll` beside it
(`scripts/setup-sdl.ps1`, SDL's own Windows build 3.4.18, 2.8 MB, zlib licence, not in git), `npm install`.

**Tools on this PC** (checked 2026-12-05; add a line whenever Claude installs something): git, GitHub
CLI `gh` (releases), Node 24/npm, Rust stable with `clippy` and `rustfmt`, Visual Studio Build Tools
2022, VS Code, `py` launcher (the WindowsApps `python.exe` is a Store stub;
Pythons 3.9/3.10/3.13), `sqlite3` (from the Android SDK's platform-tools), ripgrep `rg`, winget,
ffmpeg/ffprobe (winget, Gyan build). Not installed: 7-Zip (Windows' `tar` reads .7z instead).
Nothing else needed installing in the 2026-12-05 tools review: the checkers below run through `npx`
or a scratch folder, and the screenshot tool uses Node's built-in WebSocket.

**The owner's other project** (Grimoire, in `C:\Dev\Grimoire`) often has its own dev server running
on port 1420 and its own `tauri dev`. Leave its processes alone.

### 15.2 Build and install (after every change to the app)

```
powershell -ExecutionPolicy Bypass -File scripts/install.ps1
```

Builds the NSIS installer (`npm run tauri build -- --bundles nsis`), then runs `install-app.ps1`
**through WMI** so the install lands in the real AppData (not Claude's sandbox): closes the running
app, silent per-user install, refreshes Start Menu/desktop shortcuts and the icon cache, writes
`src-tauri/target/install.log`. `-Launch` starts it afterwards. The app is often not left running:
check with `Get-CimInstance Win32_Process` and start it via WMI. Closing/relaunching the app for
this is fine even while the owner watches something.

### 15.3 Tests

- `cargo test` in `src-tauri` (66 tests, all passing on 2026-12-05): parsing, scanning, DB apply,
  watch history, ratings, matching (with fake AniList), TMDB mapping, One Pace, update parsing.
- **Real-folder checks (ignored by default, need the drives):**
  `cargo test dump_real_libraries -- --ignored --nocapture` (prints what the scanner makes of
  F:\Anime, F:\Cartoons, H:\Cartoons, F:\Mobies, D:\Anime, D:\Cartoons, D:\Mobies, D:\Shows) and
  `cargo test live_anime_matching -- --ignored --nocapture` (matches the real anime folders against
  live AniList). **Run these after any parsing/matching change.**
- **Openings in the real library** (after changing `skips.rs`/`openings.rs`): with `SKIPS_DB` = a *copy* of
  library.db, `cargo test skips_in_a_real_library -- --ignored --nocapture` (`SKIPS_EACH` episodes a show, asks AniSkip)
  and `openings_in_a_real_library` (by ear only, `SKIPS_SHOW` picks a show). Quicker with
  `--config 'profile.dev.package.da-librarby.opt-level=2'`. Needs ffprobe.
- **Search and Tonight in the real library**: with `SEARCH_DB` = a *copy* of library.db, `cargo test search_in_a_real_library -- --ignored
  --nocapture` (`SEARCH_FOR=a,b,c`; `TITLES_TO` writes the titles as the interface gets them, to deal cards from with `suggest`). Keep both files out of the repo.
- **TV in the real library**: with `TV_DB` = a *copy* of library.db (its TV tables are written to), `cargo test tv_in_a_real_library -- --ignored
  --nocapture` prints every channel and what would be on.
- `npx tsc --noEmit` type-checks the frontend (clean on 2026-12-05; strict, no unused locals/params).
- `npm test` runs the interface checks (Vitest, 80 on 2026-12-27, about a second), kept beside the
  code they check: `library/watching.test.ts` (`canResume`, `timeLeft`, filler,
  episode codes and names, cover descriptions), `library/story.test.ts` (the veil, films in place, the look back, starting over), `library/tonight.test.ts` (which cards and why, the filters, Home's rows), `controller/rules.test.ts` (whose buttons say what, sticks, winding, the keyboard on the screen), `rating/scale.test.ts` (every rating style turns a
  choice into the same 10–100 score and back), `player/tracks.test.ts` (track names, remembered
  audio/subtitle choices, times), `player/rules.test.ts` (which subtitles, skipping by itself, nobody there) and `library/grimoire.test.ts` (the exact text "Copy for Grimoire"
  makes, which Grimoire depends on). They run in Node with the backend faked (`vi.mock`); a check
  that needs a page uses `// @vitest-environment happy-dom`. Screens themselves are still checked by
  looking at them (§15.4 screenshots).

**Code checkers** (all clean since 2026-12-05; keep them that way):
- `npm run lint` — ESLint (`eslint.config.js`): TypeScript recommended rules, the React hooks rules
  `rules-of-hooks` and `exhaustive-deps`, unused code (names starting with `_` allowed). The
  React-compiler-style hooks rules (set-state-in-effect, refs, purity, immutability) are left off:
  they flag patterns this app uses on purpose. Effects that deliberately leave something out of
  their dependencies say why in an `eslint-disable-next-line ... -- <reason>` comment.
- `cargo clippy --all-targets` in `src-tauri`.
- `npx knip` — unused files/exports/packages. Expected leftovers: `scripts/*.mjs` (run by hand) and
  ~15 exported types that describe data shapes (kept on purpose).
- `npm audit` — dependency security warnings (0 after updating Vite to 8.4.1 on 2026-12-05).

### 15.4 Dev runs and looking at the app

**The dev copy:** `powershell -ExecutionPolicy Bypass -File scripts/dev-copy.ps1` (run it in the
background; output in `.debug/dev-copy.log`) starts a **separate copy** of the app (identifier
`com.dalibrarby.dev` from `scripts/dev-copy.json`, its own data) beside the installed one, with live
reload, its dev server on **port 1430** (1420 is often Grimoire's), and the web view's debugging port
**9333** open. First start compiles for a few minutes; it's ready when `http://127.0.0.1:9333/json`
lists a page. Started by Claude, its data is in the sandbox's LocalCache: a test library (a copy of
real data with ~4,300 pictures as of 2026-12). Stop it with
`powershell -ExecutionPolicy Bypass -File scripts/dev-copy-stop.ps1`. **Never stop processes by
matching command-line text** (it also kills the shell doing the search and can hit other projects);
the stop script follows the process tree instead.

**A pretend controller:** in a dev build, `controller_pretend` (`kind`: xbox, playstation, switch, steam or null to unplug;
`buttons` as bits, `axes`) makes one through SDL itself, so everything but the real hands is tried, and gives back
what it would have felt. The window must count as in front (`Emulation.setFocusEmulationEnabled`).

**Screenshots:** with the dev copy running, `node scripts/shot.mjs --themes all --name home --size 1440x900`
saves `.debug/shots/home-<theme>.png` for every theme (themes shown with the dev-only hook
`window.__da.forceTheme`, never saved; `window.__da.play(fileId, {resume})` opens the player, and
`__da.watch.idle` can be replaced to fake being away). `--do "<js>"` runs something in the page first (e.g.
`document.querySelector('.row .card')?.click()` opens a show page), `--wait` gives it time.
Use this to check every interface change in all six themes (and Settings → Appearance previews).
Claude reads the PNGs directly.

Other notes: `npm run tauri dev` alone uses port 1420 and the identifier of the real app (sandboxed
DB when started by Claude). `.debug/watchsnap.py` saves/restores watch data around tests (local
only). Keep dev copies muted. Never capture the screen with CopyFromScreen while the dev window may
be behind others (it once captured the owner's screen); use the CDP screenshots above. The owner's
screens: 2560×1440 (primary) and 1920×1080. To test a fresh install, move the dev copy's
Roaming/Local `com.dalibrarby.dev` folders aside; adding `"version": "0.1.0"` to
`scripts/dev-copy.json` fakes an older app (for the update note).

### 15.5 Releasing a version

1. Bump the version in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`,
   `src-tauri/tauri.conf.json` (and `Cargo.lock` follows on build).
2. Write `docs/release-notes/vX.Y.Z.md` (plain language, grouped by feature, ending with the
   "Installing" section; see earlier notes).
3. Build with `scripts/install.ps1`.
4. Commit, push, then `gh release create vX.Y.Z <installer> --notes-file docs/release-notes/vX.Y.Z.md`
   with the NSIS exe from `src-tauri/target/release/bundle/nsis/` (GitHub renames it to
   `Da.Librarby_X.Y.Z_x64-setup.exe`; the update check needs an asset ending in `-setup.exe`).
5. **Ask the owner before publishing a release** (it notifies every installed copy, including the
   sister's).

---

## 16. Decisions and why

- **Own thin libmpv binding** (`mpv.rs`) instead of `tauri-plugin-libmpv` (dormant since Nov 2025);
  embedding mpv was the riskiest piece and was built first.
- **Video under a transparent web page** in one window: smooth, any format mpv plays, no
  transcoding; the cost is that the mini player has to be the whole window.
- **Controllers through SDL** (`SDL3.dll`), not the browser's own gamepad support: that doesn't know the Steam Controller
  (the owner's main one, once it's there), can't tell a Switch controller's buttons apart and has no light or battery.
- **No folder watchers:** F: and H: are USB drives; watching holds folders open and Windows then
  refuses "safely remove". Instead: drive letters every 20 s + rescans on window focus.
- **Never delete rows** for missing files (`present = 0`): unplugged drives must not lose history.
- **Category folders detected per title**, so whole drives (`F:\`, `H:\`) work as one library.
- **AniList for anime, TMDB for shows/movies and anime episodes:** AniList knows anime seasons well
  but has no per-episode info; TMDB has episode stills/descriptions.
- **"No info beats wrong info"** in episode mapping.
- **Hand-made choices are locked** and survive every automatic re-match; re-matching is driven by
  version constants so improvements reach existing libraries once.
- **TMDB key only in the local DB**, never readable by the page (`ui.` prefix rule).
- **Snowdin uses only own-made art/sound/text** (public repo); the owner can add real game files
  privately through the own-files folder.
- **README has no screenshots** — the owner doesn't want their library public. Keep personal data
  (names, emails, library contents beyond what tests already show) out of the repo.
- **Window hidden until first frame**, theme cached in localStorage: no flash of the wrong theme.
- **Library kept mounted** under the player and Home kept mounted under other pages (speed).
- **One Pace guide from one-pace-metadata on GitHub** (onepace.net's API is gone).

---

## 17. Cleanup candidates

Found in the 2026-12-05 review and tools check. Nothing here is broken for the owner; these are
tidy-ups to weigh. Remove an item when it's done (and log it in §20). The first round (the "time
left" mismatch, credits, user agents, stale notes, dead code, helper duplication, ESLint, unused
exports, clippy) was done on 2026-12-05.

- `csp` is null in `tauri.conf.json`: a content policy would be a second lock behind the player's gate (§9.1). Needs trying in every theme and TV.

**Structure (bigger, only if worth it)**
1. `PlayerView.tsx` still holds a lot of state (its timers moved into hooks on 2026-12-26); the corner box and the
   seek bar could follow.
- At some window sizes a hair-thin vertical line shows beside the big pumpkin on Hollow's Eve's Home: the edge of its warm light (`warmR` in
  `pumpkins.ts`, blended with `screen`, clipped). Neither crisp edges nor clipping a group round it helped.
- The pages in `tv/` still have the mock-ups' way of waking a TV with two clicks (`L.poke`, `pokedAt`); in the app one click does it (`after.js`).
- Snowdin's font (Pixelify Sans) draws 5 like S and 2 like Z, so times and counts are hard to read unless an own font is added. The TV
  mock-up's numbers font (`tv/snowdin/numbers.woff2`) could go in front of it in the app too.

---

## 18. Ideas and plans

**The plan:** `docs/plans/next-rounds.md` (2026-12-26) turns the researched ideas into six rounds: 1 nothing
gets lost (+ filler marks), 2 the player, 3 spoilers and coming back, 4 choosing, 5 channels, 6 memories.
It has a verdict on all 26 ideas, open questions for the owner and technical notes per round. **Rounds 1
to 4 and controller support are built** (2026-12-27; not released on GitHub yet: the owner wants one release after all six).
5, channels, is built too; it was designed one theme at a time, Hollow's Eve first (`tv/looks/`: four TVs,
all kept, approved 2026-12-27), then Snowdin (`tv/snowdin/`: four TVs, the fourth
swapped for a snowplough on 2026-12-28), then Neon (`tv/neon/`: four TVs, accepted
2026-12-28), then Velvet (`tv/velvet/`: four TVs; "not entirely
happy", to be looked at again when the owner feels like it), then Paper (`tv/paper/`: four TVs, 2026-12-30, waiting for the owner's
verdict), then Mochi (`tv/mochi/`: four TVs, 2026-12-30; three accepted ("I like them a lot"), the bunny made again in Blender the same day: "this is great"). A quality check of all 24, theme by theme, is finished (`docs/plans/tv-quality-check.md`): Hollow's Eve done 2026-12-31 (his four wishes on it included), Snowdin the same day ("I like it very much"), Velvet, Neon, Paper and Mochi done the same day. All six themes have their TVs now;
they are in the app since 2026-12-31 (§10.8), waiting for the owner's verdict; next their sounds (with the sound-check skill), then round 6. The owner only ever uses Snowdin and Hollow's Eve, so the critique of the other themes' looks is Claude's job. Every theme gets four TVs of its own (owner, 2026-12-27); what the owner decided is in the plan;
not built until they've said yes to it. The owner is trying controllers for real (Xbox so far, §10.7).
Night sound has his OK; clear voices in surround too; still to hear: the gentler stereo version (2026-12-27). "Pick together" is
talked through with the owner before it's built. Keep it current: tick rounds off there as they're released.

**Researched ideas:** `docs/research/other-apps.md` (2026-12-26) compares streaming services, home library
apps and trackers with this app and lists 26 numbered ideas (its §7). Its Reddit part was searched by
ChatGPT's agent, since Claude can't open Reddit.

From earlier sessions (owner's wishes or postponed):
- **AniList sync** (watch progress to the owner's AniList account) — postponed by the owner.
- **On the TV and the phone** (owner, 2026-12-27: wants the app on their Android TV itself, the always-on channels above all, and
  asked about the phone). Not started. The idea: one Android app with a TV and a touch side; the PC keeps the files and the one
  database and serves both, so it has to be on. The TV is a 2019 budget set (4 x Cortex-A53, Mali-470, 2 GB memory, 8 GB storage,
  Android 9), so its side has to be light: ready-made pictures, little animation. To test on the set first: 10-bit HEVC (80 % of
  the 4,888 files whose details are saved; no maker's page confirms it), styled ASS subtitles (half) and PGS (a third). AV1 (8 %)
  probably has to be converted by the PC while it plays. So the channels' schedule (round 5) shouldn't live in the PC's page only.
- **Phone remote** — postponed by the owner.
- **More polish on Hollow's Eve's small things**, like the pumpkins.
- **Performance:** split Hollow's Eve's pumpkin patch into static + animated parts (§14).
- Snowdin "bring your own files" already exists for font/sounds/music; could extend to more.
- *(Owner: add anything you'd like the app to do here, or just tell Claude.)*

---

## 19. Conventions

- **Words:** code comments, UI text, commit messages and release notes are plain English describing
  what happens for the person using the app ("Going back to Home is quicker: …"), not jargon.
  Commit messages are one descriptive sentence or a short paragraph. UI copy is friendly and short.
- **Code comments** explain *why* and the human-visible effect; doc comments on every function/type.
- Rust: errors to the page as `String`; DB access only through `Library::with_db`; all metadata SQL
  in `metadata/store/`, library SQL in `library/db/`, `watch.rs`, `rating.rs`. A file that grows
  past ~1,000 lines gets split into a folder of parts (as `db/`, `store/`, the stylesheets).
- Frontend: all backend calls through `src/library/api.ts` (or the small modules that own their
  feature: `player/mpv.ts`, `ui/settings.ts`, `theme/*`); React function components; settings via
  `getSetting`/`setSetting` with `ui.` keys.
- Styling: shared layout in `base/` (listed in order by `base.css`) reading variables; per-theme
  rules in the theme's file (Snowdin and Hollow's Eve: their `styles/` parts);
  hidden decoration slots (`.hero__decor`, `.tp__decor`, `.nav__decor`, …) for themes.
- Git: commit at sensible milestones; push after committing (owner's wish since 2026-12-05);
  never force-push or rewrite history without asking. This repo's `user.email` (local git config)
  is GitHub's private address `127124460+xburrito64@users.noreply.github.com`: the owner's account
  blocks pushes of commits carrying their real email.

---

## 20. Change log

Newest first. One line per change (or batch), dated. Version releases are described in detail in
`docs/release-notes/`.

- **2027-01-01**: The TV has a tab of its own and, in Snowdin and Hollow's Eve, a little drawn TV in the scene on Home; the row on Home is gone. It starts off and stays off until it's switched on. "T, another TV" works in every theme (it was only in Hollow's Eve). Back leads to the page it was opened from; LB and RB go through it. The first way in no longer stutters. Tab names stay on one line in small windows.
- **2026-12-31**: The TV's small things: the diary puts one programme on one line and adds up right, subtitles go above the words and are English when nobody chose, the controller and arrow keys find the TV on Home, Snowdin's shop and snowplough are whole on Home, no cost while it's out of sight (missed frames 3.6 % -> 0.35 %), no HDR "correction" (it made colours glaring). The players only take the app's own commands and settings (§9.1). New section §10.8.
- **2026-12-31**: The TV in the app runs: a row "On TV" on Home with the theme's own little TV and real episodes, a click makes it fill the window with the real player behind its glass (`src/tv/`, `tv/app/`). All 24 TVs looked at with real episodes.
- **2026-12-31**: The TV in the app, begun (branch `tv-in-the-app`, not finished, nothing to see yet): what's on, own channels and the TV's own diary (`library/tv.rs`, schema 21: `tv_channels`, `tv_channel_shows`, `tv_plan`, `tv_log`, `tv_songs`), a small picture feed (`feed.rs`). The mock-ups moved from `docs/tv` to `tv`. State and next steps: `docs/plans/tv-in-the-app.md`.
- 2026-12-31: Quality check, Mochi's TVs (mock-ups only), small repairs: sweets that lie in their jars, holes and sprinkles in the right place on the biscuit, a house with a roof. The check of all 24 TVs is finished.
- 2026-12-31: Quality check, Paper's TVs (mock-ups only): the comic no longer says "undefined", stories end with a sentence, a 5 that isn't an S (`tv/build/hand5.py`), the pop-up book's title clear of the channel number, tidier rooftops, four red corners and clean water in the folded valley.
- 2026-12-31: Quality check, Neon's TVs (mock-ups only): the back alley rendered anew (a robot in a raincoat that really holds its can, clean puddles, a cardboard box somebody lives in), the dog, tentacles, gumballs, claw machine and terminal put right. Puddles and Velvet's polished floor always mirror the film that's on, never an old one.
- 2026-12-31: Quality check, Velvet's TVs (mock-ups only): the palace rendered anew (a real usher, furry audience, petrol wallpaper, a new popcorn cart), hedgehogs that look like hedgehogs, the cartoon twice as smooth and tidied, premiere guests who really walk in. On the page Neon, Velvet, Paper and Mochi share: the channel number is in front of the switch, the info box waits for its end, buttons no longer stay away after a resize.
- 2026-12-31: Quality check, Snowdin's TVs (mock-ups only): new people at the shop window, everything moves about four times as smoothly (light in slices, figures on a canvas of their own), arms on the snowplough's wheel, turning penguins, a proper band on the shy one's earmuffs, the channel number always readable.
- **2026-12-31** — Da Librarby TV mock-up (§18): Hollow's Eve after the owner's look: the skeleton hand grips as it used to (no claws, closer to the TV),
  the cat moves smoothly instead of in steps, the roof is the same on both sides, the cobweb beside the TV is gone.
- **2026-12-30** — Da Librarby TV mock-up (§18): quality check, Hollow's Eve. The 3D one rendered anew: a real cat that watches the mouse, a whole
  skeleton hand, moonlight through a window, real wood, softer candles, more room on very wide screens. Attic, pumpkin and cinema: small
  repairs. Switching channels no longer stutters. List and results in `docs/plans/tv-quality-check.md`.
- **2026-12-30** — Da Librarby TV mock-up (§18): Mochi's bunny made again from scratch in Blender, after the owner found the first one
  sloppy (clipping, rough shapes). A proper head that rests on the picture, soft real light for day, evening and night, a bear with cocoa, a
  fluffy rug, a patchwork blanket for nap time. The other three stay as they are.
- **2026-12-30** — Da Librarby TV mock-up (§18): Mochi's four TVs, four soft things: the bunny (live 3D dough that can be pulled), the woolly
  room (knitted stitch by stitch, can be unravelled), the painted sky (watercolour, sheep to count) and the sweet shop (stickers, a belt of
  sweets to eat). With it all six themes have four TVs. The app itself hasn't changed.
- **2026-12-30** — Da Librarby TV mock-up (§18): Paper's four TVs, what you can do with a sheet of paper: the morning paper (printed), the
  notebook (drawn, and the owner can draw in it too), the pop-up book (cut) and the folded valley (origami in live 3D). Shared page: zaps
  are drawn once unseen while loading, so the first one doesn't stutter. Velvet's verdict noted.
- **2026-12-28** — Da Librarby TV mock-up (§18): Velvet's other three TVs, each in a style of its own: the lantern (light and shadow in an
  attic), the old cartoon (black ink, coloured only by what's on) and the premiere (golden art deco). The usher's torch in the picture palace
  shines from its lens now and sweeps over the seats. Two fonts for it (Limelight, Ribeye). The app itself hasn't changed.
- **2026-12-28** — Da Librarby TV mock-up (§18): Velvet's first TV, a picture palace built for mice, with a curtain that closes between
  channels. Neon's page draws what pops up once beforehand, so the first time doesn't hitch. The app itself hasn't changed.
- **2026-12-28** — Da Librarby TV mock-up (§18): Neon's other three TVs, each in a style of its own: the drive (glowing lines), the arcade
  (flat and bold) and the terminal (a room made of letters), picked on the TV or changing by themselves. The app itself hasn't changed.
- **2026-12-28** — Da Librarby TV mock-up (§18): Neon's first TV, a big screen in a back alley in the rain, built in Blender and lit live by
  what's on. The app itself hasn't changed.
- **2026-12-28** — Da Librarby TV mock-up (§18): Snowdin's fourth TV is now a snowplough's windscreen, seen from the driver's seat, instead of
  the encounter. The app itself hasn't changed.
- **2026-12-27** — Da Librarby TV mock-up (§18): three more TVs for Snowdin (the shop window, the ice cave, the encounter), picked on the
  TV or changing by themselves; the shy one polished. Decided: every theme gets four. The app itself hasn't changed.
- **2026-12-27** — Da Librarby TV mock-up (§18): Snowdin's own TV, a shy one out in the snow, all in pixels; in Hollow's Eve's old TV the
  eyes sit in their rings. The app itself hasn't changed.
- **2026-12-27** — Da Librarby TV mock-up (§18): all four Hollow's Eve TVs polished and in one page, picked on the TV itself or changing by
  themselves. The app itself hasn't changed.
- **2026-12-27** — Noted in the ideas: the app on the TV and the phone, and what the TV can and can't do (§18). Nothing built.
- **2026-12-27** — The controller's highlight follows smoothly however fast you go, and changes its size on the way rather than before it
  sets off (§10.7). Not installed yet: comes with the next round.
- **2026-12-27** — With a controller, what's chosen is shown in each theme's own way instead of a box (§10.7); the mouse pointer is really
  gone while it's used, and the highlight goes when the mouse takes over. The dev copy keeps running behind other windows.
- **2026-12-27** — With a controller, what's chosen stays highlighted after the mouse was used (it vanished for good after closing the corner
  player). RB goes on from Watch time into Settings and its parts, Watch time can be gone through, and closing the search leads back (§10.7).
- **2026-12-27** — The keyboard on the screen covers what you type into the TMDB key box, and the installed app only loads its own `SDL3.dll`.
- **2026-12-27** — Controllers (§10.7): the whole app from the sofa with an Xbox, PlayStation, Switch or Steam controller. Bigger while it's
  used, a line saying what the buttons do, a keyboard on the screen, a remote while watching, vibration. Settings → Controller.
- **2026-12-27** — The three cards light up when pointed at, in each theme's own way (Snowdin: the yellow border, as on the shelves).
- **2026-12-27** — Snowdin's choices above the three cards: they light up yellow when pointed at, and the heart has its own room in
  front of the words (it lay over them, half faded).
- **2026-12-27** — Round 4, "What shall we watch?", built (§9.2, §10.2, §10.3, §12.1; schema 20): three cards that say why, an event of
  its own in every theme; filters for length, decade, long ago and finished; search that forgives typos and knows people, genres, studios and
  Japanese titles; casts for shows, people you can click, also in the player; Home's rows in your order, and titles you can hide.
- **2026-12-27** — The veil, second look: leaving a picture halfway runs back cleanly in every theme, Snowdin's heart runs
  out of sight at the end of a line, and Continue watching is covered like the show pages (it showed the show's own picture).
- **2026-12-27** — The spoiler veil after the owner tried it: every theme but Hollow's Eve moves differently now (§12.1), Snowdin's
  completely new; more room for questions in a box; the dots of a cut-off text no longer show early; scrolling a long season
  with the veil on is smooth (it wasn't: the first measurement hadn't really scrolled, because a show page scrolls inside `.tp`,
  not the window).
- **2026-12-27** — Round 3, "The story stays yours", built (§8, §10.3, §12.1; schema 19): the spoiler veil with its own look in
  every theme, films shown between the episodes they came out between, "The story so far" after a long break, and
  watching a finished show again as a round of its own that changes no watch-time number.
- **2026-12-27** — Sound check of clear voices and night sound: no more jump in loudness, music stays wide, the
  background no longer swells between words, lips fit again in stereo (§9.2). After the owner listened: voices
  themselves come forward (louder, crisper), instead of only the music going down. Then stereo without picking the
  voices out of the mix, because that cost sound quality.
- **2026-12-26** — Round 2, "The player pays attention", built (§9.2, §9.7): openings found almost everywhere (by
  ear, too) and skipped by itself if wanted, "What did they say?", clear voices and night sound, falling asleep
  noticed and taken back, subtitle timing and dropped subtitle files, the countdown's length. The player's timers are
  hooks now. A track picked in one show no longer carries over to the next.
- **2026-12-26** — Round 1, "Nothing gets lost", built (§6.6): safety copies, history that follows moved and
  renamed shows and drives with a new letter, folders set aside instead of erased, filler marks with skipping, one
  rule for what plays next (schema 18). Hollow's Eve: three-digit episode numbers no longer slide under the
  picture. Tried in the dev copy and on a copy of the real library, then installed.
- **2026-12-26** — Plan written: `docs/plans/next-rounds.md`, six rounds made from the research, after checking
  the code and trying the uncertain parts (filler list, opening lengths, AniSkip). §5 corrected: history does
  *not* survive moving or renaming a show; that and the doubled "what plays next" are in §17. No app change.
- **2026-12-26** — Reddit added to the research (39 threads), which sharpened ideas 1, 2, 4, 5 and 6. Two
  gaps found in the code on the way are noted in §17. No app change.
- **2026-12-26** — Research written down: `docs/research/other-apps.md`, what other watching apps offer,
  what works, what people complain about and never got, where this app stands, and numbered ideas
  (§18 points to it). No app change.

- **2026-12-22** — Project folder moved from `C:\Projects` to `C:\Dev\Da Librarby` (§15.1). Checked from
  there: all tests and checkers, a fresh build and install. No app change.

- **2026-12-17** — Cosmos (1980) didn't show: the new `D:\Shows` folder had never been added as a
  library (D: is added folder by folder), so it was added. Its folder name `Cosmos (1980) Season 1
  S01 (...)` also came out as "Cosmos Season 1"; `show_title` now peels every trailing season
  marker and "Complete", not just one (§6.2). No other real show changed name. `D:\Shows` is in
  the real-folder dump (§15.3).
- **2026-12-17** — Spec only: §14 now has the measured before/after numbers, quick-rerun and
  profiling instructions and the full list of performance lessons from October; §10.3, §12.3 and
  §12.4 mention the hidden page behind a show page, Hollow's Eve's idle picture queue and scroll
  hold, and the sound warm-up. No app change.

- **2026-12-17** — **v0.5.7 released** (owner's OK): the performance work, Copy for Grimoire,
  Explorer-style file sizes, the "time left" fix and the full font credits
  (`docs/release-notes/v0.5.7.md`).

- **2026-12-06** — Interface checks added: `npm test` (Vitest + happy-dom, dev tools only) with 40
  checks of what Play starts, "time left", rating styles, track choices and the Grimoire copy's
  shape. `timeLeft` moved from `TitlePage.tsx` to `api.ts` so it can be checked. No visible change.

- **2026-12-06** — Big files split into parts, no behaviour change: `base.css` into 14 parts in
  `theme/base/`, Hollow's Eve's and Snowdin's stylesheets into 13 each in their `styles/` (the
  built stylesheet was byte-for-byte the same before and after); the player's menus, volume,
  next-episode card and track helpers moved to `player/controls.tsx` and `player/tracks.ts`
  (`PlayerView.tsx` 1,143 → ~890 lines); `library/db.rs` and `metadata/store.rs` became folders of
  parts. Tests, ESLint, clippy all clean; checked in the dev copy (home, show page, search, rescan,
  player menus).

- **2026-12-05** — Cleanup round 1: a show page's "about … left" line now uses the same episode
  lengths as the season card (they disagreed, e.g. 11 h 58 vs 13 h 36); About lists all 21 fonts;
  requests to AniList/TMDB/One Pace name the real app version (one shared `USER_AGENT`); removed the
  unreachable per-file movie match picker (`metadata_match_file`), the old `scenes` folder cleanup
  at start, the orphaned `docs/themes/snowdin/scenes.js` and unused code (`EyeIcon`,
  `seasonalSwitch`, `currentThemeOption`, `isFrozen`); one image-path helper instead of three;
  ESLint added (`npm run lint`), and ESLint, clippy and knip are all clean. Stale notes fixed
  (`perf.rs`, theme README). The `.gitignore` item turned out already clean; `.debug/watchsnap.py`
  stays a local helper (the dev copy has its own data, so tests no longer touch the real library).

- **2026-12-05** — Tools review: dev copy scripts moved into `scripts/` (`dev-copy.ps1` on port 1430,
  `dev-copy-stop.ps1`), new `scripts/shot.mjs` for screenshots in every theme (dev-only
  `window.__da.forceTheme` hook in `main.tsx`); Vite updated 8.3 → 8.4.1 (security warnings, dev
  tool only); code-checker results recorded (§15.3) and new cleanup items 0, 14–16. App reinstalled;
  no visible change.
- **2026-12-05** — Spec sheet written from a full review of the code (this file); `CLAUDE.md`
  updated (read the spec every session, update it with every change, commit *and* push, all six
  themes, tools). No app behaviour changed.
- **2026-11-13/14** *(released in v0.5.7)* — Copy for Grimoire (cover menu + Settings), with
  original language and all title names; file sizes shown like Windows Explorer (1 MB = 1024×1024,
  cut off).
- **2026-10-29/30** *(released in v0.5.7)* — Performance work: stress test + report + frame
  meter; Hollow's Eve frames/friends as bitmaps, stepped animations, scenery freezing; Snowdin snow
  piles as generated rules; Home and library kept mounted; Settings warm-up.
- **v0.5.6 and earlier** — see `docs/release-notes/v0.1.0.md` … `v0.5.6.md`. Highlights: v0.1.0
  (2026-10-06) first release; v0.2.0 Snowdin, mini player; v0.3.0 seek previews, My List, watch time,
  filters, shuffle, sleep timer; v0.4.0 movie pages, update notice; v0.4.1 interface size; v0.4.2
  release-tag cleanup in names; v0.5.x Hollow's Eve, ratings, corner player, sharper banners,
  AniList-down fallback, season cards and scrollbars in every theme.
