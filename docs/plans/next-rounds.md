# The plan: what Da Librarby learns next

Written 26 December 2026. It turns the research in [`other-apps.md`](../research/other-apps.md) (26 numbered
ideas) into six rounds of work. **Rounds 1 to 4 and controller support (24) are built and installed (2026-12-27);** the rest isn't started. The numbers in brackets, like (2), are the
research's idea numbers.

**In a hurry?** Read §1 and §8.

## Contents

1. The plan on one page
2. What I checked first, and what it changed
3. House rules for everything new
4. The rounds in detail
5. Where new things live
6. All 26 ideas: yes, later or no
7. Decided already
8. Questions for the owner
9. Technical notes (for Claude)

---

## 1. The plan on one page

| Round | Name | What you get | Size |
|---|---|---|---|
| **1** | **Nothing gets lost** | Safety copies, history that follows a show when it moves, removing a folder without losing anything. And the treat: **filler marks** | M |
| **2** | **The player pays attention** | Skip intro almost everywhere, "What did they say?", clear voices and night sound, "you fell asleep here", subtitle timing | M/L |
| **3** | **The story stays yours** | Spoiler veil, films shown where they came out, "the story so far", watching again properly | M |
| **4** | **What shall we watch?** | "Tonight" with three cards, better filters, search that forgives typos, people you can click | M/L |
| **5** | **Da Librarby TV** | Your library as channels that are always on | L |
| **6** | **Your memories** | Saved moments, a diary, the yearbook | M |

**Why this order**

- Round 1 comes first because everything later adds more things worth keeping: ratings, moments, diary
  notes. They need a safe floor.
- Rounds 1 to 3 improve what happens every single time you watch. Rounds 4 to 6 are bigger and more fun,
  and they reuse parts built before them.
- Every round is finished in itself: it can be released, and stopping after any of them leaves no half-built things.

---

## 2. What I checked first, and what it changed

The research compared apps. Before planning I read our code and tried the uncertain parts.

| Checked | Found | So |
|---|---|---|
| What happens when a show moves | The app knows a file only by its **location**. Move a show to another drive, or rename its folder, and it comes back as a new show with no history. A drive that gets a new letter has the same problem | Fixing this joins the safety copy in round 1. The research hadn't spotted it |
| Filler lists | The service the research tried still doesn't answer. But there is an **open list** of 45 long anime that may be included in the app. For Naruto, Naruto Shippuden and Fairy Tail it agrees with the best-known filler site on all 1,048 episodes | Filler marks move from "left out" to round 1, and work offline |
| Openings without named chapters | Anime openings are almost always 90 seconds long. In a sample, **Fairy Tail's nameless chapters gave away opening and ending in 12 of 12 episodes** | Most anime gets a skip button without asking anyone online |
| AniSkip, the community list | Answered for 35 of 40 episodes tried, across five shows. Naruto 8 of 8, and that one needs it | Good second source |
| Sound tools | The voice and loudness tools are already inside our video engine | No new parts needed. How it *sounds* still has to be judged by ear |
| Stereo instead of 5.1 | Only about 1 in 20 files has surround sound and no stereo track | The "use the stereo track" trick is a small extra, not a feature |
| Several versions of one film, "what's missing" | Hardly ever happens in the library | Not worth building now |

---

## 3. House rules for everything new

1. **Good without touching it.** One sensible default each. A new setting only where people really differ.
2. **It asks at the right moment, once.** "The next 15 are filler. Skip them?" beats a switch nobody finds.
3. **Places stay put.** Continue watching stays first. New things get added; nothing gets moved or removed.
4. **It speaks the theme's language.** Each new piece has one shared layout, and each theme dresses it with
   things from its own world. No piece ships with only a plain version.
5. **No info beats wrong info.** If the app isn't sure, it says nothing, or offers a button instead of acting.
6. **Offline first.** Anything that asks an outside service is a switch, and what comes back is kept.
7. **Fast.** Nothing blurred live, nothing measured per cover (SPEC §14). Checked with the frame meter.
8. **Your data is only changed by you.** Database changes are tried on a copy first.

---

## 4. The rounds in detail

### Round 1: Nothing gets lost

**1a. Safety copies (1)**
- One copy a day, made by itself when something changed. It keeps the last 7 days, 4 weeks and 12 months. That's
  small: the whole memory of the app is about 7 MB.
