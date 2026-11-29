---
name: WatuFun
description: A live trivia game show with broadcast structure and an editorial finish, played on phones, shown on a big screen and run from a host panel.
colors:
  ground: "#0b0b0d"
  ground-2: "#151619"
  ground-3: "#1f2125"
  ground-4: "#2c2f35"
  line: "rgba(220, 228, 255, 0.14)"
  line-strong: "rgba(220, 228, 255, 0.28)"
  glass: "rgba(21, 22, 25, 0.72)"
  glass-line: "rgba(220, 228, 255, 0.22)"
  glass-fallback: "#151619"
  plate: "#ffffff"
  plate-ink: "#0b0b0d"
  plate-muted: "#4a5578"
  text: "#f4f6fc"
  muted: "#a4a8b0"
  signal: "#ffd400"
  signal-hover: "#ffe04d"
  signal-ink: "#0b0b0d"
  brand: "#20cb6b"
  brand-ink: "#0b0b0d"
  gain: "#00c46a"
  gain-on-plate: "#00824a"
  gain-ink: "#04140c"
  drop: "#e0261b"
  drop-ink: "#ffffff"
  drop-text: "#ff9a90"
typography:
  display:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 12vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 100"
    fontFeature: "'tnum'"
  figure:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 100"
    fontFeature: "'tnum'"
  headline:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 6vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 100"
  title:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(1.625rem, 7vw, 2.25rem)"
    fontWeight: 700
    lineHeight: 1.2
  answer:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "clamp(1.25rem, 5.4vw, 1.5rem)"
    fontWeight: 650
    lineHeight: 1.2
    fontVariation: "'wdth' 100"
    fontVariation: "'wdth' 100"
  body:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 450
    lineHeight: 1.5
    fontVariation: "'wdth' 100"
    fontFeature: "'tnum'"
  body-small:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 450
    lineHeight: 1.45
    fontVariation: "'wdth' 100"
  label:
    fontFamily: "'Archivo Variable', 'Archivo', system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0"
    fontVariation: "'wdth' 100"
rounded:
  none: "0px"
spacing:
  strap: "3px"
  xs: "4px"
  s: "8px"
  m: "12px"
  l: "16px"
  xl: "24px"
  2xl: "32px"
  3xl: "40px"
  4xl: "48px"
  5xl: "64px"
  6xl: "80px"
effects:
  glass-blur: "16px"
components:
  button-primary:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.signal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.signal-hover}"
  button-secondary:
    backgroundColor: "{colors.ground-3}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.ground-4}"
  button-disabled:
    backgroundColor: "{colors.ground-3}"
    textColor: "{colors.muted}"
  input-field:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
    height: "52px"
  answer-bar:
    backgroundColor: "{colors.ground-3}"
    textColor: "{colors.text}"
    typography: "{typography.answer}"
    rounded: "{rounded.none}"
    height: "76px"
  answer-bar-letter:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.signal-ink}"
    typography: "{typography.figure}"
    width: "48px"
  answer-bar-picked:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.plate-ink}"
  answer-bar-correct:
    backgroundColor: "{colors.gain}"
    textColor: "{colors.gain-ink}"
  answer-bar-wrong:
    backgroundColor: "{colors.drop}"
    textColor: "{colors.drop-ink}"
  answer-bar-dim:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.muted}"
  question-plate:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.plate-ink}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    padding: "16px 24px 16px 16px"
  tower-row:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.text}"
    rounded: "{rounded.none}"
    height: "44px"
  tower-row-lead:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.plate-ink}"
  tower-row-you:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.signal-ink}"
  move-chip-up:
    backgroundColor: "{colors.gain}"
    textColor: "{colors.gain-ink}"
    typography: "{typography.figure}"
  move-chip-down:
    backgroundColor: "{colors.drop}"
    textColor: "{colors.drop-ink}"
    typography: "{typography.figure}"
  glass-layer:
    backgroundColor: "{colors.glass}"
    borderColor: "{colors.glass-line}"
    rounded: "{rounded.none}"
  tab:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
    height: "44px"
  tab-on:
    backgroundColor: "{colors.signal}"
    textColor: "{colors.signal-ink}"
---

# Design System: WatuFun

The product is **WatuFun**. The name lives only in the `BRAND` constant in `client/src/components/common.tsx`. The logo is the WatuFun mark (three dots over a smile, `BrandMark`) plus the wordmark "Watu**Fun**" with "Fun" in brand green. Source artwork: `reference/Stickers and profile icon.pdf`. Brand colours: green `#20CB6B` (`--brand`) and black `#0B0B0D` (`--brand-ink`); in the game UI `--brand` is used for the logo only.

**How this file relates to the others**

| File | Owns |
|---|---|
| [PRODUCT.md](PRODUCT.md) | Who it's for, positioning, product principles |
| **DESIGN.md** (this file) | How everything looks and moves: tokens, type, components, glass, motion, and the anti-slop rules |
| [GAME_UX.md](GAME_UX.md) | How the game behaves: flow, feedback, avatars, reactions, sound |

If this file and GAME_UX.md disagree about how something *looks*, this file wins. If they disagree about how the game *behaves*, GAME_UX.md wins.

---

## 1. Philosophy

This is a live, competitive trivia show. It must feel like a well-produced competition, not a SaaS dashboard, a template quiz or a cheap mobile game.

**Players must always know:**

