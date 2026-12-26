# What other watching apps do, and what Da Librarby can learn from them

Researched 26 December 2026. Covers streaming services, home library apps, players and trackers: what
they offer, how they do it, what works, what doesn't, and what people asked for and never got.

**In a hurry?** Read §1 (the big lessons), §6 (where we stand) and §7 (the ideas, numbered so they can
be picked by number).

## Contents

1. The big lessons
2. How sure is all this?
3. The apps, one by one
4. The topics, one by one
5. What people voted for
6. Where Da Librarby stands
7. Ideas for Da Librarby
8. What not to copy
9. Questions for the owner
10. Sources

---

## 1. The big lessons

1. **Most complaints about streaming services are about whose side the app is on.** Rows that move
   around, a buried "Continue watching", previews that start by themselves, credits that shrink: these
   push people to watch *more* or watch *something else*. Da Librarby has nothing to sell, so it can
   simply do what the viewer wants. That is its biggest advantage.
2. **Choosing is the unsolved problem.** Surveys land around 8 to 14 minutes per sitting, and it is
   harder with two people. Endless rows didn't fix it, and neither did Netflix's random button.
3. **People want to continue first, browse second.** The thing you were watching should be the first
   thing you see, always in the same place, and easy to clean up.
4. **Spoilers are a real, unfixed annoyance.** Episode pictures, titles and descriptions give things
   away. People have asked Plex and Jellyfin for years.
5. **Hearing the dialogue is a mass problem.** About half of American viewers in one survey watch with
   subtitles most of the time, and louder voices are a regular wish for players too.
6. **Never take things away in a redesign.** Plex's new look caused a revolt because it was slower and
   dropped things people used. Looks can change; places and abilities should stay.
7. **Slow feels broken.** Speed is among the first things people mention when they leave Plex's new app.
8. **Your history is precious, and it can vanish.** TV Time closed in July 2026, and history nobody had
   exported was gone. Ours sits in one file on one PC, with no backup.
9. **Wrong information is worse than none.** Amazon had to pull its AI recaps after they got Fallout's
   story wrong. Da Librarby's rule "no info beats wrong info" is the right one.
10. **People love apps that make watching feel like *theirs*.** Diaries, ratings, yearly recaps, shelves,
    home-made TV channels. This is where charm wins, and where Da Librarby is already strong.

---

## 2. How sure is all this?

Each finding below leans on one of these:

| Mark | Means |
|---|---|
| **A** | Counted or measured, and read at the source: public vote counts, published studies, the makers' own pages |
| **B** | A news article or survey, sometimes only seen as an extract in search results |
| **C** | Individual people's comments, or a single article. Shows that a feeling exists, not how common it is |

Good to know:

- **Votes** were read on 26 December 2026. Old requests had more years to collect votes, so a low number
  on a new request can still mean a lot. People who vote are keen users, not everybody.
- **Reddit** (**C**) was searched by ChatGPT's agent, because Reddit doesn't let Claude in. It found 39
  threads: 30 it opened, 9 it only saw in search results. What's said about them here is its report, not
  checked at the source. The list in §10 marks which is which.
- **Not readable:** Plex's survey page, Letterboxd's paid-features page, an AniList
  forum thread and a Variety survey couldn't be opened, so what's said about them comes from
  search extracts (**B**).
- **Thin spots:** for Disney+, Hulu and HBO Max there are mostly people's comments, no counts or studies.
  Nothing worth using turned up on Emby's own wish list. Their sections are short for that reason.
- "Da Librarby has / doesn't have" was checked against `SPEC.md` and the code, not by testing the app.

---

## 3. The apps, one by one

### 3.1 Streaming services

#### Netflix

**How it does it.** The home page is rows, and both the rows and what's in them are picked per person,
even the picture shown for a title. A 2018 Netflix talk said over 80% of what people watch comes from
its recommendations (**B**).

| Works | Doesn't work |
|---|---|
| Fast and responsive, even on weak devices (**C**) | Rows change order, so "Continue watching" is never where you left it (**C**, one of the most repeated complaints) |
| Remembers where you were, everywhere | The 2025 TV redesign: bigger pictures, fewer titles on screen, menu moved to the top. Called confusing and even unusable; Netflix says most people in its tests preferred it (**B**) |
| Skip intro, previews while seeking | Previews that start by themselves. There is a switch, but it doesn't stop all of them (**B**) |
| "Moments" (2024): save a scene, rewatch it, share it (**B**) | Episode pictures that spoil the episode (**C**) |
| Remove from Continue watching, from 2020 on (**B**) | Shrinks the credits; people petitioned against it (**B**) |

**Two experiments worth remembering**

- **"Play Something" / "Surprise Me"** (2021 to January 2023) picked something for you. Removed because
  too few people used it (**B**). A likely reason: a random pick from thousands of things you never chose
  is a gamble. From your *own* library, everything is already something you wanted.
