# Game UX

How the game should feel and behave for players, hosts and the audience: the show loop, answering, the reveal, standings, avatars, reactions, sound and motion.

This file sits next to two others. Read all three before changing the game's UI or flow.

| File | Owns |
|---|---|
| [PRODUCT.md](PRODUCT.md) | Who it's for, positioning, product principles |
| [DESIGN.md](DESIGN.md) | The visual system: broadcast structure, editorial finish (colour, type, plates, glass, motion, anti-slop rules) |
| **GAME_UX.md** (this file) | Game flow, interaction, feedback, avatars, reactions, sound |

If this file and DESIGN.md disagree about how something *looks*, DESIGN.md wins. If they disagree about how the game *behaves*, this file wins. Anything that touches fairness or timing must also follow the rules in [CLAUDE.md](CLAUDE.md) and [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md).

---

## 1. What we're building

A **live, hosted game show** that people play at the same moment from anywhere. It is not a self-paced quiz. A host runs the show, everyone gets the same question at the same time, and everyone finds out the result together.

Players should leave thinking **"I want to beat them next time."**

The experience mixes:

- the tension of a TV game show;
- the clarity of a live sports broadcast (who's leading, who's moving, by how much);
- the personality of cartoon characters celebrating at the end of each round.

The core loop of answering, the reveal and the standings has to be satisfying on its own. Everything else amplifies it.

## 2. Rules that shape every screen

1. **Nobody learns the answer early.** No phone shows right or wrong until the shared reveal. Tapping an answer only locks it in. This is a fairness rule, not a style choice.
2. **One tap locks the answer in.** There is no confirm step and no changing your answer. Points depend on speed, so a second tap would cost every player time.
3. **The server owns time, score and rank.** Phones and the big screen only display what the server says.
4. **The phone is the whole show.** Everything works on a 360px phone with no big screen.
5. **Name only, always.** No accounts, no profiles, no progress carried between games. A player is their name and their avatar for this game.
6. **Celebrate at the end of the round.** Questions and reveals stay fast and focused. Avatar animations and reactions belong to the end-of-round moment.

---

## 3. The show loop

```mermaid
flowchart TD
    L[Lobby: join with name and avatar] --> R[Host starts the round]
    R --> I[Round intro]
    I --> Q[Question, same for everyone]
    Q --> T[One tap locks the answer in]
    T --> C{Time up or everyone answered}
    C --> V[Shared reveal: right or wrong, points, rank movement]
    V --> M{More questions in the round?}
    M -->|Yes, after 5 s in automatic mode| Q
    M -->|No| E[End of round: standings, round winner, avatars celebrate, reactions open]
    E --> N{More rounds?}
    N -->|Yes, host starts it| R
    N -->|No| F[Final: overall standings and podium, avatars celebrate, reactions open]
```

Within a round, questions move on automatically (or when the host presses Next, if the host chose manual mode). Between rounds, the host always starts the next one, so the end-of-round screen stays up as long as the host wants.

---

## 4. Lobby and joining

**Joining**

- Players join by QR code, link or 6-character code.
- They enter a name and pick an avatar. Both are remembered **on that phone only** for next time (stored on the device, not an account).
- If they don't pick, they get an avatar chosen from their name, so the same name always gets the same avatar.
- Avatars don't have to be unique. With 12 avatars and 80 players, repeats are certain. The name is the real identifier.

**Errors, in plain words**

- "That name is taken. Try another one."
- "We can't find that game. Check the code."
- "This game has ended."

**Waiting**

- The player sees their name and avatar in the lobby list, the number of players, and "Waiting for the host to start".
- The big screen shows the QR code, the code, and players appearing as they join.
- Avatars stay still (idle) in the lobby. There are no reactions in the lobby.

**Late joiners**

- A player who joins mid-game plays from the next question and starts at 0.
- They see one line: "You're in. You'll play from the next question."

---

## 5. Question screen (phone)

**Priority, top to bottom:**

1. The score bug: question number (Q3/10), time left, and the status.
2. Your tower slice: the player above you, you, the player below, plus one "chase" line ("+140 to catch Amina").
3. The question, with its category tab.
4. The answer bars, A to D.
5. One status line ("Tap your answer. Faster scores more.").