1. What is happening.
2. What they are supposed to do.
3. How much time they have.
4. What happens when they answer.
5. How they are doing.
6. What happens next.

**Core principle.** Every visual, typographic, spatial, motion and audio decision has a purpose. Sophistication comes from composition, typography, contrast, spacing and consistency, not from added effects. The goal is neither minimalism nor spectacle for its own sake. It is a distinctive, coherent and professionally designed game.

**Creative North Star: "Broadcast structure, editorial finish."**

**The structure comes from live broadcast graphics:**

- information arrives on solid plates, each with one angled cut;
- the clock sits in a score bug;
- the question is a lower third;
- every player is a row on a timing tower.

**The finish is editorial:**

- sentence case throughout;
- one refined grotesk at its normal width;
- generous line spacing;
- quiet confidence in place of shouting;
- frosted glass only for layers that sit over live content.

**Colour means something or stays out.** Yellow is live, you, or the primary action. Green is correct or a gain. Red is wrong, a drop, or the final five seconds.

## 2. Anti-slop standard

Anti-slop is not a ban on creativity. It is a ban on generic, unintentional, repetitive and decorative design. This app must not look like an automatically generated UI template.

### 2.1 Forbidden by default

**Generic templates**
- Generic SaaS, AI or landing-page layouts.
- Hero sections and feature grids.
- Component-library demos.

**Effects and decoration**
- Glassmorphism outside the glass rule (section 9).
- Decorative gradients, gradient blobs, gradient text, gradient buttons.
- Blue–purple and purple–pink gradients.
- Glows, neon borders, drop shadows.
- Floating circles, particles, background patterns, decorative shapes behind components.

**Over-boxing**
- Cards inside cards.
- Everything boxed.
- Repetitive rounded rectangles, pills and badges.

**Fake content**
- Fake charts, fake metrics and decorative statistics.
- Random decorative illustrations and icons used as filler.

**Unjustified layout**
- Symmetry or asymmetry with no purpose.
- Empty space that makes a screen look unfinished.

Every decorative element must have a documented purpose. If it has none, remove it.

### 2.2 Not designed by component library

Libraries may provide behaviour. They never set the look. Typography, spacing, colour, proportions, borders, states, motion and layout all come from this file.

### 2.3 No excessive cards

**Cards are allowed only for:**
- grouping;
- separation;
- interaction;
- hierarchy;
- containment.

**On game surfaces,** use plates and straps instead. Use typography, spacing, alignment and hairline dividers to organise everything else.

### 2.4 Icons with a job

Use icons only when they improve:
- recognition;
- navigation;
- the clarity of an action;
- status.

There are no decorative stars, sparkles, lightning bolts, diamonds, magic wands, robots, trophies or flames. Every icon comes from the one family in section 10.

The cartoon avatars and reactions in section 13 are **content**, not icons, and follow their own rules.

---

## 3. Visual character

**The character is:**
- competitive;
- contemporary;
- confident;
- intelligent;
- editorial;
- elegant;
- premium;
- slightly playful;
- memorable.

**It is never:**
- childish;
- corporate;
- a casino;
- an arcade overloaded with effects;
- a clone of a popular trivia platform.

**Elegance here means restraint in the system, not in the stakes.** The game is tense and the moments are big. The type, spacing and colour stay disciplined so those moments land.

---

## 4. Colour

A WatuFun-black studio background with stepped grey surfaces, white plates, and three signal colours, each with one meaning.

### 4.1 Palette

- **WatuFun Black** (`ground`, `#0B0B0D`, the brand black) is the page and stage background. The big screen adds a soft light wash at the top: white at 6%, fading to transparent over the first 30%. That wash is lighting, not decoration.
- **WatuFun Green** (`brand`, `#20CB6B`) is for the logo only. In the game, green means "correct" (`gain`), so the brand green never marks "you" or an action.
- **Grey steps** (`ground-2`, `ground-3`, `ground-4`) are used in order of depth:
  - `ground-2`: panels and tower rows;
  - `ground-3`: resting answer bars, buttons and list items;
  - `ground-4`: hover states and position cells.
- **Plate White** (`plate`), with **Plate Ink** (`plate-ink`) and **Plate Muted** (`plate-muted`), is used for every white plate and the text on it.
- **Studio Text** (`text`) and **Studio Muted** (`muted`) are for text on black.
- **Hairlines:**
  - `line` for panel borders and rules;
  - `line-strong` for buttons, inputs and bars.
- **Glass** (`glass`, `glass-line`, `glass-fallback`) is used only for overlay layers (section 9).
- **Signal Yellow** (`signal`) is for live, you, and the primary action. Text on it is always `signal-ink`.
- **Gain Green** (`gain`) is for correct answers, places gained, points added and players online. On a white plate it darkens to `gain-on-plate`.
- **Drop Red** (`drop`) is for wrong answers, places lost, the last five seconds on the clock, and destructive hover states. As text on black it becomes `drop-text`.

### 4.2 Token map