- **Stars became thumbs** (2017). Netflix says people misread the stars as an average, and that thumbs
  brought 200% more ratings in its test (**A**, their own number). So: easy rating gets used. But
  fans of careful rating felt it was a step down (**C**). Offering both, as we do, avoids the choice.

In 2026 the phone app got "Clips", a swipeable feed of short videos, and Netflix told shareholders it is
testing a search you can talk to (**B**).

#### Prime Video

- **Best idea: X-Ray.** Pause, and see who is in this scene, what the music is, and trivia.
- **Worst habit:** a shop pretending to be a library. Things you have, things to rent and other
  subscriptions are mixed. In a 2020 thread it was the most criticised service, for listing each season
  and each 4K version as its own title and scattering specials (**C**).
- On Reddit: a "recently added" row that keeps moving, wrong subtitles and descriptions, and sound that
  doesn't follow the language you picked (**C**).
- **Dialogue Boost** (2023) makes voices louder than music and effects (**B**).
- **Recaps:** text recaps that stop at the exact minute you reached (2024) (**A**). Video recaps followed
  in November 2025 and were gone within weeks after Fallout's got the plot and the era wrong (**B**).

#### Apple TV

- **Subtitles that appear by themselves** when you skip back, when you mute, or when the language isn't
  yours (**A**). Tiny, and clever: skipping back usually means "what did they say?".
- **Enhance Dialogue** and **InSight** (who is on screen, what song is playing) (**A**).
- Complaint: credits cut off by the next episode, with no clear switch (**C**).

#### Disney+, Hulu, HBO Max

- **Disney+:** complaints about losing your place, a hard-to-reach "Continue watching", subtitle settings
  that reset, and a next-episode button that comes too late (**C**). Classic films are hard to find
  between the rows, and some want the title written under the picture (**C**).
- **Hulu:** over-designed, one title on screen at a time, "Keep watching" buried below promotions, hard
  to jump to a season, episodes starting over (**C**). It is being folded into Disney+ (**B**).
- **HBO Max:** a shuffle button for shows like Friends, which one writer wanted everywhere (**B**).
  Complaints: finished episodes stay in "Continue watching", and a rewatched episode starts at its
  end (**C**).

#### Crunchyroll

In 215 negative reviews from June and July 2026, the biggest groups were content behind the paywall
(35%), poor subtitles (12%), crashes (10%), an outdated app (9%) and missing dubs (8%) (**B**, sorted by a
computer). **For anime fans, subtitle quality is part of the product.**

On Reddit: a skip button that turned up in the middle of a fight, and episode pictures and titles that
give things away (**C**).

#### Criterion Channel and MUBI

The opposite of Netflix: people pick the films, group them around an idea, and write a few words about
why. Fans pay for the point of view (**B**). **Lesson: a small shelf with a reason beats a big row
without one.**

### 3.2 Home library apps

#### Plex

- **Good at:** polish, matching messy file names, being easy enough for parents (**C**).
- **Lost goodwill by:** a redesign that was slower and dropped features such as watch parties and playlist
  sharing; mixing its own free films and rentals into people's own libraries; showing friends what you
  watch by default; charging for watching away from home; steep price rises (**B**/**C**).
- **How big the anger was:** a request to bring the old app back has 581 votes, one complaint
  thread has 763 posts, and bringing back watching together has 2,914 votes (**A**).
- **Skip intro:** people with anime call it reliable for openings and hit-and-miss for endings. Changed
  openings and cold opens confuse it. It ignores chapters already in the file, which annoyed one
  person (**C**). We do it the other way round: chapters, and nothing else yet.

#### Jellyfin

- **Good at:** free, private, yours. Huge add-on scene.
- **Weak at:** rough edges, patchy apps on TVs, fussy about file names, and wishes that sit for years (**C**).
  Removing something from "Continue watching" has 1,754 votes and has been open since 2020 (**A**).
- **What fans built themselves** shows what they missed. "Jellyfin Enhanced" adds hidden spoilers, a
  pause screen, bookmarks, custom subtitle looks and timing, hold-to-speed-up, a random pick, a calendar
  and quality badges (**A**). "Intro Skipper" is one of the most popular add-ons of all.
- **Why some go back to Plex:** in a much-read thread the owner liked Jellyfin, but the family found it
  harder to use, so Plex returned after two weeks. Others miss Plexamp, Plex's music app (**C**).
  **Lesson: the people on the sofa decide, not the one who set it up.**

#### Kodi

Extremely adjustable, with whole libraries of skins. But people describe spending as much time setting it
up as watching, and family members refusing to use it (**C**). **Lesson: options are only a gift if the
app is already good without touching them.**

#### Infuse (Apple only)

**The closest thing to Da Librarby:** no server, point it at your files, beautiful pages, plays
everything. Loved for exactly that. Complaints: price, some files not found, odd names matched wrongly,
and no detailed file information (**B**/**C**). It doesn't exist for Windows, and one person looking for
something as good on Windows said they hadn't found it (**C**). **That gap is ours.**

