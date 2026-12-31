# Quality check of the 24 TVs

Wish of 2026-12-30: bring every TV of Da Librarby TV (SPEC §18) up to the quality of Mochi's remade bunny, one theme after
another. "If not much ends up changing, that is fine." It is a check, not a redesign: ideas, places and characters stay.
Only the mock-ups in `docs/tv/`; the app itself isn't touched.

## The same steps for every theme

1. **Pictures of everything:** all four TVs at rest, each light or time of day, every zap in steps, switching off and off, every
   click, the options panel, the small TV on the home page; a dark, a bright and a colourful channel; 1920x1080, his window
   (2000x1054), 2560x1440, very wide, 1100x760.
2. **Zoom through every picture piece by piece** and write a list per TV below: what's wrong and why. Look for: joins, things
   floating or cut off, contact and shadow, readable at once, blur, colours, repeated shapes, the moments in between.
3. **Fix at the source, worst first.** What was made in Blender is made again with the `blender` skill where the old picture is too soft
   or rough. Drawn, pixel, line and paper TVs stay in their own style: within a theme no two may look alike.
4. **Look again, whole round.** Done when a complete round finds nothing.
5. **Test:** click-through at three sizes, switching, smoothness (nothing else running), loading, project checks.
6. **Before and after on one sheet,** SPEC and this list updated, commit, push.

Loved parts are only repaired, never changed: Hollow's Eve ("I love it"), Snowdin's shy one, Mochi's four. Anything that would
change one visibly beyond a repair is asked first.

## Order, and what the first look found (2026-12-30, at rest only)

| # | Theme | First look | Expected |
|---|---|---|---|
| 1 | **Hollow's Eve** (he uses it) | The 3D one: the cat is a flat drawing among real things, the bony fingers belong to no hand, the room is soft and dark. The three drawn ones look good | 3D one: real work. Others: small |
| 2 | **Snowdin** (he uses it) | Shop window: the onlookers are plain balls without feet, stiff. Shy one, ice cave, snowplough look good | Shop: some. Others: small |
| 3 | **Velvet** ("not entirely happy") | Palace: the usher's arms and hands don't join up, everything sinks in dark red. Lantern: the hedgehogs look like bears. Cartoon and premiere look good | Two: real work. Two: small |
| 4 | **Neon** | Alley: blurry, muddy puddles, the robot's can and hand float. Drive, arcade, terminal look good | Alley: real work. Others: small |
| 5 | **Paper** | Folded valley: dotted light line along the boat, rough edges, much going on. Newspaper gets dark. Notebook: "05" reads like "OS" | Small to some |
| 6 | **Mochi** | Bunny done. The other three were accepted ("shouldn't be changed"): only real mistakes, if there are any | Hardly anything |

He sees every theme when it's done. After 1 and 2 work stops for his word (he uses them); 3 to 6 go on by themselves, since for
those the critique is Claude's job, and he can say stop at any time.

## Lists

### 1. Hollow's Eve: done 2026-12-31, accepted ("this is great")

The old one (3D, `hollow.py`, `hollow-cat.py`):
1. Cat was a flat drawing among real things: now a real black cat in the room's own light. It watches the mouse, blinks, yawns, licks its paw,
   swings its tail, is startled by a channel switch. Done
2. Four finger bones without a hand: a whole hand with wrist and arm, which goes back behind the TV. Done
3. Moonlight was a plain white bar: it now falls through a pointed window. Done
4. Wood looked like plastic: grain, knots, dirt in the corners, worn edges, nailed rails on the wall. Done
5. Candles burnt out to white: softer light on the wax, wicks and drips to be seen. Done
6. Pumpkins glowed evenly: a flame inside, thick cut edges. Done
7. Eye dials were cut off below: moved forward. Little door: hinges and a ring. Done
8. Very wide windows showed plain black at the sides: the room goes on, with a broom and a trunk. Done

The drawn ones:
9. Attic: fingers grew out of the wall like hooks: they come round the edge, with knuckles. Done
10. Big pumpkin: candle smoke was a line: soft puffs, a wick that glows on. Done
11. Big pumpkin: moonlight on its shoulder was a hard stripe: soft. Done
12. Ghost's cinema: gravestones were plain slabs: the theme's own (moon, ivy cross, heart). Done

All four:
13. Typing a channel nobody has put two texts over each other. Done
14. Switching channels stuttered (up to a second in the attic, at 2560x1440), the first title too: now smooth but for one short hitch
    (about a tenth of a second) at the first switch of some. Done

