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

### 2. Snowdin: done 2026-12-31, waiting for his word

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