| Purpose | Token |
|---|---|
| Primary background | `ground` |
| Secondary background | `ground-2` |
| Elevated surface | `ground-3`, then `ground-4`, then `plate` (loudest) |
| Overlay surface | `glass` (falls back to `glass-fallback`) |
| Primary text | `text` on black, `plate-ink` on plates |
| Secondary and muted text | `muted` on black, `plate-muted` on plates |
| Border | `line`, `line-strong` |
| Primary action | `signal` |
| Secondary action | `ground-3` with a `line-strong` border |
| Focus | `signal` (3px outline, 3px offset) |
| Success | `gain` (`gain-on-plate` on white) |
| Error | `drop` (`drop-text` as text on black) |
| Warning | Not used. Urgency is only the final five seconds, which use `drop` |
| Disabled | `ground-3` with `muted` text |
| Countdown | `plate` clock with a `signal` track, turning `drop` in the last five seconds |
| Competitive highlight (you) | `signal` row with `signal-ink` |
| Leader | `plate` row with a `signal` position cell |

### 4.3 Rules

**The One Meaning Rule.** Each signal colour means one thing. If a colour on screen doesn't answer "is this live, is it me, did someone gain or lose, is time running out?", it should be black, grey or white.

**The Reveal Holds the Colour Rule.** Answer bars stay dark grey with yellow letter tabs until the reveal. Green and red appear only once the answer is known. There are no colours per answer and no shape icons.

**The Palette Dims Rule.** A dimmed state steps down the grey ramp with muted text. Never dim by lowering opacity.

**Never by colour alone.** "Correct" and "Wrong" always carry a word and an icon. Contrast meets WCAG AA. Signal colours must stay distinguishable for common colour-vision deficiencies, which is why every one of them is paired with a word, an icon or a direction.

**Gradients.** Only the stage's top lighting wash and the podium's single light sweep. Nothing else.

**Palette limit.** WatuFun black, white and yellow are the identity, with the green logo. Green and red are states. Nothing else is added without an entry in this file.

---

## 5. Typography

**One family: Archivo Variable, at normal width (100%).**
- It is self-hosted through `@fontsource-variable/archivo`.
- It falls back to Archivo, then system-ui.
- **Why Archivo:** a grotesk with real character at heavy weights, clear figures, tabular numerals, good screen rendering and Latin coverage that leaves room for Swahili.
- Weights in use: 450, 600, 650, 700 and 800. There are no others.

### 5.1 Hierarchy

| Style | Weight | Size | Used for |
|---|---|---|---|
| **Display** | 800 | `clamp(2.5rem, 12vw, 3.75rem)` on the phone; 3em on the stage | Big moments only: the verdict ("Correct"), "Final result", the podium winner's name, the lobby headline |
| **Figure** | 800, tabular | 1.25em–3.5rem depending on surface | Positions (P1), the clock, scores, answer letters, the join code, movement chips |
| **Headline** | 700 | `clamp(1.5rem, 6vw, 2rem)` | Page and section titles, result screen titles |
| **Title** (the question) | 700 | `clamp(1.625rem, 7vw, 2.25rem)` on the phone (about 26–36px); 3em on the stage | The question; the host's live question |
| **Answer** | 650 | `clamp(1.25rem, 5.4vw, 1.5rem)` on the phone (about 20–24px); 2em on the stage | Answer text on the answer bars |
| **Body** | 450 | 16px | Running text, explanations, tower names (600) |
| **Body small** | 450 | 14px | Secondary lines and metadata |
| **Label** | 600 | 14px | Buttons, tabs, field labels, status pills, the category tab |

Caption-size text (12–13px) is allowed only for timestamps and fine print, and never for anything a player needs during a question.

### 5.2 Rules

**Sentence case everywhere.**
- Buttons read "Join game", not "JOIN GAME". The live tag reads "Live".
- The only uppercase is data that is uppercase by nature: the 6-character join code, answer letters (A–D), and short codes like P1 and Q3.

**No condensed type and no tracked caps.** Hierarchy comes from size, weight and position, never from squeezing letters or spacing them out.

**The Tabular Rule.** Every number that changes is set in tabular figures, so scores and clocks never jiggle.

**Big Letters Rule.** Questions and answers are set **huge**, so people can read them at a glance, from across a room, and tap them without aiming:

| Element | Phone | Big screen |
|---|---|---|
| Question | About 26–36px, weight 700 | 3em, readable from the back of a venue |
| Answers | About 20–24px, weight 650, on bars at least 76px tall | 2em |

- **The question dominates.** During a question it is the largest text on screen, and the answers come next. Lines wrap with balanced lines, at about 45–70 characters on large screens.
- **Long questions** step down in size, but never scroll sideways and never go below 1.375rem (22px) on the phone. Long answers wrap to two lines, and the bar grows to fit them; the text never shrinks below 1.125rem (18px).
- **Question writers:** keep questions under about 120 characters and answers under about 40, so the huge sizes hold. The question import will warn about anything longer.
- **No serif.** Thin serif strokes wash out on projectors and cheap phone screens. Size and weight carry the elegance.

**Don't shrink text to fix a layout.** Fix the layout.

### 5.3 Anti-patterns

- All caps.
- Wide letter spacing.
- Tiny text used to look premium.
- Bold everywhere.
- Decorative italics.
- Monospace.
- Random sizes.
- Inconsistent line heights.
- Heavy truncation. Truncate names only, with the full name in a `title` attribute.
- Unbalanced line lengths.
- Oversized headings on every screen.

---

## 6. Hierarchy

**During a question, in order of visual weight:**

1. The question.
2. The time left.
3. The answer bars.
4. Your answer state.
5. Your tower slice and the chase line.
6. Everything else.

