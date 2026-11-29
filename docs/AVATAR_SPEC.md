# WatuFun avatar spec

How to draw a WatuFun character so it drops straight into the game. Start from `reference/avatar-template.svg`: every part below is already in it with the right name. Draw over the grey shapes, keep the names, save.

**You draw the parts. The game animates them.** You don't draw frames or poses one by one. The game moves your parts (lifts arms, tilts the head, swaps the face) for each moment. So each character is drawn once, the files stay tiny, and phones stay fast.

---

## 1. Tool and file

- **Tool:** Inkscape (free). Any tool that saves real SVG with named groups works; Inkscape is the easiest to get right.
- **One file per character.** Name it `avatar-01-amani.svg`, `avatar-02-zuri.svg` and so on: two digits, a short lowercase name, no spaces.
- **Save as:** *Plain SVG* (File → Save As → Plain SVG). Not PNG, not PDF.
- **Size limit:** under **25 KB** per file. Flat shapes easily fit. If one is bigger, use *Optimized SVG* with precision 2.

## 2. Canvas

- **Exactly 400 × 400 px,** square, with a **transparent background**. Don't draw a background shape.
- **Waist up:** the character's head, shoulders, arms and chest. The bottom of the torso runs off the bottom edge (y = 400). No legs.
- **Safe area:** keep everything except the cut-off torso between x = 40 and x = 360, and below y = 20. Raised arms must stay inside this too (see section 5).
- **Face box:** the whole head, hair included, must fit in the square **x 100–300, y 20–220**. In small places (the 32 px standings rows) the game shows only this square, so that's all people will see.

The template marks all of these as guide lines in a group called `guides`. Leave it there; the game ignores it.

## 3. The parts (exact names)

Each part is a **group** (Ctrl+G in Inkscape). Set its **ID** in *Object → Object Properties* to the exact name below and press *Set*. The names are how the game finds the parts; a missing or misspelled name means that part can't move.

| ID | What it is | Notes |
|---|---|---|
| `hair-back` | Hair behind the head (long hair, a ponytail) | Optional; leave the group empty if the hairstyle has none |
| `body` | Neck, torso and clothes | Doesn't move much |
| `arm-l-down` | The arm on the **left of the screen**, hanging down | Draw the whole arm, including the part at the shoulder that the body would hide |
| `arm-l-up` | The same arm, **raised**, as in a cheer | |
| `arm-r-down` | The arm on the **right of the screen**, hanging down | |
| `arm-r-up` | The same arm, raised | |
| `head` | One group holding everything below | Tilts and nods as a whole |
| ↳ `face` | Skin shape, ears, nose | |
| ↳ `eyes-neutral` | Calm, open eyes | |
| ↳ `eyes-happy` | Happy anime eyes (closed curves ^ ^ or sparkles) | |
| ↳ `eyes-sad` | Sad or defeated eyes | |
| ↳ `mouth-neutral` | Small, calm mouth | |
| ↳ `mouth-happy` | Smile | |
| ↳ `mouth-shout` | Wide open, cheering | |
| ↳ `mouth-sad` | Frown or wobbly mouth | |
| ↳ `hair` | Hair in front | Drawn above the face, so fringes cover the forehead |
| ↳ `extra-blush` | Blush marks | Optional, shown when happy |
| ↳ `extra-sweat` | A sweat drop | Optional, shown when gutted |

**"Left" and "right" always mean the side of the screen,** not the character's own left or right.

**Stacking order** (bottom to top): `hair-back`, `arm-l-down`, `arm-r-down`, `body`, `head`, `arm-l-up`, `arm-r-up`. The template already has this order; keep it. Raised arms sit in front so a cheering arm never hides behind the body.

**Hiding versions while you draw is fine.** The template shows only the calm pose; turn the others on with the eye icon in Inkscape's *Layers and Objects* panel. The game shows the right version for each moment, whatever you left visible.