**The question**

- It must be readable at 360px. Long questions wrap and the text gets smaller; they never scroll sideways.
- Images and explanations are **later**. The question format doesn't support them yet.

**Answer bars**

- Bars are told apart by their letter and position. They all share one colour until the reveal.
- The question and the answers are set huge (DESIGN.md §5.2, the Big Letters Rule). Each bar is at least 76px tall, and the whole bar is the tap target.
- Question writers keep questions under about 120 characters and answers under about 40.
- During the question, the full standings are **not** available. The tower slice is enough context.

---

## 6. Answering

**What happens on a tap**

1. The bar responds within 100ms: it turns into the "picked" plate.
2. All other bars go muted and the bars become disabled. The bars stay where they are; nothing jumps.
3. The status line says "Sending…", then "Locked in. Wait for the reveal."
4. Nothing about right or wrong is shown.

**Answer bar states**

| State | When |
|---|---|
| Idle | Question open, nothing picked |
| Hover / focus | Pointer or keyboard over a bar |
| Picked | Your locked-in answer |
| Muted | Other bars after you've picked, or all bars after time's up |
| Correct | At the reveal: the right answer |
| Wrong | At the reveal: your pick, if it was wrong |
| Dim | At the reveal: the other wrong answers |

**Double taps.** The first tap counts and the rest are ignored, on the phone and on the server.

**Time's up with no answer.** The bars go muted and the status says "Time's up. Waiting for the reveal…"

---

## 7. Timer and time pressure

- The timer lives in the score bug and is always visible during a question.
- It counts down from the server's deadline. Every phone shows the same time left, adjusted for that phone's connection delay.

**Urgency is held back for the end**, so it means something:

| Time left | Behaviour |
|---|---|
| Until the last 5 seconds | Calm: white clock and a yellow track draining |
| Last 5 seconds | The clock plate and track turn red (DESIGN.md §11, score bug); the big screen's pulse builds, and remote phones tick (§18) |
| Last 3 seconds | The number pulses once per second |
| 0 | Answers close; status changes to "Time's up" |

With reduced motion, the pulse stops; the red still shows.

---

## 8. The shared reveal

Everyone sees the reveal at the same moment. It's quick (5 seconds in automatic mode) and informative. **No avatar animations and no reactions here**; those wait for the end of the round.

**The phone shows, top to bottom:**

1. **The verdict plate:** "Correct", "Wrong" or "No answer". The plate carries a tick, a cross or a dash icon as well as colour, so the verdict never relies on colour alone.
2. **The answer line:** the correct answer, with your pick if it was different.
3. **Points, split:** "+200 correct · +612 speed". This shows nothing for a wrong answer and no penalty.
4. **Your standing:** big P#, a movement chip (up 2, down 1), "of 48".
5. **Your tower slice** with the overtake animation, plus the chase line.
6. **Streak**, if you have 2 or more in a row ("3 in a row"). This is for show only; streaks don't add points.
7. **The next plate:** "Next question 4" counting down, or "Round standings" on the last question.

**Tone**

- "Wrong" is clear but never mocking. There are no sad sounds on phones and no shaking.
- "No answer" uses the same layout with gentler wording: "No answer this time."

---

## 9. Scoring

- **Points follow the clock:** a correct answer is worth the share of time left × 10, rounded up. On a 10-second question that's one point per second left (10 at once, 3 with 3 seconds left). Longer timers are scaled to 10, so every question is worth the same. A correct answer always scores at least 1; wrong or no answer scores 0.
- **"Worth X":** when the timer isn't 10 seconds, the clock shows what a right answer is worth right now, counting down.
- **Ties** (common at this scale) are broken by more correct answers, then by speed: less total time on correct answers. Only a perfect tie shares a place. Round winners follow the same rule. Faster answers score more, with each phone's connection delay taken into account (up to 1 second).
- **A wrong answer or no answer** scores 0. There is never a penalty.
- **No multipliers or streak bonuses.** They let leaders run away and make the score harder to follow.
- **Explaining the rules:** the lobby shows one line, "The faster you answer, the more you score: up to 10 a question."
- **Showing points:** the score counts up and the speed points are shown separately at the reveal.

---

## 10. Standings during the game