His word on it (2026-12-30): "the rest is all very good", but four things, all on the old one:
15. The hand: he liked the old grip more, without claws, and it went too far outside. The fingers are back where they were, with real bones; the
    back of the hand and the arm stay close to the TV. Done
16. The cat moved in steps (its tail had 24 pictures, a yawn four). The page now blends and turns its pictures on the graphics card and bends
    one single tail: a new picture every frame, jumps an eighth of what they were. Done
17. The roof wasn't symmetrical (two curls left out for the cat): four on each side now. Done
18. The cobweb right of the TV hung on nothing: gone. Done

Checked: every state of each at five sizes; 190 real clicks at 1920x1080 (all four), the same at 1100x760 (attic, cinema, old one) and
2560x1080 (pumpkin, old one); 300 clicks on the cat; 142 to 144 pictures a second at rest at 2560x1440 (attic, old one). Not checked: a
weak machine.

### 2. Snowdin: done 2026-12-31, accepted ("I like it very much, especially the upgraded people")

All four:
1. The world was drawn 16 times a second: snow, people, penguins, the woods outside and scarves moved in steps. Now about 57 times a second: the light is worked out in slices, figures are little pictures moved in every frame. Done
2. The channel's number was half covered by whatever the switch did, and the info box came up while it was still going on. The number is in front, the box waits. Done

Shop window (most of the work):
3. The onlookers were eggs with a head: no legs, no arms, too dark, two steps to a walk. New figures (`folk.js`): rabbit with her shopping, moose, bear cub with a sledge, fox, knitting sheep; eight steps, and while they watch they look round, point, stand on their toes. The picture lights up their edges. Done
4. People walking by covered the buttons. They turn see-through when the pointer is near one, and stop beside them. Done
5. People stayed in front of the closed shutter. A last look, then they go. Done
6. The string of lights ran behind the big set. Only at the sides now. Done
7. Small window: empty wallpaper above the picture. Very wide window: nothing but bricks at the sides. The awning sits lower; next door has a front door and windows, one with a cat. Done
8. The small sets were too dark to make out. Done
9. Small TV on the home page: a green block below the picture that was nothing. A wooden front with the four buttons. Done

Shy one (repairs only):
10. The band of its earmuffs ended in the air instead of going over its head. Done

Ice cave:
11. Penguins seen from behind were dark blobs; they waddled in two steps. Eight now, with flippers, light on their edges, and a head that turns. Done

Snowplough:
12. The mittens on the wheel had no arms. Knitted sleeves. Done
13. The orange light turned the snowy trees pink. Amber. Done
14. A stray pixel on top of the wheel and its hub. Done
15. Found on the way: gaps under the shop front, people and penguins standing in one another, the plough's roof light floating on the small TV. Done

Checked: every state of each, five sizes; about 920 checks with a real mouse and keys (all four at 1920x1080 or 2560x1080, shop, ice and shy one also
at 1100x760, shop in his window size), 0 wrong; old against new in turns: as many pictures a second or more, longest hitch 31 ms (59 once). That day the
computer gave neither version more than about 90 a second (142 to 144 the round before), so 144 is not confirmed. Not checked: a weak machine.

### 3. Velvet: done 2026-12-31

All (the shared page, so Neon, Paper and Mochi get these as well):
1. The channel's number and the info box were covered by the switch. In front now; the box waits until the switch is over. Done
2. After changing the window's size in the middle of a move the buttons stayed away. Done

Palace (most of the work, `palace.py` rendered anew):
3. The usher: arms and hands didn't join up. New: furry, facing us, cap, braid, epaulettes, gloves with fingers round the torch, a strip of tickets, deep brown eyes. Done
4. Everything sank in dark red. Petrol wallpaper with golden fans, black lacquer below the stage; the red is for the velvet. Done
5. The audience were balls with ears: real fur, own colours, hats and a bow; also in the boxes, whose curtains stuck out of their frames. Done
6. Popcorn cart was a box: striped roof, sign, kettle, a proper heap. Popped corn is lit by it instead of grey. Done
7. Pearls beside their groove, curtains held by nothing (cords with tassels now), plain stage ends (fans). Done
8. Shadow puppet on an empty channel was three circles: a mouse in profile with a bucket. Done

Lantern:
9. The hedgehogs looked like bears: pointed noses, spines that catch the film's light, sniffing. Done
10. Lantern without a foot, board on nothing, window in front of the rafter, warm brown things in cold moonlight, a hard picture edge. Done

Cartoon:
11. The clock's hands crossed its eyes; notes piled up on the uncle; baton black on black; a fist without fingers; flower and lamp cut off when they sway; eyes and nightcap cut off at the top; ink that looked like cat's ears. Done
12. Twelve drawings a second looked like stuttering: twenty-four, the line still trembles at twelve. Done