#### Stremio and Seanime

- **Stremio:** simple and pretty. Its open wishes: louder dialogue, hiding watched films, "more like
  this", a calendar, longer descriptions (**A**).
- **Seanime:** the anime one. Understands messy folders, plays with the same engine as we do, shows
  upcoming and missed episodes. It is now only being maintained; its maker moved on to a new app (**A**).

### 3.3 Trackers and communities

| App | What people love | What went wrong |
|---|---|---|
| **Letterboxd** | A dated film diary, half stars, lists, stats, a yearly recap everyone shares | Still no series; the best stats cost money (**B**) |
| **Trakt** | Tracks everything automatically; its yearly recap is a tradition | Doubled its price, limited free users, and its new look was called less useful than the old one (**B**) |
| **TV Time** | Reactions and memes right after each episode | **Closed 15 July 2026.** Whatever wasn't exported was lost (**B**) |
| **Serializd** | Ratings and notes per season and episode | Smaller, TV only |
| **AniList** | Proper anime seasons and good numbers | Rewatches are awkward: they can add hours to the wrong year (**B**) |

### 3.4 The charming outsiders

- **Home-made TV channels** (Tunarr, ErsatzTV): your own files arranged as channels that are always
  "on". One writer says the family now picks it over Netflix (**C**, one household). A developer built
  another because they kept looking at posters and watching nothing (**C**). Plex users have asked for
  this since 2015 (623 votes, **A**).
- **Bingebuster:** a 3D video store in the browser. Wander the aisles, pick up a case, read the back.
  People like stumbling on things (**B**).

---

## 4. The topics, one by one

### 4.1 Choosing what to watch

- About **8 minutes** per sitting (Plex survey of 1,898 American adults, autumn 2026), about **12** in
  another American report and **14** in a Canadian one (**B**). They asked differently, so take it as
  "roughly ten".