**During a question:** only the tower slice (above, you, below) and the chase line.

**At the reveal:** the tower slice animates overtakes, and the movement chip shows places gained or lost.

**Full standings on the phone:** these open from the reveal screen and from the end-of-round screen. They are never available during a question.

- The list shows rank, avatar (small, still), name, score and movement.
- Your row is always highlighted. If you're outside the top 10, your row is pinned at the bottom.
- With many players, show the top 10 plus your own row, not a list of 300.

**Ties** share a rank. The order within a tie is by name, so it's stable.

---

## 10b. Hot-takes rounds (decided 2026-11-26)

A round can be **Hot takes** instead of Quiz: statements with no right answer, like "A boy should pay for the first date" with takes such as "No, he shouldn't", "Yes, he should" and "Uhhh, that's bare minimum".

- **Scoring:** you score the share of the room that picked the same take as you × 10, rounded (70% → 7). Answering always scores at least 1; no answer scores 0. There's no speed bonus, and hot takes never count as correct answers, so the tie-break stays about the quiz.
- **The reveal** shows the room's split as percentages, with no green or red; the room's favourite turns to face the room. The phone shows "67%, +7, of the room went with: …".
- **It waits for the host,** even in automatic mode, because the argument afterwards is the best part.
- **Votes are anonymous:** the big screen never shows who picked what, and nothing about the split is sent before the reveal.
- **No "worth X"** on the clock, since speed doesn't score.
- **The round card** shows "With the crowd 2/3" (times your take was the most popular) and your points, instead of correct answers, streak and fastest.
- **Content:** keep it light for mixed crowds (dating, food, money, phones, everyday life). Politics, religion and tribe are out.
- Written in `questions.json` with `"type": "hottake"` and no `answer` (README, "Hot takes").

---

## 11. End of the round: the showpiece

This is where the personality lives. The host decides when to move on, so this screen can run as long as the room is having fun.

**The sequence, about 3 seconds, then it holds:**

1. The round standings tower slides in on both the phone and the big screen.
2. The round winner's avatar plays its **win** animation, with their name and score on a plate.
3. On each phone, **your** avatar plays the animation for how your round went (see section 13).
4. Reactions open, if the host has them on.

**What the phone shows:**

- "Round 2 of 4 · Science & Technology"
- The round winner
- Your round result: place, points this round, correct answers (7/10), best streak, fastest correct answer, places gained or lost during the round
- Your overall place across all rounds so far
- A button to open the full standings
- The reaction bar (if on)
- "Waiting for the host to start round 3"

**The big screen shows** the round standings, the winner's avatar celebrating, and the reactions floating up.

---

## 12. Final results and podium

The final screen follows the end-of-round pattern, with more weight.

- **Overall standings** by total points across all rounds.
- **The podium:** first, second and third, each with an avatar playing its winner, podium or champion animation, and a light sweep on first place.
- **Round winners:** one line each ("Round 1: Amina · Round 2: Joseph").

**Each phone shows:**

- Your final place and total, and how you did in each round.
- Your avatar's final animation.
- The reaction bar (if on).

**Actions on the phone** (no "play again", since the host runs the show):

- See the full standings.
- Share my result. This is an image or text with place, score and game name, and no link to other players.
- "Join the next game" when the host starts one.

---

## 13. Avatars

**Purpose.** Give each player a face and some personality, so the standings feel like a cast of characters rather than a spreadsheet.

**Style: anime, not kids' app.** (Decided 2026-11-23.)

- Think anime characters with sharp, confident linework, expressive faces and a bit of attitude, in flat colour drawn from the DESIGN.md palette. The sound design is built to match this movie feeling (section 18).
- Earlier wording said "adult cartoon"; anime replaces it. The rules below (still in lists, animated only at round end, readable at 32px) still apply.
- Not soft, rounded, pastel characters, and not baby animals.
- The characters live **inside** the broadcast frame. Plates, the tower and the score bug stay as DESIGN.md defines them. The cartoon is a layer within the broadcast look, not a replacement for it.

**The set.** 8–12 characters to start. They should be distinct at 32px (in a tower row) and still read well at full size on the podium. They must be suitable for companies, schools and churches.