**Position and weight are different things.** On the phone the score bug and tower slice sit above the question because that's where a glance goes first. They stay small and quiet, while the question plate is the largest, whitest thing on screen.

**One focal point per screen:**

| Screen | Focal point |
|---|---|
| Question | The question |
| Reveal | The verdict |
| End of round | The round winner |
| Final | The podium |

Never make the question, timer, score, leaderboard and logo equally loud.

**Density follows the moment.** Questions are sparse. The lobby, results and host panel can carry more.

---

## 7. Spacing

**Scale:** 4, 8, 12, 16, 24, 32, 40, 48, 64 and 80px. Use the scale; don't invent values.

**The Strap Rule** (the one named exception). Stacked competitor rows sit **3px** apart, so a list reads as one strap with solid position cells on the left. They are never cards.

**Standard gaps**

| Between | Gap |
|---|---|
| Answer bars | 12px |
| Phone sections | 16px |
| Panels and cards | 24px |
| Side gutters on the phone | 16px |

Don't compress the interface, and don't leave space that makes a screen feel empty.

---

## 8. Layout and responsive

Responsive means recomposing the screen for each size, not shrinking the desktop layout.

**Phone (the main surface)**
- One column, max width 560px, 16px gutters, plus the bottom safe area.
- The live question is weighted towards the bottom, like a real lower third:
  - the score bug at the top left;
  - then your tower slice;
  - then the question plate, pushed down;
  - then four full-width answer bars (at least 76px tall, 12px apart) near the thumbs. On short phones the tower slice collapses to just your row, so the question and answers keep their size.
- It must work at 360px with no horizontal scrolling, and every tap target is at least 44px.

**Tablet:** the phone column grows to 560px and is centred. The host panel uses two columns from 860px.

**Big screen**
- A full-viewport stage with no scrolling.
- Its font size is `clamp(14px, 1.15vw + 0.6vh, 34px)`, and every inner size is in em, so it scales from a laptop to a TV. The px type ranges in section 5 don't apply here.
- Answers sit in a 2×2 grid. The leaderboard and podium are centred columns.
- Portrait or square displays switch to a single scrolling column.

**Host and high scores**
- Centred containers: 1040px for the dashboard, 1240px for the control panel with a 320px player column, and 820px for high scores.
- They collapse to one column at 860px.
- The host panel works fully on a phone.

**Stability**
- Nothing jumps.
- Space is reserved for the timer, status lines, verdicts and scores.
- Bars stay in place when an answer is picked.
- Rows slide; they never reflow.

---

## 9. Depth and glass

**The base system is flat.** There are no drop shadows anywhere. Depth comes from tonal steps (`ground` → `ground-2` → `ground-3` → `ground-4`), with white and yellow plates as the loudest layer.

**The Plates Don't Float Rule.** Plates sit on the background. They stand out through colour and their cut, never through shadow, blur or transparency.

### The Glass Is an Overlay Rule

Frosted glass is used **only for a layer that sits on top of live content**, where seeing the game faintly behind it helps. On a flat background, glass is pointless, so it's not used there.

**Glass is allowed on:**
- the phone's full-standings sheet (opened at the reveal or the end of a round);
- the end-of-round standings over the celebrating avatars on the big screen;
- the phone's reaction tray;
- the "Reconnecting…" banner;
- the host's pause overlay on the big screen.

**Glass is never used on:**
- question plates;
- answer bars;
- the score bug or timer;
- tower rows;
- buttons;
- inputs.

These are read under time pressure and stay solid.

**Spec**
- **Fill:** `glass`, with `backdrop-filter: blur(16px) saturate(140%)`.
- **Edge:** a 1px `glass-line` hairline on the top edge (or the leading edge for side panels).
- **Shape:** square corners and no shadow.
- **Limit:** one glass layer on screen at a time.
- **Fallback:** if the browser can't blur, or the user prefers reduced transparency, use a solid `glass-fallback` fill.
- **Motion:** never animate the size of a blurred layer. Move it with transform only.
- **Contrast:** text on glass must meet AA against the busiest content that can appear behind it. If it doesn't, raise the tint and don't add a shadow.

---

## 10. Shapes and icons

- **Zero radius.** Buttons, inputs, bars, plates, chips, tabs, glass layers and status dots are all square. The loading spinner is the only round element.
- **The cut.** Each major plate has one angled cut on its trailing edge. The top-right corner stays square and the bottom-right is cut in by `--cut` (14px), using `clip-path: polygon(0 0, 100% 0, calc(100% - cut) 100%, 0 100%)`.
  - **Where:** the primary button, the question plate, the clock plate, the verdict, final and winner plates, the join card, and the event code plate.
  - **On the stage** it scales in em.
  - **The logo mark** uses the same cut, taken deeper.
- **The One Cut Rule.** A plate gets exactly one cut, always on the trailing edge. No second cut, rounded corner or notch.
- **Icons.** One custom family on a 24 grid with a 2.25 stroke, square caps and mitred joins. They are inline SVG in `currentColor` and live in `client/src/components/icons.tsx`. Movement uses solid filled triangles. Never text glyphs or emoji. Don't mix icon styles.
- **Borders.** 1px hairlines only. Yellow borders mark hover on answer bars and focus on inputs.

---

## 11. Components

### Buttons

Square, sentence-case labels, at least 44px tall. Only one primary button per screen.