## 4. Pivot points (where things turn)

Three tiny circles tell the game where joints are. Move them to the right spot on your character and keep their names:

| ID | Put it on |
|---|---|
| `pivot-head` | The base of the neck, where the head would tilt |
| `pivot-arm-l` | The shoulder joint of the screen-left arm |
| `pivot-arm-r` | The shoulder joint of the screen-right arm |

They're hidden in the game. They just have to be in the right place.

## 5. Raised arms

- A raised arm must stay **inside the canvas** (above y = 20, inside x 40–360), so cheering never gets cut off. A slightly bent "victory" arm fits better than a straight one.
- The down and up versions of an arm start at the **same shoulder**, so the game can swap them cleanly.

## 6. Style

- **Anime, flat colour:** clean shapes, a confident outline, and at most **one shadow tone** per colour. No gradients.
- **About 6–8 colours** per character, plus the outline.
- **Outline:** a dark colour like `#1B1B22`, about 4–6 px thick at this canvas size, so it still reads when the character is shrunk to 32 px.
- **It will sit on black (`#0B0B0D`).** Dark hair or dark clothes at the outer edge will disappear. Either keep the outer edge lighter, or add a light rim: a group called `rim` at the very bottom, holding a copy of the outline in light grey `#F5F5F6`, about 6 px wider all round.
- **Avoid these as a character's main colour:** yellow `#FFD400`, green `#00C46A` and red `#E0261B`. In the game they mean "you", "correct" and "wrong". Small accents are fine.
- **Each character must be recognisable at 32 px** from its hair shape and main colour alone. Test this: zoom out until it's tiny. If two characters look alike, change one's hair or colour.

## 7. Not allowed (the file will be rejected or look wrong)

- Embedded photos or bitmaps (PNG or JPG inside the SVG).
- Text. If a character has letters on a shirt, convert them to paths (*Path → Object to Path*).
- Gradients, blur, drop shadows or other filters. They're slow on phones.
- Masks. Clipping is fine.
- Anything traced or copied from an existing anime, game, logo or real person. You need to own it outright.

## 8. Who the characters are

- **8–12 characters** in the full set. Start with **one**: send it to me, see it in the game at every size and in every pose, then draw the rest.
- A mix of looks, ages and styles, suitable for companies, schools and churches. Playful, a bit of attitude, never rude.
- The game gives each player one character, linked to their name, and the player can change it at join.

## 9. How each moment uses your parts

So you know what matters when drawing:

| Moment | When | Arms | Eyes | Mouth | Extras | Motion the game adds |
|---|---|---|---|---|---|---|
| Idle | Lobby, questions | down | neutral | neutral | | none (still) |
| Win | Round winner | both up | happy | shout | blush | a jump and a little squash |
| Happy | 2nd and 3rd, or the biggest climber | down | happy | happy | blush | a bounce |
| Gutted | Lost places this round | down | sad | sad | sweat | head droops, small shake |
| Good game | Everyone else | screen-right up (a wave) | neutral | happy | | a wave |
| Champion | Overall winner, final podium | both up | happy | shout | blush | a big jump, then holds |

Each motion lasts 0.6–1.2 seconds, plays once and holds the final pose. For anyone with reduced motion turned on, the final pose shows straight away.

## 10. Checklist before sending a file

- [ ] 400 × 400, transparent, saved as Plain SVG, under 25 KB
- [ ] Every ID from section 3 is present and spelled exactly (empty groups are fine for optional parts)
- [ ] The three pivots sit on the neck base and both shoulders
- [ ] The head and hair fit inside the face box (x 100–300, y 20–220)
- [ ] Raised arms stay inside the canvas
- [ ] No text, images, gradients, filters or masks
- [ ] Still recognisable when zoomed out to 32 px
- [ ] Your own original drawing

Put finished files in `client/public/avatars/` (or just send them to Claude). Claude checks each file against this list automatically before it goes into the game.