**When avatars move.** Avatars are **still** during the lobby, the questions and the reveals. They animate only at the end of a round and at the final podium.

| State | Who gets it | When |
|---|---|---|
| Idle | Everyone | Lobby, questions, reveals (a still pose) |
| Win | Round winner | End of round |
| Happy | Places 2–3, and the player who climbed the most this round | End of round |
| Gutted (playful) | Everyone who lost places this round | End of round |
| Good game | Everyone else | End of round |
| Champion | Overall winner | Final podium |

That is 5 animated states per character (idle is a still pose). Extra states such as overtaken or streak can come later.

**Build.**

- SVG or sprite sheets animated with CSS. No Lottie and no 3D, which keeps them light on mid-range Android.
- Each animation lasts 0.6–1.2 seconds and plays once, then holds a final pose. Nothing loops forever.
- With reduced motion on, each state is shown as its final pose, with no movement.
- The avatar id is sent when joining and checked by the server, like the name.

**Artwork** needs an illustrator or a licensed character pack. Until it exists, use simple placeholder characters with the same states, so the flow can be tested.

---

## 14. Reactions

**Purpose.** Reactions are the social glue for an online game where players aren't in the same room.

**When reactions are open:**

- at the end of a round;
- on the final podium.

They are **never** open in the lobby, during a question, or at a question's reveal.

**The host controls them.**

- Setup has a "Reactions: On / Off" option, on by default.
- The host can switch them on or off at any time during the game.
- When they're off, the reaction bar doesn't show at all.

**The set.** 6–8 reactions drawn in the same cartoon style as the avatars, never emoji. Candidates: roar, laugh, applause, fire, crown, mind blown, "next time".

**Behaviour**

- A reaction goes to the whole room, never at a specific player. "Laugh" aimed at the player who came last is how fun turns into mocking.
- **On the phone:** the reaction appears next to your own avatar, and a quick count shows on the screen.
- **On the big screen:** reactions float up from the bottom with the sender's avatar, then fade.
- **Rate limit:** one reaction per player every 2 seconds.
- **Server load:** the server sends counts to phones in batches, about every half second, rather than every tap to every phone.

---

## 15. Big screen

The big screen is **optional**. When it's used (TV, projector or a shared video call), it is the show's main camera and carries the sound.

| Phase | Big screen shows |
|---|---|
| Lobby | QR code, join code, the player list with avatars, the player count |
| Round intro | Round number, category, number of questions |
| Question | Score bug, question, answer bars, number of answers in |
| Reveal | The correct answer, how many picked each answer, the tower with overtakes |
| End of round | Round standings, the round winner's avatar celebrating, floating reactions |
| Final | Overall standings, the podium with avatars, round winners |

---

## 16. Host

The host runs a show, not software: few decisions, and a clear next step at all times.

**Setup**

- Plan the rounds: category, difficulty, number of questions and seconds per question for each round.
- Questions advance automatically, or when the host presses Next.
- Reactions on or off.

**During the game**

- One main button that always says what happens next: "Start round 2", "Next question now", "Show final standings".
- Pause and resume automatic play.
- Reactions on or off.
- The player list with connection dots, and kicking a player.
- The current question's answer, which is visible only to the host.

**The host's view** works on a phone too. Many hosts will run the game from their phone while on a video call.

---

## 17. Connection loss and edge cases

The pilot is online over mobile data, so this is a main path, not an edge case.

| Situation | What the player sees |
|---|---|
| Connection drops | A "Reconnecting…" banner. The screen stays as it was. |
| Reconnects within the same question | Their answer, if any, is still locked in. |
| Misses a question while offline | "You missed this one" at the reveal. 0 points, and the streak resets. |
| Refreshes the page | Back in the game with their name, avatar and score. |
| Kicked by the host | "The host removed you from this game." |
| Game ends while away | The final standings on return. |
| Host disconnects | Players see "The host is reconnecting…". Automatic mode keeps running within the round. |

---

## 18. Sound

Sound is a main part of the show. The app is built first for **live events**, where the big screen's speakers carry the show.

### Who plays what