| Variant | Look |
|---|---|
| **Primary** | Signal Yellow with `signal-ink`, carrying the cut. The big variant is 56px for the main call to action ("Join game"). |
| **Secondary** | `ground-3` with a `line-strong` border; `ground-4` on hover. |
| **Ghost** | Transparent until hover, then `ground-3`. |
| **Destructive** | Transparent with a `drop-text` outline; fills with Drop Red on hover. |
| **Disabled** | `ground-3`, muted text, `line` border. The cut stays. |
| **Loading** | Keeps its size, swaps the label for the spinner plus a short verb ("Joining…"), and can't be pressed. |
| **Icon button** | A 44px square on `ground-2`. |

- **States:** default, hover, focus (3px yellow outline with a 3px offset), active (nudges down 1px), disabled, loading.
- **No** pill shapes, gradients, shadows or decorative icons.

### Answer bars (signature)

Full-width dark grey bars (`ground-3`, `line-strong` border, at least 76px tall on the phone, growing for two-line answers) with a yellow letter tab on the left in figure type. The whole bar is the tap target. Answer text uses the answer style.

| State | Look |
|---|---|
| Default | As above |
| Hover | Yellow border |
| Focus | Yellow outline |
| Active | Scales to 0.985 |
| Picked | One tap selects and submits. The bar turns white and keeps its yellow tab. The status line below says "Sending…", then "Locked in". |
| Muted | The other bars once you've picked, or all bars at time's up. Palette dim. |
| Correct | At the reveal. Green, with the tab inverted, plus a tick icon. |
| Wrong | At the reveal, on your pick. Red, plus a cross icon. |
| Dim | At the reveal, the other answers. Palette dim. |

At the reveal, a light bar shows the share of votes, growing over 0.8s, with the count on the right.

### Score bug (signature)

A yellow tab ("R2 · Q7/10") fused to a white clock plate with the cut, with a 5px track underneath that drains from left to right.

**In the last five seconds** the clock plate and the track turn Drop Red. In the last three seconds the figure pulses once per second.

It's the same component on the phone, the stage and the host panel.

### Lower third (signature)

A small sentence-case category tab (`plate-ink` on `plate`) on top of a full-width white question plate with the cut. On the phone it sits low, right above the answers.

### Timing tower (signature)

Every leaderboard is a tower. Rows are 3px apart on `ground-2`, with these columns:
- a `ground-4` position cell;
- the movement chip;
- a small avatar (still);
- the name;
- the points gained;
- the gap to the leader;
- the score.

**Special rows**
- The **leader's row** is a white plate with a yellow position cell.
- **Your row** is solid yellow, with the position cell inverted and a "You" tag.

**On the phone,** the tower is a slice (the player above you, you, the player below) plus the chase line ("+120 to catch Amina").

**Compact towers** drop the movement and gap columns. Only rows that moved animate; the tower never re-animates as a whole on every update.

### Chips and tags

| Element | Look |
|---|---|
| **Movement chip** | A solid triangle plus a count in figure type. Green for places gained, red for places lost. Shows nothing when nothing moved. |
| **You tag** | "You" in `signal` on a `signal-ink` box. |
| **Status pill** | Label type on `ground-4`. Yellow while a question is live or locked; white for reveal, standings and podium. |
| **Live tag** | "Live" after a small yellow square that blinks in steps every 1.6s. This is the one allowed continuous animation: it's the broadcast convention that tells the room the game is on air. It holds still with reduced motion on. |

Badges are only for meaningful status or rank. Never decorative.

### Podium

- **The winner** gets a yellow plate with the cut, an inverted position block, the name in display type, the score, and their avatar. One light sweep after 0.9s.
- **Second and third** get white plates underneath.
- **The rest of the field** follows as a strap.

### Cards and panels

- `ground-2`, a 1px `line` border, square corners, 24px padding.
- **Used for the host and high scores pages only.** Game surfaces use plates, straps and glass overlays.

### Inputs

- **Size and fill:** at least 52px tall, `ground-2` fill, `line-strong` border, square, 1.0625rem text, yellow caret.
- **Labels:** sentence-case label type above the field.
- **Focus:** a yellow border plus a 1px inset yellow ring.
- **Select:** a custom yellow chevron.
- **Code input:** the join code in figure type at 2.2rem, centred, 68px tall, with letter spacing of 0.12em. This is the one tracked element, because it's a code people read out letter by letter.

### Navigation

- **Tabs:** square, sentence case, at least 44px tall on `ground-2`, 4px apart. The active tab is solid yellow.
- **Host header:**
  - a `ground-2` strip with a hairline under it;
  - it holds the logo, the event code on a white cut plate, and the status pill;
  - it wraps under 520px.
- **During a question,** players see no navigation at all.

---

## 12. Gameplay states

Every state is designed on purpose. Behaviour is defined in GAME_UX.md; this table covers the look.