- About **a quarter** sometimes give up and do something else (**B**).
- **Alone vs. together:** 84% say it takes a few minutes alone; 58% say at least 10 with a partner (**B**).
- **What people ask for:** filter by length, hide what I've seen, a plain A to Z list, more text and full
  cast before deciding (**B**/**C**). One writer who wanted a length filter had not seen it on any big
  service.
- **What people do themselves** (**C**): shuffle their Letterboxd watchlist and take the first film that
  appeals, choose from a short list, narrow by mood, or decide the day before. The trap: some keep
  shuffling, so the shuffling becomes the new scrolling.
- **Old favourites matter:** 79% want to be reminded of things they used to love (**B**).

### 4.2 Continue watching

The most emotional row in any app. People want it **first**, **always in the same place**, with **one
entry per show**, **easy to clean**, and not filled up by shuffling or by checking a file for a few
seconds.

### 4.3 Spoilers

Three leaks: the picture, the title and the description. Two more: opening a new episode directly
instead of the show, and the episode count. The best version blurs until you've watched it or point at
it, and can be set per show.

From Reddit (**C**): people disagree about what counts as a spoiler, so picture, title and description
should be separate switches. And hiding by "not watched yet" gets confused on a rewatch. Some also want
other people's scores hidden until they've seen the film.

### 4.4 Playing the next episode

- **Study 1** (76 Netflix users): turning autoplay off cut watching by about 21 minutes a day. Afterwards
  55% wanted it back, 32% kept it off and 13% weren't sure (**A**).
- **Study 2** (22 people, 228 sittings): when people watched longer than planned, regret rose about 20%
  with autoplay and 34% with following recommendations. The authors suggest that the next episode should
  wait for a deliberate press; one participant wanted the credits to play by default (**A**).
- **Meaning for us:** keep autoplay, because it's cosy, but let people decide how it behaves. A gentle
  check after several untouched episodes is widely wanted: Jellyfin's got 496 votes and was built.

### 4.5 Coming back after a long break

Nearly 60% in one study felt the need to refresh their memory before a new season. They asked friends
(49%), read summaries (48%) or watched recaps (43%) (**A**; 187 people, mostly around 21 years old).

### 4.6 Sound and subtitles

- Quiet voices and loud explosions keep people's hand on the remote (**C**). In a 2022 survey of 1,260
  Americans, half used subtitles most of the time (**B**).
- Wanted: louder voices, a night mode, fixing subtitle timing, two subtitle languages at once (the
  top request for Jellyfin's desktop app), a second choice of language, control over looks.
- **A free trick people pass on** (**C**): on TV speakers or a soundbar, choose the stereo track instead of
  5.1, because surround sound keeps the voices in a speaker you don't have.
- **Anime:** translated signs should sit in the picture and stay readable; fancy lettering that covers the
  dialogue doesn't help (**C**).

### 4.7 Credits

Shrinking them annoys film lovers, and avoiding that is a reason given for using Infuse (**C**). Many
others want to skip them. Both are right, so it should be a choice.

### 4.8 Rewatching

Very common, and badly supported. Most apps only know "seen" or "not seen", so a second round either
wipes the first or doesn't count.

Plex learned in 2024 to keep the old viewings when something is marked as unwatched, and frequent
rewatchers were pleased (**C**). Da Librarby already keeps them. Trakt can count several rounds, but
the switch is hidden and people couldn't find it (**C**).

### 4.9 Losing your history

A Plex user lost theirs when a drive failed, and only then asked what they should have copied. Another
wanted their whole history out, found no export, and was pointed to a home-made script. TV Time users
worried about years of records (**C**). **Two lessons: a copy on the same drive isn't a safety copy, and
people want a version they can read without the app.**

### 4.10 Redesigns

People forgive ugly sooner than moved. One commenter's point: it isn't that the new look is worse, it's
that it keeps changing (**C**). Da Librarby's themes are a good answer: change the look as much as you
like, by choice, while everything stays in its place.

---

## 5. What people voted for

Picked from the top lists, leaving out what doesn't apply to an app on one PC (servers, phones, logins).
"Us" = does Da Librarby have it?

### Jellyfin

| Votes | Wish | State there | Us |
|---:|---|---|---|
| 1,754 | Remove from Continue watching | planned since 2020 | yes |
| 1,311 | A watchlist | planned | yes |
| 1,192 | Scroll instead of pages | started | yes |
| 839 | See my watch history | planned | partly |
| 590 | Lists that fill themselves by rules (mostly asked for music) | planned | no |
| 586 | Trailers | open | no |
| 496 | "Are you still watching?" | done | partly (sleep timer) |
| 465 | My own ratings | planned | yes |
| 348 | Show missing episodes | started | no |
| 261 | Search by tag or genre | open | partly (filter) |
| 215 | Merge "next up" and "continue" | open | yes |
| 190 | Better subtitle looks | open | partly (size, place) |
| 188 | Skip the season page when there's only one | open | yes |
| 133 | Hide a title | open | no |
| 128 | Preview when pointing at a cover | open | no |
| 121 | Avoid spoilers | open | **no** |
| 105 | Say where a film belongs in a show | open | partly |
| 93 | Arrange the home screen yourself | open | no |
| 91 | Search that forgives typos | open (new in 2026) | no |

### Plex

| Votes | Wish | State there | Us |
|---:|---|---|---|
| 2,914 | Watch together (it was removed) | open | no |
| 1,459 | Several cuts of one film | done | no |
| 1,424 | Better playlists | open | no |
| 1,298 | Playback speed | done | yes |
| 1,000 | Turn off the online stuff in my library | done | never had it |
| 701 | Subtitles remembered per show | done | yes |
| 687 | Subtitles that line themselves up | closed | no |
| 623 | Fake TV channels | open | no |
| 581 | Bring back the old app | open | n/a |
| 502 | Other episode orders | partly | partly (by hand) |
| 483 | Skip intros automatically | open | partly (button, only if the file has chapters) |
| 434 | Extras for shows | closed | yes |
| 417 | Names for audio and subtitle tracks | open | yes |
| 137 | Themes | open | yes, and then some |
| 132 | "This show has ended" mark | open | no |
| 104 | Set the next-episode countdown | closed | no |

**Pattern:** the everyday wishes on both lists are small, human things, and many are over five years old.
A small app can simply do them.

---

## 6. Where Da Librarby stands

### Already ahead

- One Continue watching with one entry per show, easy to clean, in a fixed place.
- Nothing to sell, no account, nothing shared, works offline.
- Reads messy folders; anime seasons handled properly; hand-made fixes are never overwritten.
- Six rating styles on one score, a question after finishing, season and episode ratings.
- Seek pictures, frame steps, sleep timer with fade-out, corner and mini player, "Ends at", file details.
- Watch-time page with charms. Letterboxd charges for much of its stats.
- **Living themes with sound, secrets and seasons.** Nothing researched comes close.
- Speed as a goal, exactly where Plex lost people.

### Half there

| Topic | Now | Missing |
|---|---|---|
| Skip intro | Button when the file has named chapters | Everything without chapters |
| History | Watch-time page, and viewings on film pages | A diary you can scroll through |
| Choosing | Surprise me, genre, status, My List | Length, decade, mood, seen long ago |
| Cast | Shown on film pages | Can't be clicked; not on show pages |
| Watch order | Known internally for anime | Not shown |
| Subtitles | Size, position, remembered per show | Timing, colour and font, two at once |
| Rewatching | Every viewing is kept, also after marking something unwatched | "Next up" only looks for *unwatched* episodes. On a second round of a finished show, Home stops offering it as soon as you finish an episode (read in the code, not tried out) |

### Missing

- **A backup of history, ratings and lists.** The most serious one.
- **A warning before removing a library folder.** "Remove" in Settings acts at once, and the watch history
  and My List entries of everything in that folder go with it; ratings stay behind without their titles.
  The video files are never touched. Adding the folder again doesn't bring the history back (read in the
  code, not tried out).
- Hiding spoilers. Louder dialogue or night sound. Recaps. Saved scenes. Yearly recap. Channels.
  Missing or upcoming episodes. Own shelves. Hiding titles. Using a controller from the sofa.

---

## 7. Ideas for Da Librarby

**The plan made from these: [`docs/plans/next-rounds.md`](../plans/next-rounds.md)** (26 December 2026), which says
what happens to each one.

Nothing here is decided. Size: **S** small, **M** medium, **L** big.

### First picks (my recommendation)

1. **Safety copy** (S). Automatically keep a few recent copies of your history, ratings and lists, with a
   "bring it back" button. Best with one copy on another drive, plus a version you can read without the
   app. Includes a warning before removing a library folder, which today erases its history (§6). Nobody
   notices it until the day it saves everything. *TV Time's lesson.*
2. **Spoiler shield** (S/M). Unwatched episodes get a veiled picture, title and description until you
   watch or point at them. On, off, or per show, with picture, title and description chosen separately.
   Once you've seen an episode it stays unveiled, also on a rewatch. Each theme veils in its own way: frost in Snowdin,
   cobwebs or fog in Hollow's Eve, static in Neon.
3. **"What did they say?"** (S). One key jumps back a few seconds and shows subtitles just for that bit,
   then hides them again. *From Apple TV.*
4. **Clear voices and night sound** (S/M). Two switches in the player: lift the voices, and calm the loud
   parts. Remembered per show. If a file also has a stereo track, offer that too.
5. **Skip intro everywhere** (M/L). For anime, a free community list (AniSkip) has the times; a test
   returned opening, ending *and* recap. For everything else, the PC can find the part that sounds the
   same in every episode, as Intro Skipper does. Chapters in the file always win. Openings can skip by
   themselves if you like; endings keep a button, because that's where guessing goes wrong.
6. **"Tonight"** (M). Instead of an endless grid: how much time, what mood, alone or together? Then
   **three** cards from your library, each with a reason ("you put this on your list in October", "fits
   before midnight"). Not happy? Three more, but only a few times, or it turns into scrolling again. Can
   be limited to My List.

### The showpieces

7. **Da Librarby TV** (L). Channels made from your library that are always "on". Zap with the arrow keys
   and land in the middle of something; one key starts it from the beginning. Channels by theme: a
   midnight channel in Hollow's Eve, a snowed-in cosy channel in Snowdin, Saturday-morning cartoons in
   Mochi. Zapping must not mark things as watched. *The most "nobody else has this in one app" idea.*
8. **The yearbook** (M). Your year as pages in the theme's style: first and last thing watched, longest
   night, favourite month, the show that owned you. Saved as a picture if you want. The app's records
   begin in October 2026, so the first full one would be 2027.
9. **Moments** (M). Save a scene with one key. They become a little collection on the show's page and
   somewhere on Home; click one and it plays. *Like Netflix's, but on the big screen and yours forever.*
10. **The story so far** (M). After a long break, "It's been 4 months. Want a refresher?" with the
    descriptions of only the episodes you've already seen, and your saved moments. No AI, so nothing
    invented; but the descriptions are often teasers, so it's a reminder and not a full recap.

### Quietly makes everything nicer

11. **Rewatch properly** (M). "Watch it again" starts a second round with its own progress, keeps the
    first, and counts how many times.
12. **People you can click** (M). Click an actor or director and see everything of theirs in your
    library. Also on show pages.
13. **Who's this?** (M). Pause and see the cast with faces. It would show everyone in the film or
    episode, not only who's in the scene; that needs data only Amazon and Apple have.
14. **More filters** (S). Length, decade, "not seen in years", hide finished.
15. **Own shelves** (M). Make a shelf by hand or by rule ("80s horror under 100 minutes"), give it a
    line about why, put it on Home, and choose which rows appear and in what order.
16. **"You used to love this"** (S). A small rotating row of highly rated things you haven't touched in
    ages.
17. **Watch order** (M). A little map: this first, then the film, then season 2. Shown as a path in the
    snow, or stones in the graveyard.
18. **What's missing, what's coming** (M). A quiet mark for gaps in a season, "ended" or "returning", and
    when the next episode airs.
19. **Subtitle workshop** (S/M). Fix the timing with two keys, choose colour and font, show two
    languages, load a file by dropping it on the video.
20. **Your endings, your way** (S). Let credits play in full for films; set or turn off the countdown; a
    gentle "still there?" after a few untouched episodes, said in the theme's voice.
21. **Diary** (S/M). Scroll back through what you watched, day by day, with a one-line note if you like.
22. **Forgiving search** (S). Typos, actors, directors, genres.
23. **Pick together** (M). Two people take turns saying yes or no to the same cards until both said yes.
24. **Sofa mode** (L). Everything bigger, played with a game controller.
25. **Several versions of one film** (M). One cover, choose the cut or quality.
26. **Hide a title** (S). Out of sight without deleting anything.

### If it were up to me

Round 1: **1, 2, 3, 4** (small, felt every day, asked for everywhere). Round 2: **5, 6, 11**.
Round 3: **7**, as the big one that makes people say "wait, it can do *that*?".

### Before building

- **AniSkip** needs each anime's MyAnimeList number, which the app doesn't keep yet, and it means asking
  an outside service about an episode. It should be a switch, and times should be saved for offline use.
- **Filler marks for anime** are popular, but the free source I tried (Jikan) didn't answer twice, so it
  is left out of the list until it can be tested. *(Tested since: an open list works offline. See the plan, §2.)*
- Anything per cover or per episode must respect the speed goal (SPEC §14).

---

## 8. What not to copy

- Rows that change places. Numbers or badges that nag.
- Anything that starts making noise by itself while browsing.
- Tiny credits, or a countdown you can't stop.
- AI-written facts about a story.
- Ads for things you don't have, or online content mixed into your library.
- Sharing what you watch unless you ask for it.
- Fewer titles on screen for the sake of bigger pictures.
- Removing a feature because a new design has no place for it.
- A hundred settings instead of one good default.

---

## 9. Questions for the owner

1. **Spoilers:** should the shield be on for everyone at first, or something you switch on?
2. **Autoplay:** do you like the next episode starting by itself, or should it wait for you?
3. **Where do you watch?** At the desk, or also from bed or the sofa? That decides whether 24 matters.
4. **Alone or together?** If often with someone, 23 and "Tonight" move up.
5. **Do you rewatch a lot?** Then 11 belongs in round 1.
6. **Memories:** would you write a line about what you watched, or is a rating enough?

---

## 10. Sources

**Wish lists and code (A)**
- [Jellyfin feature requests](https://features.jellyfin.org/?view=most-wanted) ·
  [remove from Continue watching](https://features.jellyfin.org/posts/517) ·
  [avoid spoilers](https://features.jellyfin.org/posts/137)
- [Plex feature suggestions by votes](https://forums.plex.tv/c/feature-suggestions/8?order=votes) ·
  [roll back to Plex Classic](https://forums.plex.tv/t/vote-to-roll-back-to-plex-classic/931767)
- [Jellyfin Desktop requests](https://github.com/jellyfin/jellyfin-desktop/issues) ·
  [Stremio requests](https://github.com/Stremio/stremio-features/issues)
- [Jellyfin Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced) ·
  [Intro Skipper](https://github.com/intro-skipper/intro-skipper) ·
  [Seanime](https://github.com/5rahim/seanime) · [Tunarr](https://github.com/chrisbenincasa/tunarr)

**Studies (A)**
- [Netflix autoplay experiment, University of Chicago](https://arxiv.org/abs/2412.16040)
- [Dark patterns on streaming platforms, 2022](https://doi.org/10.1145/3532106.3533562)
- [Remembering a series before its new season, Avignon](https://arxiv.org/abs/1909.02423)

**The makers' own pages (A)**
- [Netflix: stars to thumbs](https://about.netflix.com/en/news/goodbye-stars-hello-thumbs)
- [Amazon: X-Ray Recaps](https://www.aboutamazon.com/news/entertainment/amazon-prime-video-x-ray-recaps)
- [Apple: InSight, Enhance Dialogue, automatic subtitles](https://www.apple.com/newsroom/2024/06/updates-to-the-home-experience-elevate-entertainment-and-bring-more-convenience/)

**Surveys (B)**
- [Plex / Harris Poll 2026](https://www.plex.tv/blog/streaming-survey-2026/) (extract only)
- [Gracenote and others, collected by Online.TV](https://online.tv/journal/what-viewers-want-from-connected-tv-2026)
- [Rogers / Angus Reid, Canada](https://mobilesyrup.com/2026/11/11/rogers-angus-reid-streaming-survey/) (extract only)
- [Tubi / Harris Poll 2026](https://www.foxadvertising.com/insights-news/tubi-unveils-annual-insights-report-to-help-marketers-navigate-the-evolving-entertainment-landscape-in-the-stream-2026-when-intention-becomes-attention)
- [Crunchyroll reviews sorted](https://glotier.com/apps/crunchyroll-anime-streaming)
- [Subtitles and dialogue figures](https://www.titlomat.com/en/blog/subtitles-and-viewership-what-the-numbers-say) (extract only)

**Articles (B/C; "extract" = seen in search results, not read in full)**
- Netflix: [redesign reactions](https://www.hollywoodreporter.com/tv/tv-news/netflix-new-layout-homepage-why-changed-1236263688/) (extract),
  [Surprise Me removed](https://www.tomsguide.com/news/netflix-just-killed-a-feature-that-seemed-like-a-great-idea) (extract),
  [Clips](https://deadline.com/2026/04/netflix-updates-mobile-interface-vertical-video-1236877240/) (extract),
  [Moments](https://www.netflix.com/tudum/articles/netflix-moments) (extract),
  [credits petition](https://www.mentalfloss.com/entertainment/movies/viewers-petition-netflix-stop-cutting-end-credits) (extract),
  [features still missing](https://www.howtogeek.com/features-netflix-still-doesnt-have-but-should/) (extract)
- Prime Video: [AI recaps pulled](https://www.engadget.com/entertainment/streaming/amazon-pulls-its-bad-ai-video-recaps-after-fallout-fallout-220358758.html),
  [mixed listings](https://www.androidpolice.com/amazon-streaming-strategy-ruining-prime-video/) (extract)
- Plex: [going back to the classic app](https://www.xda-developers.com/plexs-classic-app-is-better-than-its-modern-redesign-so-i-went-back/)
- Criterion: [the anti-Netflix](https://www.fastcompany.com/91349048/how-criterion-turned-its-film-archives-into-a-streaming-powerhouse) (extract)
- TV Time: [shutdown](https://alternativeto.net/news/2026/7/tv-time-is-shutting-down-its-service-on-july-15-2026-here-are-some-great-replacements/),
  [what was lost](https://www.queuebrick.com/blog/tv-time-alternatives) (extract)
- Trakt: [limits and prices](https://alternativeto.net/news/2025/2/trakt-tv-has-set-stricter-limits-for-free-users-and-raised-vip-subscription-prices-by-100-/) (extract)
- Letterboxd: [paid features](https://letterboxd.com/about/pro/) (extract)
- Shuffle: [cable's missing feature](https://screencrush.com/streaming-tv-shuffle-feature/) (extract)
- Channels: [own TV channels at home](https://www.xda-developers.com/i-set-up-my-own-tv-channels-my-family-watches-more-than-they-did-on-netflix/)
- Video store: [Bingebuster](https://www.howtogeek.com/this-3d-blockbuster-recreation-brings-back-the-video-store-browsing-that-streaming-killed/)

**Reddit (C)**, found and read by ChatGPT's agent. *Extract* = only seen in search results.
- Netflix: [Continue watching at the bottom](https://www.reddit.com/r/netflix/comments/z7fbr9/) (extract),
  [home became New and Hot](https://www.reddit.com/r/netflix/comments/1cbqssd/) (extract),
  [turning off autoplay](https://www.reddit.com/r/netflix/comments/rf51w6/how_to_disable_countdown_and_autoplay_next_at_the/),
  [shrinking credits](https://www.reddit.com/r/netflix/comments/d41k6g/the_end_of_shrinking_credits/)
- Hulu: [the interface](https://www.reddit.com/r/Hulu/comments/188bc79/im_appalled_at_how_bad_the_hulu_interface_is/),
  [Continue watching so low](https://www.reddit.com/r/Hulu/comments/1fpsocx/) (extract),
  [suggestions](https://www.reddit.com/r/Hulu/comments/1djbqg9/) (extract)
- Others: [Prime Video](https://www.reddit.com/r/AmazonPrimeVideo/comments/1lhej0m/does_anyone_hate_primes_user_interface/),
  [Max](https://www.reddit.com/r/television/comments/1g9kakl/maxs_ui_is_so_damn_terrible/),
  [Disney+](https://www.reddit.com/r/DisneyPlus/comments/1ym7a1i/how_is_the_disney_interface_so_bad_and_hides/)
- Crunchyroll: [skip button mid-fight](https://www.reddit.com/r/Crunchyroll/comments/1m6g8tp/why_does_crunchyroll_do_this/),
  [the app](https://www.reddit.com/r/Crunchyroll/comments/1v3470l/) (extract),
  [spoiling pictures](https://www.reddit.com/r/Crunchyroll/comments/1tg10os/crunchyroll_needs_to_stop_spoiling_episodes_with/)
- Switching: [Plex or Jellyfin](https://www.reddit.com/r/HomeServer/comments/1kqpoxz/plex_vs_jellyfin/),
  [to Jellyfin and back](https://www.reddit.com/r/selfhosted/comments/1jtofpb/switching_to_jellyfin_and_ultimately_going_back/),
  [Plex to Emby](https://www.reddit.com/r/emby/comments/1k6z4r0/) (extract),
  [running all three](https://www.reddit.com/r/emby/comments/1orgoz9/) (extract),
  [worth switching in 2025?](https://www.reddit.com/r/selfhosted/comments/1mt40wd/) (extract)
- Anime: [skip intro in Plex](https://www.reddit.com/r/PleX/comments/1md6il0/for_anime_watchers_does_skip_introcredits_work/),
  [skipping by chapters](https://www.reddit.com/r/PleX/comments/1k9nivx/skipping_intro_and_credits_based_on_existing/),
  [Re:Zero order](https://www.reddit.com/r/Re_Zero/comments/1goxs0n/discussion_how_to_watch/),
  [One Piece filler](https://www.reddit.com/r/anime/comments/r24h11/do_i_have_to_watch_all_episodes_of_one_piece/),
  [two subtitles at once](https://www.reddit.com/r/anime/comments/1s8gqlp/cant_find_dual_subtitles/),
  [translated signs](https://www.reddit.com/r/anime/comments/hlsw09/how_fansubbers_typesetted_a_complicated_sign_in/)
- Channels and random: [Stremio](https://www.reddit.com/r/Stremio/comments/1fhq1rc/is_there_a_feature_that_allows_to_randomly_cycle/),
  [Kodi](https://www.reddit.com/r/kodi/comments/lm0fvj/) (extract)
- Choosing: [decision paralysis](https://www.reddit.com/r/movies/comments/1wkfl6y/how_do_you_break_decision_paralysis_when_choosing/),
  [shuffling the watchlist](https://www.reddit.com/r/Letterboxd/comments/1n0wp71/from_now_on_this_is_how_i_decide_what_movie_to/)
- Trackers: [Letterboxd wishes](https://www.reddit.com/r/LetterboxdTopFour/comments/1qxkjcl/what_features_do_you_wish_letterboxd_or_movie/),
  [AniList gaps](https://www.reddit.com/r/anilist/comments/1s7z3e3/whats_missing_from_anilist/),
  [MyAnimeList frustrations](https://www.reddit.com/r/MyAnimeList/comments/1o0510g/myanimelist_redesign_project_whats_your_biggest/),
  [Trakt's watched list](https://www.reddit.com/r/trakt/comments/zuil9c/watched_list/),
  [rewatching in Trakt](https://www.reddit.com/r/trakt/comments/1unumum/how_can_i_rewatch_a_movieshow/),
  [TV Time ending](https://www.reddit.com/r/TVTime/comments/1m8qi2p/is_tvtime_heading_to_an_end/)
- History: [Plex keeps old viewings](https://www.reddit.com/r/PleX/comments/1bfetxh/plex_now_keeps_view_history_when_marking_items_as/),
  [lost with a drive](https://www.reddit.com/r/PleX/comments/1s859wd/where_does_plex_save_our_watch_history_andor/),
  [getting it all out](https://www.reddit.com/r/PleX/comments/1thz4yn/how_to_sync_entire_account_watch_history/)
- Sound and spoilers: [effects vs. dialogue](https://www.reddit.com/r/community/comments/17n9f61/sound_effects_vs_dialogue/),
  [Jellyfin descriptions](https://www.reddit.com/r/jellyfin/comments/1tdhtvi/spoilers_in_episode_descriptions_is_there_a_way/)

**People talking elsewhere (C)**
- [Why can't streaming services make a decent interface? (ResetEra, 2020)](https://www.resetera.com/threads/why-is-almost-every-single-streaming-service-unable-to-provide-a-decent-ui-ux.184218/)
- [Plex laid off its player team (Hacker News, 2026)](https://news.ycombinator.com/item?id=50186318)
- Hacker News comments:
  [rows in random order](https://news.ycombinator.com/item?id=29054994),
  [hunting for Continue watching](https://news.ycombinator.com/item?id=31096314),
  [spoiled by a picture](https://news.ycombinator.com/item?id=38454812),
  [shrunken credits](https://news.ycombinator.com/item?id=50881443),
  [hand on the volume](https://news.ycombinator.com/item?id=48359540),
  [more text before deciding](https://news.ycombinator.com/item?id=43655528),
  [just give me A to Z](https://news.ycombinator.com/item?id=40230864),
  [posters and watching nothing](https://news.ycombinator.com/item?id=50721745),
  [nothing like Infuse on Windows](https://news.ycombinator.com/item?id=39948412),
  [Infuse wishes](https://news.ycombinator.com/item?id=43069594),
  [Kodi set-up time](https://news.ycombinator.com/item?id=47290107),
  [constant change](https://news.ycombinator.com/item?id=47911440),
  [Plex sharing by default](https://news.ycombinator.com/item?id=46516009),
  [Plex's own films in my library](https://news.ycombinator.com/item?id=43713710),
  [Disney+ losing your place](https://news.ycombinator.com/item?id=39527879),
  [Disney+ subtitles resetting](https://news.ycombinator.com/item?id=32863507)