- **The big screen is the main speaker.** It plays the full, loud show cues. It has mute and volume controls, and sound is on by default.
- **The phones play quiet cues meant for that player only.** Sound is **on by default**. The phone has a mute toggle, and it vibrates on Android as well.
- **The host panel is silent by default.** It has a "Listen" switch so the host can monitor the sound. The host is usually next to the big screen, and a third speaker would double everything.

**Sound is never needed to understand the game.** Every cue has something on screen to go with it.

### In the room or remote

Setup asks **"Where are the players?"**. The answer decides what phones play:

- **In the room:** phones play only quiet cues meant for that player. The countdown and the show cues come from the big screen. A hundred phones ticking slightly out of step with the venue speakers would sound broken.
- **Remote:** phones also play the last-5-second ticks and the round and final stings, because the phone may be the only speaker. In a video-call game the call's audio runs 0.5–2 seconds behind, so the phone's own countdown is the one to trust.

### Cues

| Event | Big screen | Phone (in the room) | Phone (remote adds) | Intensity |
|---|---|---|---|---|
| Player joins | Soft tick, at most about 2 per second, with slightly varied pitch | Confirmation when *you* join | — | Low |
| Game begins | Signature intro sting | — | Intro sting | High |
| Round begins | Broadcast transition | Soft cue | — | Medium |
| Question appears | Impact or tonal cue | Soft cue | — | Medium |
| Timer running | Low, quiet pulse | — | — | Low |
| Last 5 seconds | The pulse builds | — | Ticks | Medium |
| You tap an answer | — | Lock-in click (one sound covers "submitted" too) | — | Low |
| Answers coming in | A texture that rises as more answers arrive | — | — | Low |
| Everyone answered early | "All in" cue, instead of the cut-off | — | — | Medium |
| Time expires | Cut-off | — | Cut-off | Medium |
| Reveal | Dramatic hit | Your result: a positive accent if correct; a soft low note if wrong or no answer (never a buzzer) | — | High / Medium |
| Leaderboard updates | Score transition | — | — | Low |
| Overtakes | **One** accent per reveal, however many happened | An accent only when *you* move up | — | Medium |
| Round winner | Mini victory sting, timed to the avatar's win animation | Winner: the sting. Everyone else: a soft "round over" | — | High |
| Final top three | Cinematic build-up | — | — | High |
| Overall champion | Signature victory sequence | Champion: the sting | Everyone: a short closing sting | Very high |
| Reaction | Very soft pop, at most about 4 per second | — | — | Low |

### Rules

- **Short cues.** Most last under 1 second. Only the intro, the top-three build-up and the champion sequence are longer.
- **No overlapping cues.** If two cues fall on the same moment, the more important one plays (for example, the reveal hit wins over the overtake accent).
- **Phones play quieter than the big screen.** Phone cues are mixed about 10–12 dB lower.
- **Respect the device.** iPhones on silent mode usually play no web sound, and iPhone browsers can't vibrate, so the screen alone has to carry the moment.
- **Unlocking sound.** Browsers allow sound only after a tap. On phones the "Join" tap unlocks it. On the big screen, the "Start sound" button in the lobby unlocks it.
- **Music beds** (lobby music, an end-of-round loop) are later work. They will get their own volume control, separate from the effects.

### Sound identity (decided 2026-11-23)

**Cinematic, like an anime or movie soundtrack.** (East African instruments were tried and dropped, 2026-11-23.)

- **Melody and rewards:** bells (celesta-like), modern synth plucks and string swells.
- **The big moments:** big drum hits, sub-bass drops, risers, snare rolls, struck metal, brass stabs and hall reverb.
- **One key:** everything tonal is in D. Rewards use D major pentatonic; tension and "wrong" use darker D minor colours. That's what makes the set feel like one show.
- **Gentle where it's personal:** "wrong" stays soft and dark on the phone; the cinematic weight belongs to the big screen.
- **Mono**, because venue speakers are often mono and phones have one speaker. Space comes from reverb.

### How sounds are made