| State | Visual | Motion | Sound |
|---|---|---|---|
| Lobby | Join plate with QR code and join code; start list strap with avatars | Rows wipe in as people join | See GAME_UX §18 |
| Round intro | A headline plate with the round, category and question count | Plate wipe | GAME_UX §18 |
| Question live | Score bug, tower slice, lower third, answer bars | Bars slide in, staggered by 70ms | GAME_UX §18 |
| Picked or sending | Picked bar; status line "Sending…" | 150–250ms state change | GAME_UX §18 |
| Locked in | Status "Locked in. Wait for the reveal." | None | — |
| Time's up | All bars muted; status "Time's up" | None | GAME_UX §18 |
| Reveal: correct, wrong or no answer | Verdict plate with word and icon; answer bars in their reveal states | Verdict wipe; vote bars grow; tower slide | GAME_UX §18 |
| Standings | Tower; full-standings sheet on glass | FLIP slide; score count-up | GAME_UX §18 |
| End of round | Round tower, winner plate, avatars, glass reaction tray | Winner sweep; avatar animation (section 13) | GAME_UX §18 |
| Game complete | Podium, overall tower, round winners | Podium sequence | GAME_UX §18 |
| Paused | Glass overlay "Paused" over the frozen screen | Fade, 200ms | — |
| Reconnecting | Glass banner at the top; the screen beneath stays as it was | Slide down, 200ms | — |
| Error | `drop-text` message under the action, plain words | None | — |

---

## 13. Avatars and reactions

These are the deliberate exception to "no decorative illustration". They are content with a job: they show who people are and how the room feels. Behaviour and timing are in GAME_UX.md sections 13–14.

**Style: anime, editorially controlled.** (Replaces "adult cartoon", 2026-11-23; see GAME_UX.md section 13.)
- **Look:** sharp, confident anime linework and flat colour drawn from this palette: black, white and yellow (and the brand green), with green and red used only where a pose means gain or loss.
- **Character:** expressive faces and some attitude. Never soft, pastel or babyish.
- **Readability:** they must work at 32px in a tower row and at 400px on the podium.

**Placement**
- Avatars sit **inside** the system: in tower rows, on podium plates, and in the lobby strap. They never replace a plate or a row.
- Reactions appear only on the end-of-round and final screens, and only when the host has them on.

**Motion**
- Bounce and squash-and-stretch are allowed **inside avatar and reaction drawings only**, never on plates, bars, the tower or the score bug.
- Each animation plays once (0.6–1.2s) and holds its final pose.
- With reduced motion on, show the final pose.

**Files:** layered SVG, under 25KB per character. See GAME_UX §21.

---

## 14. Motion

Motion communicates a state, a relationship, an action or feedback. It is never decoration.

| Category | Duration | Examples |
|---|---|---|
| Micro-interactions | 100–180ms | Button press, bar press, hover, toggle |
| Small state changes | 180–300ms | Picked state, banners, glass in and out |
| Major transitions | 300–500ms | Plate wipes (420ms), question to reveal |
| Data movement | 600–900ms | Tower FLIP (700ms), score count-up (900ms), vote bars (800ms) |
| Celebrations | 0.6–1.2s per piece | Avatar animations, the winner sweep; the end-of-round sequence is about 3s in total |

**Easing**
- `cubic-bezier(0.16, 1, 0.3, 1)` for entrances.
- Ease-out cubic for count-ups.
- No linear easing except the timer track.
- No springs on controls.

**Signature motion**
- Plates wipe in from left to right with a `clip-path` inset.
- Plates that already have a cut wipe with a moving mask instead, so the cut survives.
- Rows slide to their new places on an overtake.
- **Light 3D, CSS only** (`perspective()` inside `transform`, no library). Transform and opacity only; reduced motion turns it off.
  - Answer bars swing down from a top hinge as they arrive, staggered 70ms.
  - At the reveal, the right answer turns over to face the room; your wrong pick turns 120ms later.
  - Plates swing in from a left hinge while they wipe.
  - The winner's plate rises off the floor on the podium.
  - On an overtake, a climbing row lifts slightly and passes over the rows it beats.

**Game-show moments (built, CSS 3D)**
- **Pressed-in lock:** the bar you tap pushes into the screen and stays down (phone).
- **Hold:** between time's up and the reveal, the bars tilt back and wait; at the reveal the right one turns forward and the rest sink back.
- **Split-flap clock:** in the last five seconds each number flips down, with a split line across the red clock.
- **Category reel:** on the big screen the category tab rolls through categories and lands on the real one, only when the category changes. Once rounds exist it becomes the round intro.
- **Face-down final:** the top three start face down and turn third, second, then champion (`PODIUM_FLIP_AT`: 0.6s, 2.0s, 3.6s), with a drumroll and a hit per card. Phones keep your place hidden and turn your card at the same moment, so no phone spoils the room.

**Game-show moments (later, same rules)**
- Rolling score counter, like an odometer.
- Rank numbers that flap when someone overtakes ("4" flips to "2").
- Wall of names in the lobby: each player's name flips in as a tile.
- Your-place card on the phone at the end of each round, turned over like the final.
- 3D podium blocks with the winners' avatars standing on them (needs the avatar art).
- Streak plate: "3 in a row" flips in like a coin.

**The studio (big screen only, decided 2026-11-23)**
- A 3D floor grid receding to the horizon and gliding slowly toward the room, plus two spotlights sweeping slowly from above. Low contrast, so text always wins.
- It reacts to the game:
  - the lights dim while answers are held (locked);
  - one flash on the reveal;
  - a red glow rises in the last five seconds;
  - a gold glow shows for round results and the podium.
- The only continuous motion allowed besides the Live tag and the clock. Transform and opacity only, never on phones, frozen by reduced motion.