- **A second place on another drive.** The app suggests one and asks once. It never picks a cloud folder
  by itself, because that would upload your history.
- **"Bring it back"** in Settings: pick a day, see what's in it ("212 episodes watched, 9 ratings"), done.
  Today's state is saved first, so going back can itself be undone.
- **A version you can read without the app:** one page that opens in any browser, listing what you watched,
  when, and your ratings.
- Copies outside the app's own folder leave out the TMDB key.

**1b. History follows the show**
- Moved to another folder or drive, or renamed: history, ratings, My List and hand-made fixes come along.
- **Sure** (same size, same date, and the old one is gone): it just happens, with a quiet note.
- **Not sure** (the old drive isn't plugged in, or the files are different ones): it asks once. "Is this the same
  Fairy Tail as on F:? Bring your history over?"
- A drive that comes back with a new letter is recognised as the same drive.

**1c. Removing a folder**
- It's set aside instead of erased. Add the folder again, and everything is back.
- "Forget it for good" is a second, separate button that says what will be lost, in numbers.

**1d. Filler marks (new)**
- Filler episodes get a small mark. Episodes that are half story, half filler get a half mark, and count as story.
- The first time you reach a stretch: **"57 to 71 are filler. Skip them?"** Skip · Watch them · Always skip in this show.
- With skipping on, everything agrees: the Play button, the next episode, Continue watching, "episodes
  left" and "time left". Skipped ones stay visible and playable, and are *not* marked as watched.
- The season card says it plainly: "90 of 220 are filler".
- **Themes:** a snowed-over side path in Snowdin, cobwebs in Hollow's Eve, a "side quest" stamp in Neon,
  a pencilled margin note in Paper.
- Anything the list doesn't know can be marked by hand.

*Finished when:* a show has been moved, renamed and removed in the test copy and never lost a minute of history;
bringing back an old copy works; Play and Continue watching never disagree about filler.

### Round 2: The player pays attention

First, some tidying: the player is one very big piece (SPEC §17). Its timers move into their own parts
before anything is added.

**2a. Skip intro almost everywhere (5)**
- Four sources, most trusted first: named chapters, then nameless chapters of opening length, then the
  community list (AniSkip, a switch), and later, if still missed, comparing the sound of episodes.
- It starts as a button, as now. After you've skipped the same show's opening three times, it offers once: **"Skip it every time?"**
- It only skips by itself when it's sure: a named chapter, or two sources that agree. Endings keep the
  button, because that's where scenes hide.

**2b. "What did they say?" (3)**
- **W** jumps back 8 seconds and shows subtitles until you're back where you were. Then they go away again.
- It prefers subtitles in the language being spoken. No subtitles in the file: it just jumps back.

**2c. Clear voices and night sound (4)**
- Two switches in the audio menu, remembered per show. *Clear voices* lifts speech. *Night sound* makes loud
  parts quieter and quiet parts louder.
- I can measure it but not enjoy it. So you get two or three versions to listen to and pick from.

**2d. "You fell asleep here" (20, and more)**
- After several episodes without anyone touching anything, the theme asks softly if you're still there. No answer: it fades
  out and pauses, like the sleep timer.
- **Next time you open the app:** "You were last awake around episode 12. Go back there?" One press puts the
  episodes that played to an empty room back to unwatched.
- The next-episode countdown can be 5, 10 or 20 seconds, or off.

**2e. Subtitle timing (19, first half)**
- Two keys move subtitles earlier or later, remembered for that file. A subtitle file can be dropped onto the video.
- Colours and fonts are left out for now. Many anime subtitles are pictures or have their own styling, so the
  setting would often do nothing, which feels broken.

*Finished when:* the skip button shows up on at least 9 of 10 episodes in a sample of anime, never in the
middle of a scene in that sample; nothing in the corner or mini player broke.

### Round 3: The story stays yours

**3a. The spoiler veil (2)**
- For episodes you haven't seen: picture, title and description each with their own switch, for everything
  or per show. Point at one to peek.
- Also covers the places people forget: the next-episode card, Continue watching, and search.
- Seen once, unveiled forever, also when watching again.
- **Themes:** frost you wipe away in Snowdin, fog in Hollow's Eve, static in Neon, a censor bar in Paper,
  a cloud in Mochi, a curtain in Velvet.

**3b. Films where they belong (17)**
- Between the episodes of a show, a slim card: *"This film came out here."* It uses the dates the app already has.
- It says when a film **came out**, and doesn't claim you *must* watch it there. That's something we
  know, so it stays true.
- Snowdin draws it as a stop along the path, Hollow's Eve as a stone in the graveyard.

**3c. The story so far (10)**
- Open a show after more than a month away: "It's been 6 weeks. A quick look back?" You get the last few
  episodes you finished, with pictures and descriptions, and nothing past the point you reached.
- No AI. Only words that are already there.

**3d. Watch it again (11)**
- A finished show gets a "Watch again" button. That starts a second round with its own progress, on the
  Play button and in Continue watching.
- The first round is kept, and the page counts: "Second time around". Filler choices and the unveiled
  pictures carry over.

*Finished when:* starting a second round doesn't change one number on the watch-time page; the veil costs no missed frames.

### Round 4: What shall we watch?

**4a. "Tonight" (6, with 16 folded in)**
- One button on Home. **Three cards straight away, no questions first.** Above them two small
  choices to nudge it: how long (one episode, an evening, a film) and the mood.
- Never three of a kind: one thing you're in the middle of, one you've never started, one surprise.
- Each says why it's there: "Fits before midnight", "On your list since October", "You gave the first one a 9".
- Not happy? New cards, twice. After that the theme picks *for* you, with a wink. Otherwise it turns
  back into scrolling.
- **Each theme makes it an event:** three doors in Hollow's Eve, three presents in the snow in Snowdin, a
  slot machine in Neon, a capsule machine in Mochi, critics' picks in Paper, three tickets in Velvet.

**4b. Filters that help (14)** on the cover pages: length, decade, "not seen for ages", hide finished.

**4c. Search that forgives (22)**: typos, and actors, directors and genres.

**4d. People you can click (12, 13)**
- Click an actor or director to see everything of theirs that *you own*. Films first, since that
  information is already here. Shows follow, which needs one more look-up per show.
- The same list opens in the player while paused. It's called "In this film", not "who's this", because we
  don't know who is in the scene.

**4e. Home, your way (15 in part, 26)**: choose which rows show and in what order, and hide a title without deleting it.

*Finished when:* from opening the app to a playing video takes under a minute without scrolling.

### Round 5: Da Librarby TV (7)

The showpiece. It gets its own mock-up first, and we talk before I build it. **First mock-up (2026-12-27): six sets at once, "cool but could be better", too zoomed out, Snowdin's vibe "totally off"**
(in git: `docs/tv/mockup.html` before this line changed). So now one TV at a time until the owner loves it: Hollow's Eve first,
then a 3D one, then a comparison of four: the attic drawn in the theme's hand, a giant pumpkin with the picture carved into it, the
ghost holding up his sheet as a cinema screen, and the 3D one. **Verdict (2026-12-27): they like all four and want to keep all of them**,
to switch with the mood, perhaps changing by itself every few hours; all needed more polish. Polished and put together in one page the same
day, `docs/tv/looks/` (`node docs/tv/looks/build.mjs OUT.html`; the 3D one's pictures come from `docs/tv/build/hollow.py`): which TV is
picked in the options on the TV, each has a few options of its own, and the small one on the home page is always the chosen one.
**Hollow's Eve is done (2026-12-27): "I love it"** (their one catch, the eyes sitting beside their rings in the 3D one, is fixed).
**Snowdin (2026-12-27): the shy one is liked ("this is very good"), three more made; the fourth changed on 2026-12-28, then on to Neon at the owner's word.** `docs/tv/snowdin/`
(`node docs/tv/snowdin/build.mjs OUT.html`), all in pixels worked out live, lit by what's on. Each is a place with its own way to zap and to
switch off: **the shy one** (`shy.js`: earmuffs, scarf and boots, out in the snow; a snowball; it falls asleep), **the shop window** (`shop.js`:
in town, small sets beside it show the same, each broken in its own way, people stop to watch; the glass frosts over and a mitten wipes it;
a shutter), **the ice cave** (`ice.js`: frozen into the ice, the lake mirrors it, penguins and a seal; the ice cracks off with the old picture
in it; something big swims past in the dark), **the snowplough** (`plough.js`: the driver's seat at night, the windscreen is the TV, the woods go
by in the side windows, a snowman rides along; the wipers or a tunnel bring in the next channel; parked, the windscreen snows in and a moose
looks through the hole you wipe). The snowplough took the place of the encounter (2026-12-28, in git before that), which leaned too much on
the game's own fight screen. Its two zaps cover the picture completely, so in the app they don't need a snapshot of the old one.
**Real places of the game with its characters (wish of 2026-12-28): dropped the same day.** Everything stays our own invention (SPEC §12.2);
the owner chose the first four with a new fourth instead.
**Neon (begun 2026-12-28): the first is "cool and good as long as the style of the other ones isn't the exact same" (owner), so each of the four has its own drawing style.** `docs/tv/neon/` (`node docs/tv/neon/build.mjs OUT.html`):
**the back alley**, a big screen with a neon rim over a wet street, built in Blender, every lamp its own picture, added up live. The puddles
mirror what's on, two small sets show two other channels (a click goes there), a small robot in a raincoat watches along. Zaps: tile by tile,
or down to a line and torn open again. Off is pulling the plug: the alley goes dark lamp by lamp and only the robot's face stays on. Own
options: rain, signs, small sets, scanlines. In the app it only needs a tiny copy of the picture (96 x 54) for the light. The
other three (made 2026-12-28, "looks fine enough, go next"): **the drive** (`drive.js`: only glowing lines, the TV stands in front of the sun on the
horizon, always moving, a dog in the passenger seat; zaps: full speed, redrawn in lines; off: parked, the sun goes down), **the arcade**
(`cabinet.js`: flat, bold, a poster under blacklight; an octopus plays along, a claw machine that can be won; zaps: a snake fills the screen,
dots; off: closed, insert coin), **the terminal** (`text.js`: a room made of letters, a cat of text, a fish tank, a keyboard that types; zaps:
letter by letter, line by line; off: only the cat's eyes; instead of a wall of monitors, which would have been the alley again). All zaps
cover the picture completely, so in the app none needs a snapshot of the old one; two need a small copy of it (72 x 30, 64 x 22).
**Velvet** (`docs/tv/velvet/`, 2026-12-28): a hundred years of cinema, each drawn the way its time drew. **The picture palace** ("doesn't look bad"; the usher's flash redone on request), a whole old cinema built for
mice, in Blender, lit live by the film. A row of them in front with popcorn, some in the boxes, an usher whose eyes and torch follow the
mouse. Zaps: the curtain closes and opens, or the film gets stuck and burns through (the audience throws popcorn). Off: the house lights
come up, go out, and one bare bulb stays on, as in real theatres. Own options: house lights, a worn film, the audience, the torch. What's on
is a silent-film title card, the channel a ticket, the guide a printed programme. The owner on all four (2026-12-30):
"not entirely happy", but moving on; to be looked at again when they feel like it. The other three: **the lantern** (`lantern.js`: a bed sheet in an attic, a turning paper lantern whose shadows walk round the walls,
hedgehogs watching; zaps: a whale's shadow, the next glass slide; off: blown out, the moon shines on the sheet), **the old cartoon**
(`cartoon.js`: black ink, everything has a face and bounces to one beat, the TV has arms, shoes and eyes; the only colour is what's on, and it
leaks out; zaps: the black circle, a pot of ink; off: nightcap, good night), **the premiere** (`premiere.js`: golden art deco, rays in the
film's colours, searchlights, herons in evening dress arriving; zaps: a fan, a lift; off: "Until tomorrow", one guest waits in the rain).
All zaps cover the picture completely, so in the app none needs a snapshot of the old one.
**Paper** (`docs/tv/paper/`, 2026-12-30; the owner doesn't use the theme and asked for extra thought up front, so all four were made at once;
waiting for the verdict): what you can do with a sheet of paper. **The morning paper** (`front.js`, printed): The Daily Librarby on the
breakfast table, its photo is the TV. Headline, story and small ads about what's on, a bookworm that eats the story, a crossword that can be
solved, two photos that are other channels, coffee that leaves rings. Zaps: a new edition spins in, or it's rolled off the press; off:
"Nothing on tonight". **The notebook** (`doodle.js`, drawn): ballpoint on squared paper; Norbert the stick man lives there; noughts and crosses;
draw something yourself and it gets eyes and walks off. Zaps: rubbed out and redrawn, a flip book; off: stars that glow, the mouse is
a torch. **The pop-up book** (`popup.js`, cut): every channel opens in another world (forest, roofs, castle, space, sea). Zaps: the book closes
and opens elsewhere, a paper tab; off: The end. **The folded valley** (`fold.js`, folded): origami in live 3D with day, evening and lanterns by
the clock; fox, frog, boat, pinwheels, a crane on the frame. Zaps: the picture folds itself into a crane and flies off while the next one
lands, or closes like a fan; off: folded for the night. For the weak Android TV the valley needs ready-made pictures instead.

**Mochi** (`docs/tv/mochi/`, 2026-12-30; all four at once like Paper; the owner likes wool, sky
and sweet shop "a lot", those stay as they are; the bunny was "somewhat sloppy" and was made again in Blender the same day: "this is great"): four soft things, each drawn
its own way. **The bunny** (`bunny.js`, `dough.js`, dough): the bunny is the TV, its chin rests on the frame; a bear with cocoa, a chick on its head and a
seal watch on a fluffy rug. Day, evening and night lights (a mushroom lamp, a string of bulbs). Cheeks, ears, feet and animals can be pulled with the
mouse and wobble back. Zaps: its tummy swallows the picture, or a puff of flour; off: everybody sleeps and the bunny pulls a patchwork blanket up. **The woolly room**
(`knit.js`, wool): everything is stitches; a sheep knits a scarf from its own wool that grows while you watch, a cat with a ball, a cuckoo clock
that tells the time, the show's name knitted into the rug. Pull the loose thread at the bottom right and the room unravels until the needles knit
it back. Zaps: the picture turns into knitting row by row, or a blanket drops over it; three colours of wool. **The painted sky** (`cloud.js`,
watercolour): the film's colours run into the wet paper, day, evening and night by the clock, sheep jump the fence and are counted, a bear waters
the hill and flowers stay, a click on the sky drops paint. Zaps: painted over, or the paint runs; off: night, a sleeping sheep. **The sweet
shop** (`treats.js`, stickers): the frame is an iced biscuit, ten sweets with faces ride past on a belt; click one and it's eaten bite by bite, the
plate lands on the pile, every eighth gets confetti. A cat chef puts new ones down. Zaps: a shop curtain, or whipped cream; off: shutter down.
For the weak Android TV the wool needs ready-made pictures instead; the bunny is pictures already.


**Decided by the owner (2026-12-27):**
- An old TV set, a different one in each theme, with options of its own per theme (they liked those). It should fill much more of the window.
- They like the little things in the room (cat, candles, hand, eyes): keep them whatever the look.
- The view never moves in on the picture by itself, only when it's clicked.
- Later also on the owner's Android TV, which is weak (SPEC §18): so a look must also work as ready-made pictures with little movement, and
  what's on when must not be worked out in the PC's page only.
- Hollow's Eve has four TVs to pick from (attic, big pumpkin, ghost's cinema, the old one in 3D), and one of the options lets it change by
  itself: every few hours, every day or every time. Never while it's being watched, only while they're away from it or it's off.
  **Every theme gets four TVs of its own** (owner, 2026-12-27), picked on the TV itself or changing by themselves. Snowdin's four, then the rest.
- Opening it shows the whole set. On the home page there's a small, live version of the same TV. It has sounds.
- The TV's options are on the TV itself, not in Settings.
- It always keeps going; switching off by itself is an option (a timer).
- Channels of exactly the shows you pick, including shows seen elsewhere ("I've seen it elsewhere", for the channel only).
  Otherwise nothing unseen by default. A mix of everything is what they'd put on most.
- What's on TV doesn't count in history, Watch time or progress. The TV has a history and numbers of its own.

- **Channels made from your library**, on a fixed schedule for the day. Tune in and it's in the middle of something.
  Up and down change the channel, one key starts the programme from the beginning, and there's a small guide with what's next.
- **It never spoils.** Shows where the order doesn't matter run freely. Shows with a story only play
  episodes you've already seen.
- **It never touches your progress or your history.** The TV keeps its own diary. "Watch it properly" carries on in the normal
  player from there, and from then on it counts.
- **A few channels to start:** cartoons all day, late-night films, "something you love", and a **music channel of openings and endings**
  from your extras folders. Seasons bring their own: spooky in October, snowed in at Christmas.
- **Between channels** each theme shows its own static: snow flurries, fog, neon noise. That also hides the moment a drive needs to wake up.
- It works in the corner player, so it can run while you browse, like a TV in the room.

*Finished when:* changing channel never shows a black screen, and a week of zapping leaves history and progress untouched.

### Round 6: Your memories

- **Moments (9):** one key saves a scene. Moments live on the show's page and in a row on Home; click one and it plays. The
  screenshot key stays as it is.
- **Diary (21):** scroll back day by day, with a one-line note if you feel like it. It's a tab on the watch-time page.
- **The yearbook (8):** your year as pages in the theme's style, to keep as a picture. Watching has been
  recorded since October 2026, so the first full one is for 2027. A small "first winter" edition could come sooner.

---

## 5. Where new things live

So that six rounds don't turn into a cluttered app:

| New thing | Place |
|---|---|
| Filler, films, veil, "story so far", watch again | On the show page, exactly where the episode is |
| Skip, "what did they say?", sound | In the player's existing buttons and menus |
| Tonight | One button on Home |
| TV | One new tab. The **only** new one in the whole plan |
| Diary, yearbook | Inside the watch-time page |
| Safety copies | Settings → Library folders |
| Skipping, spoilers, countdown, "still there?" | One new section in Settings: **Watching** |

---

## 6. All 26 ideas: yes, later or no

| # | Idea | Verdict |
|---:|---|---|
| 1 | Safety copy | **Round 1**, and made bigger |
| 2 | Spoiler shield | **Round 3** |
| 3 | "What did they say?" | **Round 2** |
| 4 | Clear voices, night sound | **Round 2** |
| 5 | Skip intro everywhere | **Round 2** |
| 6 | "Tonight" | **Round 4** |
| 7 | Da Librarby TV | **Round 5** |
| 8 | Yearbook | **Round 6** |
| 9 | Moments | **Round 6** |
| 10 | The story so far | **Round 3** |
| 11 | Rewatch properly | **Round 3** |
| 12 | People you can click | **Round 4** |
| 13 | Who's this? | **Round 4**, as "In this film" |
| 14 | More filters | **Round 4** |
| 15 | Own shelves | Half in **round 4** (choosing and ordering rows). Shelves by rule: later, if you miss them |
| 16 | "You used to love this" | Folded into "Tonight". As a row it needs years of history first |
| 17 | Watch order | **Round 3**, as "this film came out here" |
| 18 | Missing and upcoming episodes | Later. Most of the library is finished shows without gaps |
| 19 | Subtitle workshop | Timing and dropping files in **round 2**. Looks and two languages: later |
| 20 | Your endings, your way | **Round 2** |
| 21 | Diary | **Round 6** |
| 22 | Forgiving search | **Round 4** |
| 23 | Pick together | Wanted. **Talk it through with the owner first**, then build |
| 24 | Sofa mode | **Built** (2026-12-27), as controller support |
| 25 | Several versions of one film | No. It hardly happens here |
| 26 | Hide a title | **Round 4** |

**Added by this plan:** filler marks, history that follows a moved show, drives recognised by more than their
letter, "you fell asleep here", and the openings channel.

Everything in the research's "what not to copy" list (§8 there) stays out.

---

## 7. Decided already

- **Episodes that are half filler count as story.** Skipping too little is better than missing something.
- **Films never get their credits cut.** They already play to the end.
- **No AI recaps,** ever. They got Fallout wrong, and they'd get ours wrong too.
- **No live previews when pointing at a cover.** It wakes drives and makes noise while browsing.
- **Each round is a release** (0.6, 0.7 and so on), published only after your OK.

---

## 8. Questions for the owner (answered 26 December 2026)

1. **The order:** as planned. Rounds 1 to 3 are done.
2. **AniSkip:** yes, the app may ask it, with a switch to turn it off.
3. **Spoiler veil:** off at first, with one friendly offer the first time a show is opened that isn't started.
4. **Sofa, bed, together:** yes, both. **Controller support (24)** is built, as a round of its own (2026-12-27).
   **Pick together (23)** is wanted too, but **not to be built before going through it with the owner.**

---

## 9. Technical notes (for Claude)

Checked in the code on 2026-12-26. Read SPEC §5, §8, §9 and §14 before starting a round.

**Shared parts, built once**

| Part | First used in | Used again by |
|---|---|---|
| One "what plays next" rule (Rust, with the filler choice and the current round) used by Play, next, Continue, counts and time left | 1d | 3d, 4a, 5 |
| `segments` per file: kind, start, end, source | 2a | 5, 6 |
| "Why this one" reasons with a score | 4a | 5 (the "something you love" channel) |
| Theme texts and dressing slots in `ThemeExtras` / `copy.ts` | 1d | every round |

Today "what plays next" exists twice: `upNext` in `api.ts` (Play button) and `next_file` / `next_unwatched` in
`watch.rs` (player, Continue watching). Merge them **before** adding filler, or they will disagree.

**Round 1**
- *Copies:* SQLite's backup or `VACUUM INTO`, never a plain file copy (WAL). `settings.tmdb_api_key` is blanked in copies outside app data. Restoring: check the copy opens and its
  `user_version` isn't newer, copy today's state, swap the file at the next start before `db::open`.
- *Before migrations:* `db::open` makes a copy whenever `user_version` is about to rise.
- *Following moves:* `apply_scan` looks files up by full `path` within one library and inserts anything
  else as new. Match new files against rows with `present = 0` in any library on (size, mtime), confirmed by name or
  episode; move the **old row** (its id carries watch, viewings, ratings) to the new place instead of
  copying history. Rows in an offline library still have `present = 1`: those are the "not sure" case.
  Titles: `my_list`, `ratings`, `title_meta.locked`, `banner_choice`, `continue_hidden` and
  `ui.tracks.<titleId>` go along when most of a title's files moved.
- *Drives:* keep the volume serial (`GetVolumeInformationW`) per library; a missing letter with the same
  serial elsewhere changes `libraries.path` and its files' paths. Must not keep the drive open (SPEC §16).
- *Removing:* `libraries.removed_at` instead of `DELETE` (which cascades). Every read has to leave those out.
- *Filler:* data from `github.com/animecannonhunter-hash/anime-filler-list-data` (CC BY 4.0: credit skipthefiller.com
  in About and README). Ship only numbers and types for shows that have filler, a few KB. Its agreement with animefillerlist.com is
  total, so it probably comes from there: that's a check of accuracy, not a second opinion. Episodes are counted across the whole run: map through the run numbering in
  `anime_match` (`global_numbers`), and compare titles before trusting a show. One Pace is excluded.
- *Trying it:* on a copy of the real database, with counts of `watch`, `viewings`, `watch_log`, `ratings` before and after.

**Round 2**
- Split `PlayerView.tsx`'s timers (saving, sleep, up next) into hooks first; check by hand.
- *Lengths:* a chapter of 84 to 96 s starting in the first 35 % is an opening, one in the last 40 % an ending. Sample of 12
  episodes each: Fairy Tail 12/12, Naruto Shippuden 12/12 (also named), Attack on Titan 10/12. Naruto's openings sit in a 100 s chapter: AniSkip's case. Cartoons have no
  such pattern, so they get nothing until sound comparison exists.
- *AniSkip:* `api.aniskip.com/v2/skip-times/{malId}/{episode}`. Ask AniList for `idMal` (add to
  `MEDIA_FIELDS`), keyed by `file_meta.provider_id` + `provider_episode`. Times belong to other releases: compare `episodeLength` with ours, snap to
  a chapter mark within 3 s, drop it if the lengths differ too much. Keep the answers, also "nothing found".
- *Sound:* `af` with `dialoguenhance` (wants stereo), `acompressor` or `dynaudnorm`. Their names are in `libmpv-2.dll`; that they work through our
  binding still has to be tried. Use the sound-check skill.
- *What did they say:* W is free. Remember `sid` and `sub-visibility`, and put them back. Never save it as the show's choice.
- *Asleep:* note the last touch (key, mouse, focus) per session; undo only viewings of that sitting that started after it.

**Round 3**
- *Veil:* never CSS `blur()`. Draw a tiny version of the still once (about 16 px wide, scaled up), or the theme's own picture.
- *Films:* `MovieExtra.releaseDate` between the episodes' `file_meta.air_date`. No card when a date is missing or the film predates the show.
- *Rounds:* a table with the title and when the round started. "Seen this round" = a finished viewing, or
  marked by hand, since then. `watch.watched` keeps meaning "ever". No history is copied or reset.

**Round 4**
- `strsim` is already in the project. Cast is in `title_meta.extra` (12 people, films only). Shows need TMDB's aggregate credits.
- "Tonight" must leave out titles on drives that aren't connected.

**Round 5**
- The schedule comes from the date and the library, so nothing needs saving. `watch_save` always moves the place in the show, so channels don't use it: the TV gets a
  log table of its own (never `watch_log`).

**After every round:** six themes plus the Settings previews by screenshot, all tests and checkers, the
round before clicked through again, SPEC in the same commit, and the owner asked before the stress test and before the release.
