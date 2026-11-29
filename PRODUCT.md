# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Mobile web for players (no app install), a browser tab for the host panel, and a browser tab on a TV, projector or shared video call for the big screen.

## Users

- **Players (the majority):** young adults 18–35, working professionals and students. They join from their own phone by QR code, link or 6-character code, with a name only and no account. They play from anywhere: at a venue, at home or at work. The phone is often their whole view of the game.
- **Hosts:** the people who run a game. In priority order these are all wanted:
  - companies and brands (team events, sponsored quizzes for customers);
  - bars, lounges and venues (quiz nights);
  - schools, churches and community groups;
  - the product owner running their own public live shows.

  Hosts plan rounds, start each round, and talk to players, often over a video call while the game runs.
- **Audience at the big screen:** people watching a TV, a projector or a shared screen on a video call. They follow the question, the reveal, the standings and the winners.

## Product Purpose

A live game show that a group plays at the same moment from anywhere. Every phone gets the same question at the same time, with the same timer and rules. A game is a set of rounds:
- each round has a winner;
- an overall winner is decided by total points across all rounds.

Success means:
- players leave saying **"I want to beat them next time"**;
- hosts can run a polished show with almost no effort;
- results are fair, with no answer leaks and no late answers, and with each phone's connection delay taken into account.

## Positioning

- **Live shows, played anywhere.** A real, scheduled show with a host, which everyone plays at the same moment from wherever they are. It is not self-paced homework-style quizzing.
- **Local and relevant.** Hosts bring their own questions, so content, humour and culture fit their audience rather than being generic or translated.
- **Prizes and sponsors.** Built to carry sponsored rounds and shows with real prizes.

## Operating Context

- **Market:** anywhere, in English. Swahili is planned later, so strings stay easy to extract.
- **Players' conditions vary widely:**
  - mid-range Android phones and iPhones;
  - mobile data or Wi-Fi of any quality;
  - often playing while also watching a video call or a TV.
- **A typical game:**
  1. The host shares the join link or QR code (WhatsApp, social media, a poster or the big screen).
  2. Players join and wait in a lobby.
  3. Questions run automatically within a round, and each phone shows right or wrong, the correct answer, points and rank.
  4. After each round, the round standings and round winner appear.
  5. The host starts the next round.
  6. At the end come the overall standings and the podium.
- **The big screen is optional.** The phone must carry the whole game on its own.
- **Sound** is part of the show. The big screen is the main speaker. Phones play quiet cues for that player only, with sound on by default, and add more cues when players are remote. See GAME_UX.md §18.

## Capabilities and Constraints

- **Three surfaces:**
  - player phone (`/join`);
  - big screen (`/screen/:code`);
  - host panel (`/host`).

  Also a public high scores page.
- **Server is authoritative.** The answer is never sent to players or the big screen before the reveal. Scoring follows the clock: a correct answer scores the share of time left × 10, rounded up (at least 1, at most 10). Players join with one name, up to 12 characters. Latency is compensated up to 1 s.
- **Game format** (see docs/SYSTEM_DESIGN.md §4):
  - rounds are planned up front;
  - automatic or manual question flow within a round;
  - the host starts each round;
  - overall winner by total points;
  - no repeated questions in a game;
  - late joiners play from the next question.
- **Players are identified by name only, always.** There are no player accounts or profiles. Rivalry lives within a game and an event; nothing tracks a player across games beyond the public high scores board.
- **Hosting:** Cloudflare (Workers + Durable Objects + D1) from the first pilot.
- **Name:** WatuFun. The logo is three dots over a smile, in green and black (see `reference/`).

**Open decisions:**
- the real brand name and identity;
- how sponsors and prizes appear in a show;
- whether the high scores board needs to change given name-only identity.

## Brand Commitments

- **Voice:** short, warm and plain ("That name is taken. Try another one."). No jargon. Friendly to non-technical players.
- **Name:** WatuFun. Keep it in the `BRAND` constant only.
- **Imitation:** don't imitate TangoConnect's or any other product's branding.

## Evidence on Hand

- 36 sample questions in `server/data/questions.json` (Geography, Science, Sports). These are placeholders; the owner is writing the real ones.
- No pilot has been run yet.
- There are no testimonials, customers, sponsors, player counts or press. Don't invent any.

## Product Principles

1. **Fair first.** Nobody can see the answer early, answer late or gain from a faster connection. Trust in the scoreboard is the product.
2. **The phone is the whole show.** Everything a player needs works on a 360px phone without the big screen.
3. **Rivalry drives return.** Make standing, gaps to the next player and winners vivid, so losing makes people want a rematch.
4. **Zero friction to play.** A name and a tap. No install, no account, no waiting on slow networks.
5. **The host runs a show, not software.** Few decisions during play, with clear next steps.

## Accessibility & Inclusion

- **Phone layouts:**
  - work at 360px wide;
  - tap targets of at least 44px;
  - no horizontal scrolling;
  - responsive from phone to tablet to desktop.
- **Motion and sound:**
  - respect `prefers-reduced-motion`;
  - sound sits behind a mute toggle;
  - vibration is supplementary, never the only signal.
- **Colour:**
  - answer choices are told apart by letter and position as well as colour;
  - text contrast meets WCAG AA. Answer bars share one colour until the reveal, so the letter is the only identifier before then.
- **Performance:**
  - light on data and fast on mid-range Android;
  - no large downloads before playing.