**Worlds: one per round (decided 2026-11-23)**
- Each round can have its own world, picked by the host in the round plan. The category suggests one (`client/src/themes.ts`), and the lobby and podium are always the Studio.
  - **Studio** (default): the floor grid and spotlights.
  - **Space** (science and technology): star layers drifting toward the room, a planet glowing on the horizon.
  - **Earth** (geography): a slowly turning wireframe globe rising from the bottom.
  - **Stadium** (sports): four floodlights, a striped pitch, a crowd glow.
  - **Renaissance hall** (history): a one-point-perspective hall, with a checkered marble floor, colonnades and light from high windows. It's built from CSS, not a copied painting.
  - **Concert stage** (music): a lighting rig with lamps, six moving-head beams swinging and crossing in violet and blue, stage haze, a glossy deck and the crowd in silhouette.
- A new world fades in with the round's intro sting (1.4 s, opacity only; a zoom made the browser redraw every layer at once and stalled slow machines). All worlds share the same reactions: dim, flash, red glow, gold glow.
- **World colours stay off the signal colours.** Yellow means you or live, green means correct, red means wrong. So space is blue-violet, earth is cyan, the stadium is cool white, the hall is warm ivory and the stage is violet and blue. All are dark and low-contrast, so the question always wins.
- **Phones get a still version** (decided 2026-11-23): one fixed layer of gradients matching the round's world (stars and blue for space, cyan for earth, corner floodlights for the stadium, warm ivory for the hall, violet for the stage, a soft top light for the studio). No motion, nothing to download, kept to the edges and low so the question and the bars read first. It fades in once when the world changes; the lobby and the podium stay plain. It matters most for remote players, who never see the big screen.
- To add a world: a component in `ScreenApp.tsx`, its CSS (plus a still `.phone-world` version), a label and keywords in `themes.ts`, and the name in `THEMES` (server) and `Theme` (shared types).

**The live tower (big screen, decided 2026-11-23)**
- During every question the top 8 sit in a timing tower beside the question (hidden below 900px wide, where the question needs the room).
- While a question is live, waiting players are dimmed and each name lights up, with a yellow edge on its place, when that player locks in. It shows *that* they answered, never *what*.
- At the reveal the scores count up, rows slide into their new order and ▲/▼ badges show places gained or lost.
- Names come first in the row. The ▲/▼ badge sits inside the place box, under the number, never beside the name. The name column has a minimum width, and names longer than 12 characters with two parts show first name and initial ("Amina M."), with the full name as a tooltip.
- `GpuWarmUp` draws the reveal's effects once, invisibly, in the lobby. Without it the graphics card prepared them during the first reveal and stalled it for a quarter of a second.

**The round-end reveal (big screen, decided 2026-11-23; `client/src/screen/RoundBoard.tsx`)**
Inspired by a tournament scoreboard reference (`reference/leaderboard.mp4`); the ideas were adapted, not the look: the leader is bigger, the leader's number slams in, and players physically swap places.
- 0 s: the round winner plate (round-winner sting). The overall board enters row by row in the order from the **start** of the round, with the scores from then.
- 1.6 s: the reshuffle. Rows slide to their new places, each player's "+points this round" pops in green, totals count up and ▲/▼ badges appear in the place boxes (whoosh).
- 2.6 s: the leader. Their total slams in large and settles, their avatar grows, and one light sweep crosses the row (leader hit). Then it holds until the host continues.
- The reveal plays once per round end. A reload or reconnect during the hold shows the finished board, and reduced motion goes straight there.
- Players who dropped out stay on the board, dimmed and tagged "away"; their points still count.
- Every row has an **avatar slot**: the player's initial in a cut tile until the artwork exists (`AvatarSlot`), so the art drops in with no layout change.
- Phones: the round card's Overall cell shows the move, e.g. "P4→P2", with the new place green if you climbed and red if you dropped.

**The speed rule (non-negotiable)**

Every animation must stay fast on a cheap Android phone. Fun never costs speed.
- Animate `transform` and `opacity` only. Never animate size, position, shadows or blur.
- No animation library unless one feature truly needs it. Then load it after joining, never on the join page.
- A few elements move at once. Phones animate only the player's own things; bigger scenes belong on the big screen.
- Nothing moves while it could delay a tap. The answer bars always respond at once.
- Glass (blur) never sits on or under anything that moves.
- Every moment plays once and stops. Reduced motion makes it instant.
- Before shipping, play a real game with Chrome's CPU slowed 6x on phones and 4x on the big screen. Check frame times and tap-to-paint time.

**Forbidden by default**
- Continuous pulsing (except the Live tag and the last-three-seconds clock).
- Infinite floating.
- Random bouncing or spinning.
- Shaking.
- Big zooms.
- Parallax.
- Everything animating at once.
- Animated backgrounds, except the big-screen studio below.
- Confetti and particles.
- Any animation that delays input or hides information.

**Reduced motion**
- Wipes, slides and count-ups become instant.
- The podium sweep is hidden.
- Avatars show their final pose.
- The Live tag holds still.
- No functional feedback is lost: words, icons and colours still change.

## 15. Sound

Sound is part of the show. The full plan is in [GAME_UX.md §18](GAME_UX.md): who plays what, the cue table, and the rules.

**Design rules**
- Cues are short and purposeful, and the volume is consistent.
- No sound on every interaction.
- No loud repeated countdowns.
- Every surface can be muted.
- Sound is never the only signal.