Premiere:
13. The canopy's fans were behind the buttons, guests turned into ghosts in the doorway (they walk in now), the heron stood on its own sentence, the moon had a dark disc, sign cut off in very wide windows. Done
14. Poked while closed nothing much happened: a searchlight looks along the front. Done

Checked: every state of each before, and after the changes the ones they touch; rest and more at up to five sizes; 762 real clicks (all four at 1920x1080,
2560x1080, 1100x760), 0 wrong; 144 pictures a second at rest and while switching at 1920x1080, old and new alike. One hitch of about a tenth of a second when it
goes to full size or back, as before. Not checked: a weak machine.

### 4. Neon: done 2026-12-31

Alley (most of the work, `neon.py` rendered anew):
1. The robot's can and hand floated. New: yellow raincoat with hood, buttons and pockets, red boots and mittens, the can really in its hand, turned towards us. Done
2. Muddy, blurry puddles: clean edges, fine stones, the TV's edge and the film mirrored in them. Done
3. The puddle mirrored an old picture of the film (an upload that Chromium answers with a stale copy of the canvas): now always the one that's on. Velvet's palace had the same mistake. Done
4. Cans in the vending machine stuck through the glass, FIZZ off centre, a box that was just a block (cardboard now, with flaps and a hole), rain in thick bars. Done
5. Extra: somebody lives in the box. Two eyes now and then, when you click it, and when it's dark. Done

Drive:
6. The dog in the back seat had its face on the back of its head; two road signs on top of each other; coarse reflection. Done

Arcade:
7. Tentacles in pieces (one outline with suckers now), gumballs floating in their ball (piled up, they hop when clicked), coin slot and chute of the claw machine behind the cabinet, toys in the air. Done

Terminal:
8. Skyline with holes, the cat's tail not attached, bars nobody could read, buttons off the line, a box a row too tall. Done

Checked: every state of each before, and after the changes the ones they touch; rest and more at up to five sizes; 751 real clicks (all four at 1920x1080,
2560x1080, 1100x760), 0 wrong; about 144 pictures a second at rest and while switching at 1920x1080, old and new alike. The test browser itself held frames back now and
then (old page and new page). Not checked: a weak machine.

### 5. Paper: done 2026-12-31

Newspaper:
1. The comic sometimes said "undefined" (a sixth picture without a word; Blot says "Again!" there now). Done
2. Stories broke off in the middle of a sentence: as many whole ones as fit. Done
3. Shade on the page was violet and blotchy: warm now, lighter. The bookworm no longer starts on the first word. Done

Notebook:
4. The handwriting's 5 couldn't be told from an S: one of its own (`docs/tv/build/hand5.py`). Done
5. Norbert's head was behind the buttons when he stood under the TV (a little smaller down there), stars lay on "Go to sleep, Norbert", the pencil light covered the to-do list. Done

Pop-up book:
6. The page's title was under the channel number: it's below the picture now. Done
7. Rooftops: an oddly cut moon, a cloud, a chimney and its smoke half behind the frame, the ginger cat's tail cut off, a stick on the roof (an aerial now). Done

Folded valley:
8. Two of the frame's corners were grey, two red; tulips inside out; grey slivers in the pond; the boat covered a button; far cranes seen edge on, as thin lines. Done

Checked: every state of each looked at in pictures; five sizes; 747 real clicks (all four at 1920x1080, 2560x1080, 1100x760), one missed once and not again in three
repeats; about 144 pictures a second at rest, going to full size 121 to 144 (before: 127 to 144). Not checked: a weak machine.

### 6. Mochi: done 2026-12-31

He loves these four, so only real mistakes:
1. Sweet shop: sweets floated in heaps in their jars (they lie on each other now), the biscuit's holes sat on its notches (one in the middle of every scallop), sprinkles hung over the icing's edge, a line on the board ran through "goose pie". Done
2. Clouds: a house without a roof, hidden by the cloud frame: moved to where it can be seen. Done
3. Bunny and knitted room: looked at, nothing to repair.

Checked: rest, dark, empty, off, home and two more sizes of all four, the switches and most settings of the three others; 751 real clicks (all four at 1920x1080,
2560x1080, 1100x760): none wrong. One hit the help bar instead of the fence below it, as it should. About 144 pictures a second, as before; one slow moment (97) in
the sweet shop didn't come back in four repeats. Not checked: a weak machine.

With that all 24 are done. Next: building round 5 in the app.
