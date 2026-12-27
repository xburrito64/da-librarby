# Da Librarby

A personal, Netflix-style library and player for the anime, shows and movies on your own drives.
Point it at your folders and it finds everything, fetches covers, descriptions and episode
pictures, and plays it all in a built-in player that remembers where you left off.

Windows only for now.

## What it does

- **Finds your shows by itself.** Add a folder or a whole drive. Anime, cartoons, shows and movies
  are sorted automatically, including seasons, specials, movies inside show folders, extras (those
  that are really specials go with the specials) and oddly numbered releases. New files are picked up when you switch to the app, and drives are
  noticed when they're plugged in or removed.
- **Covers and info.** Anime from [AniList](https://anilist.co), shows and movies from
  [TMDB](https://www.themoviedb.org): covers, banners, descriptions, episode names and pictures.
  Everything is saved on your computer, so the library works offline. Wrong match? Fix it by hand.
  If AniList is down, anime come from TMDB for the time being and are matched on AniList again once
  it's back. Banners come in full size, and for anime you can pick AniList's or TMDB's.
- **Movie pages** with the artwork across the whole window, the cast, everything about the film,
  your copy of it (picture down to its colour space, audio and subtitle tracks) and your watching,
  and more like it from your library. Every episode has a card like that too, behind the "i" in
  its corner. Movies kept in a show's folder get a page of their own too.
- **A proper player.** Built on [mpv](https://mpv.io), so it plays practically anything without
  converting. Pictures on the seek bar show where you'll land. Chapters, audio and subtitle tracks
  (remembered per show), subtitle size and position, playback speed, skip intro/credits (also in videos
  without chapters: it finds the opening by listening), "what did they say?" (a few seconds back, with
  subtitles), clearer voices and a calmer night sound, frame by frame, screenshots, a sleep timer, and the next episode plays on its own (or a random one, when
  shuffling a show). Going back to the library keeps it playing in a small, resizable box in the
  corner while you browse; a mini player keeps the video small and on top of other windows while you
  do other things, and moving the mouse to another screen leaves just the picture.
- **Remembers what you watched.** Resume where you stopped, watched marks, "Continue watching" on
  the home screen, every time you watched something, "New" badges for recently added episodes, My List for things you want to
  watch later, where you are in each show, "the story so far" when you come back after a long break,
  watching a finished show again with its own progress, a little celebration when you finish a season, and a
  Watch time page (how much, when and what you watch).
- **No spoilers, if you like.** Pictures, titles and descriptions of episodes you haven't watched stay
  covered (rest the mouse on one to peek), in each theme's own way. And a show's films are shown between the
  episodes they came out between.
- **Your ratings** of shows, movies, seasons and episodes, in the style you like: stars, a 1–10
  score with decimals, thumbs, a tier list, or each theme's own stickers, shown on the covers too.
- **What shall we watch?** One button, three cards: something you're in the middle of, something new, and a surprise,
  each with its reason. Behind three doors, in presents in the snow or in a slot machine, depending on the theme.
- **A search that forgives** typos and knows actors, directors, genres and Japanese titles. Click someone to see
  everything of theirs that you have. Home's rows go in your order, and a title can be hidden without deleting it.
- **Filters, sorting, right-click menus,** "Surprise me", arrow-key browsing and keyboard
  shortcuts for everything. Everything grows with the window on big screens, and an interface size
  slider makes it bigger or smaller.
- **From the sofa.** Plug in an Xbox, PlayStation, Switch or Steam controller and everything works with it: bigger, with
  a keyboard on the screen, a remote while you watch, and little moments you can feel.
- **Six themes**, each with its own season cards and scrollbars, switchable any time in Settings →
  Appearance: **Velvet** (dark and cinematic),
  **Paper** (a film magazine), **Neon** (synthwave arcade), **Mochi** (soft pastel), **Snowdin**
  (a cozy snowy pixel town, after the game this app's name comes from, with falling snow, a heart
  pointer in the colour of your choice, little sounds, a battle start when you press Play and a
  few secrets; you can give it your own font, sound files and background music) and **Hollow's Eve**
  (a pumpkin patch on Halloween night: glowing jack-o'-lanterns, a haunted house, bats, a black cat,
  falling leaves, a graveyard with a ghost, covers in carved stone frames with little friends on
  them, descriptions on carved stone tablets and trick or treat; you can pick its fonts and its
  mouse pointers). Hollow's Eve takes over by itself in
  October, if you like.

## Getting started

1. Download `Da.Librarby_x.y.z_x64-setup.exe` from the [Releases](../../releases) page and run it.
   Windows may warn about an "unknown publisher", because the installer isn't signed (signing costs
   money). Click **More info → Run anyway**.
2. Open **Settings → Library folders** and add the folders (or whole drives) with your videos.
3. For shows and movies, add a free TMDB key in **Settings → Online info**, which explains it step
   by step: create an account on [themoviedb.org](https://www.themoviedb.org/signup), go to
   **Settings → API**, request a key (personal use), and paste the "API Read Access Token" or
   "API Key". Anime info from AniList needs no key.

That's it. Covers and info fill in over the next few minutes. When a new version comes out, a
small note in the app says so, with a download button; running the new installer keeps your
library, watch history and settings.

### How to name your folders

Most common layouts just work. Folders called `Anime`, `Cartoons`/`Shows`/`TV`/`Series` or
`Movies`/`Films` decide what kind of titles are inside them. For example:

```
Anime\
  Jujutsu Kaisen\
    Jujutsu Kaisen S01\
      Jujutsu Kaisen - S01E01 - Ryomen Sukuna.mkv
    Jujutsu Kaisen S02\ ...
    Movies\
      Jujutsu Kaisen 0 (2021).mkv
    Extras\
Cartoons\
  Gravity Falls\
    Season 1\
      Gravity Falls - S01E01 - Tourist Trapped.mkv
Movies\
  Your Name (2016)\
    Your Name (2016).mkv
```

Extras are listed under headings taken from their folders: an `Extras` folder inside a season
folder goes under that season, folders inside a general `Extras` folder (`Season 01`, `TV Shorts`)
each get their own heading, and a movie's extras show on that movie's page.

Release tags like `[1080p]`, `WEB-DL` or group names are ignored. Episodes numbered from 1 to 500
across seasons, double episodes (`S01E01-E02`), episode 0 and in-between episodes (`E16.5`) are
understood too. If something still lands in the wrong place, **Fix match** on its page sets it by
hand.

## Privacy

Your library stays on your computer. The app only talks to AniList, TMDB, AniSkip (where an
anime's opening is; can be turned off) and their image servers
(for info and pictures) and to GitHub (for the One Pace episode guide, and to see whether there's a
newer version; that can be turned off in Settings → About). There's no account, no
tracking and no telemetry. Your TMDB key is stored only on your computer.

## Building from source

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) and the Visual Studio C++ build
tools. Then, once:

```
powershell -ExecutionPolicy Bypass -File scripts/setup-mpv.ps1
powershell -ExecutionPolicy Bypass -File scripts/setup-sdl.ps1
npm install
```

`setup-mpv.ps1` downloads `libmpv-2.dll` (shinchiro's Windows build of mpv, ~120 MB, not stored in
git), and `setup-sdl.ps1` downloads `SDL3.dll`, which reads game controllers. Build and install the app with:

```
powershell -ExecutionPolicy Bypass -File scripts/install.ps1
```

For development with live reload: `npm run tauri dev`.

How it fits together: Tauri 2 (Rust) with a React/TypeScript interface. mpv draws the video straight
into the window and the interface sits on top with a transparent background
(`src-tauri/src/mpv.rs`, `src-tauri/src/player.rs`, `src/player`). The library lives in SQLite
(`src-tauri/src/library`), online info in `src-tauri/src/metadata`, and the look in `src/theme`
(see its README for making your own theme).

## Credits and licenses

Da Librarby is free software under the [GNU GPL v3](LICENSE) (or later).

- Playback by [mpv](https://mpv.io) (GPLv2+), using the Windows builds from
  [shinchiro/mpv-winbuild-cmake](https://github.com/shinchiro/mpv-winbuild-cmake). mpv's source code
  is available at [github.com/mpv-player/mpv](https://github.com/mpv-player/mpv).
- Game controllers through [SDL](https://github.com/libsdl-org/SDL) (zlib licence).
- Anime info from [AniList](https://anilist.co).
- Opening times of anime from [AniSkip](https://api.aniskip.com), a list made by viewers.
- Show and movie info from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is
  not endorsed or certified by TMDB.
- One Pace episode titles and descriptions from the One Pace team's episode guide, gathered by
  [one-pace-metadata](https://github.com/ladyisatis/one-pace-metadata).
- Which episodes are filler from [SkipTheFiller](https://skipthefiller.com)'s
  [open data](https://github.com/animecannonhunter-hash/anime-filler-list-data)
  ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cut down to the shows that have any
  and what the app needs (`src-tauri/src/library/filler.json`).
- Fonts (SIL Open Font License): Manrope, Fraunces, Inter, Chakra Petch, JetBrains Mono, Fredoka,
  Nunito, Pixelify Sans, Creepster, Baloo 2, Germania One, Cinzel Decorative, Metamorphous,
  IM Fell English, Jolly Lodger, Pirata One, EB Garamond, Spectral, Almendra and Fondamento, via
  [Fontsource](https://fontsource.org).
- Hollow's Eve's sounds are free (CC0) recordings; where each one comes from is listed in
  [its credits](src/theme/hollow/sounds/CREDITS.md).
- Snowdin is a fan theme inspired by Undertale (by Toby Fox). Its pixel art, sounds and wording were
  made for Da Librarby; nothing is taken from the game.
- Built with [Tauri](https://tauri.app) and [React](https://react.dev).