## 16. Accessibility

Accessibility is part of the system, not a final step.

**Interaction**
- Keyboard access, with visible focus everywhere.
- Semantic HTML and accessible labels.
- Live regions for the verdict, time's up and rank changes.
- Tap targets of at least 44px.

**Visual**
- AA contrast, including text on glass.
- Information never shown by colour alone.

**Motion and transparency**
- Reduced motion and reduced transparency are respected.
- No rapid flashing.

---

## 17. Consistency and decisions

**Before adding anything new, check whether an existing token or pattern already solves the problem.** That covers a colour, typeface, weight, spacing value, radius, shadow, animation, icon or component variant. Don't change the system silently. New patterns are added to this file first.

**For any major design element, answer:**
- Why does it exist, and what does it communicate?
- What hierarchy does it set?
- Why this colour, this type and this layout?
- Why is this motion necessary?

If you can't answer, reconsider. Small implementation details don't need this; major visual and interaction decisions do.

## 18. Design review checklist

Run this before calling a screen done. Check at 360px, 390px and 1600px+.

| Area | Questions |
|---|---|
| **Hierarchy** | Is the focal point obvious? Does the question dominate during play? Is everything else quieter? |
| **Typography** | Is it readable? Sentence case? Consistent sizes from the scale? Tabular figures on changing numbers? Sensible line length? |
| **Colour** | Does every colour carry its one meaning? AA contrast, including on glass? Nothing shown by colour alone? |
| **Layout** | Spacing from the scale? No jumps or reflows? No horizontal scroll at 360px? 44px targets? |
| **Components** | Consistent with section 11? No unnecessary cards or badges? One primary button? |
| **Glass** | Only on an allowed overlay? Only one at a time? Solid fallback works? |
| **Motion** | Is every motion purposeful? Does any delay input? Is reduced motion handled? |
| **Sound** | Matches GAME_UX §18? Can it be muted? |
| **Anti-slop** | Generic AI look? Gradients, shadows, glows, rounded corners, decorative shapes or icons, excessive cards? Template composition? Remove it. |

## 19. Rules for AI agents

1. Read this file, GAME_UX.md and PRODUCT.md before creating or changing UI.
2. Read the tokens in `client/src/styles.css` and the existing components before adding new ones. Reuse first.
3. Don't invent a new look for an individual screen.
4. Don't introduce:
   - random colours, spacing values or icons;
   - decorative animation;
   - unnecessary cards;
   - gradients, shadows or rounded corners.
5. Don't use glass outside section 9.
6. Don't use uppercase or condensed type, except for the data noted in section 5.2.
7. Never sacrifice:
   - hierarchy;
   - readability;
   - responsiveness;
   - accessibility;
   - performance.
8. When changing an existing screen:
   - keep its tokens and patterns;
   - flag inconsistencies you find;
   - fix them only when they're directly relevant;
   - don't redesign unrelated things.
9. When creating a new screen, work in this order: hierarchy, then layout, then typography, then components, then effects (only if needed).
10. Never silently ignore this file.

## 20. Do's and don'ts

### Do

- **Do** put new game information on a plate (white or yellow, one trailing cut), a dark strap, or (for overlays only) glass.
- **Do** keep yellow for live, you, or the primary action; green for a gain or correct answer; red for a drop, a wrong answer, or the last five seconds.
- **Do** set every changing number in tabular Archivo figures, and write everything in sentence case.
- **Do** size the big screen in em off `.stage`, and test the phone at 360px.
- **Do** dim by stepping down the grey ramp.
- **Do** use the left-to-right wipe for plates, and make motion instant under reduced motion.
- **Do** draw icons from the single 24-grid family.
- **Do** keep the product name in the `BRAND` constant only.

### Don't

- **Don't** colour-code answers or show any answer colour before the reveal.
- **Don't** add confetti or particles. The podium gets one light sweep. Cartoon motion lives only inside avatar and reaction drawings.
- **Don't** add drop shadows, glows or rounded corners. Don't use blur or transparency anywhere except the glass overlays in section 9.
- **Don't** dim with opacity.
- **Don't** use condensed type, all caps or tracked labels.
- **Don't** add a second typeface without updating this file.
- **Don't** use text glyphs or emoji as icons.

---

## 21. Not yet in the code

This file describes the target. The current build still differs in these places. Update the code, then regenerate `.impeccable/design.json`, which still describes the build as it is.

- **Typography:**
  - move everything to 100% width;
  - remove `text-transform: uppercase` and letter spacing from labels, buttons, tabs, pills, the category tab and the Live tag;
  - change the weights to the 450–800 set;
  - change verdicts and titles to sentence case.
- **Question and answer sizes:** the Big Letters Rule (section 5.2): a bigger question, 76px answer bars, a tower slice that collapses on short phones, and a length warning in the question import.
- **Spacing:** answer bars 10px → 12px, phone sections 14px → 16px, and any other values off the scale.
- **Glass:** build the glass layer and its fallback for the overlays listed in section 9.
- **Buttons:** add the loading state.
- **Category tab:** check it matches the lower third spec (`plate-ink` on `plate`, sentence case).
- **Avatars and reactions:** add them when the artwork arrives.

---

**The standard:** a strong identity, clear hierarchy, purposeful motion, excellent typography and intelligent colour, with no unnecessary decoration, no visual noise and no generic AI design.