- **Every sound is designed in code** by `tools/sound/generate.py` (Python with NumPy and SciPy, plus ffmpeg): synthesised instruments, layering, saturation, reverb, loudness matching and a 3 dB limit on how much any attack is squashed. Noise is seeded, so each file can be rebuilt exactly. Freesound (CC0 only) can add raw layers where synthesis falls short.
- The script writes several versions of each cue with a picture and measurements of each; the host listens and picks. Only the picked MP3s ship, in `client/public/sounds/`. The script itself never ships.
- **Tiny repeated sounds** (ticks, the lock-in click) are files too, a few KB each, so phones do no synthesis work during play.
- **The shipped set (2026-11-23):** 20 cues in `client/public/sounds/`, built by `tools/sound/build_final.py` from the host's picks: code-made designs, Freesound recordings (`tools/sound/freesound.py`, safe licences only), or both layered with their hits lined up. `tools/sound/sounds.json` lists every source, creator and licence. CC-BY sounds are credited on the `/credits` page (linked from the join page).
- **Where they play:** the big screen plays the show (intro, question, ticks over a heartbeat, time's up or all in, reveal, standings, build-up, card turns, victory). Phones play only their own cues at about -9 dB: lock-in click, correct or wrong, an overtake accent, and the final result (victory, a reward for the top three, or a dignified "game over"). The host panel stays silent; the "Listen" switch and the "Where are the players?" setting are still to come.
- **Audio files:**
  - format: AAC (`.m4a`) or MP3, mono, 64–96 kbps;
  - phone cues are under 30KB each, and big-screen stings under 120KB each.
- **Loading:** files load and decode while players wait in the lobby, so the first cue never lags.

---

## 19. Motion

DESIGN.md defines the broadcast motion: plates wipe in, rows slide on overtakes, scores count up, and the podium gets one light sweep.

This file adds one rule: **cartoon motion belongs to the avatars and reactions only.** Bounces and squash-and-stretch are allowed inside an avatar or reaction drawing. They never appear on plates, bars, the tower or the score bug.

| Interaction | Duration |
|---|---|
| Bar press | 100–150ms |
| Picked state | 150–250ms |
| Score count-up | 400–700ms |
| Overtake slide | 600–700ms |
| End-of-round sequence | About 3 seconds, then it holds |
| Avatar animation | 0.6–1.2 seconds, plays once |
| Reaction float | About 1.5 seconds |

Nothing blocks input. With reduced motion on, plates appear without a wipe, rows jump to their new place, and avatars show their final pose.

---

## 20. Accessibility

- At least 44px tap targets, no horizontal scrolling at 360px, and full keyboard use on host and player screens with visible focus.
- Right and wrong are never shown by colour alone: there is always an icon and a word.
- Text meets WCAG AA contrast.
- Reduced motion is respected in CSS and JavaScript animations.
- Sound and vibration are always extra, never the only signal.
- The verdict, time's up and rank changes are announced to screen readers through live regions.
- Avatars have their character name as alt text. Reactions have labels.

---

## 21. Performance

- **First load:** the join page loads fast on mid-range Android over mobile data.
- **Avatar artwork** loads after joining, while the player waits in the lobby, never before they can type their name.
- **During the game:** the server sends small state updates. The phone works out events (score went up, overtake, round ended) by comparing the previous state with the new one. Reactions are the only new kind of message.
- **Long lists:** the phone never renders more than about 12 standings rows. The big screen shows the top 10.
- **Animations:** only transform and opacity are animated (plus mask for the wipes), so they stay smooth.

### Budget

Today's first load is about 210KB compressed: the app code is about 112KB, the styles 7KB and the font about 90KB. After the move to Cloudflare, the Socket.IO library goes away, which saves about 40KB.

| What | Limit | When it loads |
|---|---|---|
| Join page (code, styles, font) | 250KB compressed | Before the player can type a name |
| Avatar artwork, all characters | 250KB total; each character under 25KB | After joining, during the lobby |
| Reaction artwork | 40KB total | After joining, during the lobby |
| Audio files, phone | 150KB total | After joining, during the lobby |
| Audio files, big screen | 800KB total | When the big screen opens |

**Rules for the budget**

- Everything in this table is a static file served from Cloudflare's cache and cached by the browser, so returning players download nothing. None of it travels over the live game connection.
- The live connection only gains an avatar number at join and batched reaction counts.
- **On the phone:** at most 6 avatars are visible at once (your tower slice and the podium), and avatars only animate at the end of a round. On-screen reactions are capped at 20 floating at once.
- Sound and animation never delay the answer tap or the reveal. They react to what the server already said.

### Artwork delivery spec (for the illustrator)

**The full, exact spec is [docs/AVATAR_SPEC.md](docs/AVATAR_SPEC.md)**, with a starter file at `reference/avatar-template.svg`. The summary below is kept for context.

- **Format:** layered SVG per character, with the head, body, arms, eyes and mouth as separate named groups. The app animates the poses, so the illustrator draws each character once in a neutral pose, plus any face or arm swaps the states need.
- **Detail:** flat colour and no embedded bitmaps, with paths simplified before delivery.
- **Size:** it must read at 32px and at 400px.
- **Licence:** the files must be cleared for use in a commercial app.

---

## 22. Measuring the pilot

These measures need no accounts and no tracking across games.

| Measure | What it tells us |
|---|---|
| Players joined vs players who finished | Drop-off |
| Answers per question vs players connected | Friction or confusion |
| Disconnects and reconnects per game | Network pain |
| Reactions per round end (when on) | Whether the social moment works |
| An optional "Play again next time?" tap on the final screen | Rematch intent |
| Host feedback after the game | Whether the show was easy to run |

Results are saved at game end, never during play.

---

## 23. Scope

**For the pilot**

- The hosted loop with the shared reveal and one-tap answers.
- Rounds with round winners, and the overall winner.
- The tower slice, overtakes, full standings, the podium.
- Split points at the reveal, and streaks for show.
- Round results stats.
- Reconnection.
- The host reactions switch can come with reactions.

**Next, once the artwork is ready**

- Avatars: pick at join, still in lists, animated at the end of a round and on the podium.
- Reactions at the end of a round and on the podium.
- The full sound plan (§18), including the "Where are the players?" setting.
- Timer urgency.

**Later**

- Question images and explanations.
- Extra avatar states.
- The audio identity.
- Sponsor slots.
- A name word filter.

**Out (decided)**

- Instant right or wrong on tap.
- A confirm step.
- XP, levels, achievements, daily or seasonal streaks, daily challenges and seasonal rankings.
- Accounts.
- Streak multipliers.
- Reactions aimed at a player.
- Reactions or avatar animations during questions or reveals.
- Emoji.

---

## 24. Decisions log

| # | Decision | Why |
|---|---|---|
| 1 | No right or wrong until the shared reveal | Instant feedback leaks the answer to anyone nearby or in a group chat |
| 2 | One tap locks in; no confirm, no changes | Points depend on speed; a second tap costs everyone time |
| 3 | No progression system | Name only, no accounts; progression needs identity across games |
| 4 | Avatars in, anime style (was adult cartoon), inside the broadcast frame | Personality without looking like a kids' app |
| 5 | The avatar goes with the name on the device; there's a fallback chosen from the name | No accounts, but people still recognise each other |
| 6 | Avatar animations and reactions only at the end of a round and the final | Keeps questions and reveals fast; makes the round end the big moment |
| 7 | The host switches reactions on or off | Corporate and school hosts need control |
| 8 | Reactions go to the room, never at a player | Stops mocking |
| 9 | Sound on by default everywhere except the host panel; the big screen is the main speaker | The app is built for live events, and sound is part of the show |
| 10 | No streak multipliers | Keeps scores understandable and the chase alive |
| 11 | "Where are the players?" (in the room or remote) decides what phones play | A hundred phones ticking out of step with the venue speakers sounds broken |
| 12 | The owner provides the avatar artwork as layered SVG | Original characters; one drawing per character, animated in code |

---

## 25. Do and avoid

**Do**

- Put the question first.
- Make the tap feel instant.
- Show exactly how points were earned.
- Make the gap to the next player vivid.
- Save the celebration for the end of the round.
- Keep the host's next step obvious.
- Design for a 360px phone on mobile data first.

**Avoid**

- Anything that hints at the answer before the reveal.
- Leaderboards that crowd the question.
- Long transitions between questions.
- Cartoon motion on plates, bars or the tower.
- Confetti and particles.
- Emoji.
- Sounds that nag.
- Features that only make sense with accounts.

## 26. Keeping this current

Update this file when testing shows something works or doesn't. Add a row to the decisions log for every change of direction. Don't add features because other games have them; add them because they make a live game better for the people playing it.
