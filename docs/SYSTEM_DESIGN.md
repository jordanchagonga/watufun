# System Design: Live Trivia on Cloudflare

> **Status:** proposed target architecture. The code today is a Node.js + Express + Socket.IO server (`server/`) and a React client (`client/`). This document describes where it moves for launch on Cloudflare and how it grows from there.
> **Product name:** WatuFun.

## 1. Goals

| Goal | What it means in practice |
| --- | --- |
| **Launch fast** | Ship the smallest version that can run a real paid event. Reuse the existing game engine instead of rewriting it. |
| **Speed** | A tap on a phone is acknowledged within about 100 ms plus network time. The reveal reaches every phone at the same moment. |
| **Accuracy** | One authoritative clock and one ordered stream of events per game. No double answers, no answers after time is up, and the answer never leaks before the reveal. Phone delay is measured and taken off answer times, so a slow connection doesn't cost points. |
| **Long-term** | Each piece can grow on its own: more players per game, more games at once, accounts, question packs, media, new round types. Doing this doesn't mean rebuilding the core. |
| **Low running cost** | Pay almost nothing when idle and scale with use. No servers to maintain. |

## 2. Do we need a database?

**Yes, but only for things that must last.** There are two kinds of data, and they belong in different places:

| Data | Lifetime | Where it lives | Why |
| --- | --- | --- | --- |
| **Live game state** (players, current question, answers, timer, scores) | Minutes to hours | **Durable Object**: one per event, state in memory plus its built-in SQLite storage | Every game action goes through a single place in order, so there are no race conditions. The game is never slowed by a remote database. State survives the object restarting or going to sleep. |
| **Permanent records** (questions, finished games, results, high scores, and later hosts and organizations) | Forever | **D1** (Cloudflare's SQLite database) | Real queries, indexes, backups, and an editor UI later. |
| **Media** (question images and audio, later) | Forever | **R2** (file storage) | Cheap, served from the edge. |
| **Metrics** (games played, players, latency) | Rolling | **Workers Analytics Engine** | Counters and charts without filling D1 with logs. |

**The rule:** nothing on the live path (join, answer, reveal) waits on D1. D1 is read once when a game starts, to load the questions, and written once when it ends, to save the results.

## 3. Architecture

```
 Phones (players)     Big screen (TV)     Host panel (laptop)
        │                    │                    │
        └──── HTTPS + WebSocket over Cloudflare's network ────┘
                             │
                 ┌───────────▼────────────┐
                 │   Worker (entry point) │  • serves the React app (static assets)
                 │                        │  • /api/*  login, categories, high scores
                 │                        │  • /ws/:code  hands the socket to the room
                 └───────────┬────────────┘
                             │ idFromName(code)
                 ┌───────────▼────────────┐
                 │  EventRoom             │  one Durable Object per event code
                 │  (Durable Object)      │  • holds every socket for that event
                 │                        │  • runs the game engine (game.ts)
                 │  SQLite storage ◄──────┤  • saves state after every change
                 │  Alarm = question timer│  • alarm closes each question on time
                 └───────────┬────────────┘
                             │ start of game: load questions
                             │ end of game: save results
                 ┌───────────▼────────────┐
                 │  D1 database           │  questions, games, results, (hosts, orgs)
                 └────────────────────────┘
```

### Why Durable Objects suit this app

- **One object per event, located near the event.** A Durable Object is created close to where it's first used, which is usually the host's laptop in the venue. Durable Objects only run in some Cloudflare locations, so an event in Tanzania may be hosted in a nearby region such as South Africa or Europe. **Measure the actual latency during the pilot.** A `locationHint` can be set if needed.
- **Single-threaded means accurate.** Messages to an object are handled one at a time. Two answers can never both be "first", and an answer can't land after the question is locked.
- **WebSockets with hibernation.** When nothing is happening, for example while the host talks between questions, the object can sleep while every phone stays connected. That keeps costs down. Game state is saved to the object's own storage, so nothing is lost when it wakes.
- **Alarms as the timer.** Each question's deadline is a Durable Object alarm, which fires even if the object was asleep.
- **Independent rooms.** Ten events at once means ten separate objects. One busy event can't slow down another.

### Messages between phones and the room

The app moves from Socket.IO to **plain WebSockets carrying JSON messages**, because Socket.IO doesn't run on Workers. The message contract stays in `shared/types.ts`, so the client and server stay in sync.

- Client to room: `{ id, type: "answer", choice }`. The `id` lets the room reply with an acknowledgement (`{ re: id, ok, error? }`).
- Room to client: `{ type: "player:state", view }`, `{ type: "event:state", view }`, `{ type: "ping" }` and so on. These match the existing event names.
- Options: Cloudflare's **PartyServer** and **partysocket** libraries handle hibernation and automatic reconnects with little code. A small custom wrapper also works. **Recommendation:** try PartyServer first. If it gets in the way, write the roughly 150 lines needed by hand.

### Clock and timing (accuracy)

- The room is the only clock. A question starts when the room says so, and phones show a countdown from the `remainingMs` the room sends.
- **Workers gotcha:** inside a Worker or Durable Object, `Date.now()` only moves forward after I/O, such as an incoming message. Each incoming WebSocket message is a new event, so reading the time when a message arrives is accurate. Never time anything by busy-waiting.
- The room measures each phone's round-trip delay with periodic pings. It subtracts that delay, capped at 1 second, from the measured answer time. The room accepts answers for up to 1 second past the visible deadline, so a laggy phone isn't cut off.
- Scoring is in `game.ts`: a correct answer scores the share of time left × 10, rounded up, at least 1 (one point per second on a 10-second question; longer timers scaled to 10).

### Speed: keeping messages small

- **On a phase change** (question, reveal, leaderboard, podium), every phone gets its own view.
- **On each answer**, only the answering phone (its acknowledgement) and the host and big screen (the "12/40 answered" count) get updates. Other phones don't need to know. This change takes the cost of each answer from growing with the square of the crowd to roughly constant.
- For very large rooms, "answered" count updates can be batched to about 4 per second.

### Security

- **Hosts (launch):** one admin password stored as a Worker secret (`wrangler secret put ADMIN_PASSWORD`). Login returns a **signed token** (HMAC with a second secret), so no server memory is needed to check it.
- **Hosts (later):** Cloudflare Access in front of `/host` (free for small teams), or real host accounts with email login links.
- **Players:** no account. The room issues a random rejoin key, stored on the phone, so a refresh puts the player back in their game.
- **Answers never leave the room before the reveal.** This rule is already covered by tests and must stay that way.
- Every incoming message is validated, using the same rules `game.ts` uses today. Cloudflare rate-limiting rules protect `/api/login` and join.
- Later: a name filter for offensive player names.

## 4. Game format: rounds and an overall winner

Decided 2026-11-22. A **game** is a set of **rounds** that the host plans before starting:

```
Game: "Friday Quiz Night"
├── Round 1: Science & Technology, 10 questions, 15 s  → round standings → round winner
├── Round 2: Geography, 10 questions, 15 s             → round standings → round winner
└── Round 3: Sports, 10 questions, 15 s                → round standings → round winner
End of game → overall standings → overall winner + podium
```

- **The host plans all rounds first:** topic, difficulty, number of questions and seconds per round. Players see "Round 2 of 3".
- **Within a round**, questions run automatically (or manually, per the host's setting) exactly as they do today.
- **After each round**, the big screen and every phone show the round standings, the **round winner** and the running overall total. **The host presses "Start Round N"** to continue, which leaves time to talk on a video call or take a break.
- **The overall winner is decided by total points across all rounds.** Ties are broken by more correct answers, then by speed (less total time on correct answers); only a perfect tie shares a place. Round winners use the same rule (decided 2026-11-23).
- **A question is never used twice in one game.**
- **People who join late** play from the next question. Their overall total counts only the rounds they played.
- **The live path stays the same:** all standings and winners are computed in the EventRoom Durable Object. D1 is written only after each round and at the end of the game, so it can never slow down or change a leaderboard.

## 5. Data model (D1)

Launch needs four tables. High scores aren't stored separately; they're queried from `round_results`.

```sql
CREATE TABLE questions (
  id          TEXT PRIMARY KEY,
  pack_id     TEXT NOT NULL DEFAULT 'core',   -- question packs come later; ready from day one
  category    TEXT NOT NULL,
  difficulty  TEXT NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
  question    TEXT NOT NULL,
  choices     TEXT NOT NULL,                  -- JSON array of 2–6 strings
  answer      INTEGER NOT NULL,               -- index into choices
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_questions_pick ON questions (active, category, difficulty);

CREATE TABLE games (                         -- one full game: several rounds
  id            TEXT PRIMARY KEY,
  event_code    TEXT NOT NULL,
  title         TEXT,
  round_count   INTEGER NOT NULL,
  player_count  INTEGER NOT NULL,
  started_at    TEXT NOT NULL,
  ended_at      TEXT                          -- NULL until the game finishes
);

CREATE TABLE rounds (
  game_id        TEXT NOT NULL REFERENCES games(id),
  round_no       INTEGER NOT NULL,             -- 1, 2, 3…
  category       TEXT NOT NULL,                -- 'any' or a category name
  difficulty     TEXT NOT NULL,                -- 'any' or easy/medium/hard
  question_count INTEGER NOT NULL,
  seconds        INTEGER NOT NULL,
  ended_at       TEXT NOT NULL,
  PRIMARY KEY (game_id, round_no)
);

CREATE TABLE round_results (                 -- written when each round ends
  game_id       TEXT NOT NULL,
  round_no      INTEGER NOT NULL,
  player_name   TEXT NOT NULL,
  score         INTEGER NOT NULL,
  rank          INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  PRIMARY KEY (game_id, round_no, player_name),
  FOREIGN KEY (game_id, round_no) REFERENCES rounds(game_id, round_no)
);
CREATE INDEX idx_round_results_score ON round_results (score DESC);

CREATE TABLE game_results (                  -- overall totals, written when the game ends
  game_id       TEXT NOT NULL REFERENCES games(id),
  player_name   TEXT NOT NULL,
  total_score   INTEGER NOT NULL,
  rank          INTEGER NOT NULL,
  rounds_won    INTEGER NOT NULL,
  PRIMARY KEY (game_id, player_name)
);
```

Results are saved after **every round**, not only at the end, so a game cut short still keeps the rounds it played.

High scores for one topic board (best single-round scores):

```sql
SELECT r.player_name, r.score, rd.ended_at
FROM round_results r JOIN rounds rd ON rd.game_id = r.game_id AND rd.round_no = r.round_no
WHERE rd.category = ?1 AND rd.difficulty = ?2 AND r.score > 0
ORDER BY r.score DESC LIMIT 10;
```

Tables added later: `hosts`, `orgs`, `packs`, `org_members`, `media`, `scheduled_events`. Each is added through a numbered migration file and never by editing an old one.

## 6. Repository layout (target)

```
shared/            types.ts (message contract and game types), shared validation
worker/
  src/index.ts     Worker: routing, static assets, /api, WebSocket upgrade
  src/room.ts      EventRoom Durable Object: sockets, persistence, alarms, broadcast
  src/game.ts      game engine, moved from server/ (unchanged logic; clock injected)
  src/questions.ts validation and picking, moved from server/
  src/db.ts        D1 queries
  src/auth.ts      signed host tokens
  migrations/      0001_init.sql, 0002_..., applied with wrangler
  test/            Vitest with Cloudflare's Workers test pool
  wrangler.jsonc   bindings: ROOMS (Durable Object), DB (D1), ASSETS, secrets
client/            React app (unchanged apart from the socket layer)
scripts/
  seed-questions.ts  load questions.json into D1 (local or remote)
  load-test.ts       simulate N phones against a deployed environment
docs/              this document and later decision records
```

The game engine in `server/src/game.ts` is already pure, with its clock and timers injected. Most of the move is therefore **wiring, not rewriting**. The `Clock` interface becomes "Durable Object time + alarms". `server/` is deleted once the Worker version matches it.

## 7. Environments and deployment

| Environment | How it runs | Data |
| --- | --- | --- |
| **Local** | `wrangler dev`, which simulates Workers, Durable Objects and D1 on your machine | Local D1 seeded from `questions.json` |
| **Staging** | `staging.<domain>`, deployed automatically from the `main` branch | Separate D1 database |
| **Production** | `<domain>`, deployed by a manual approval step | Production D1, with Time Travel backups enabled |

- **CI** (GitHub Actions): typecheck, unit tests, then `wrangler deploy` to staging; production deploys need approval.
- **Never deploy during a live event.** A deploy restarts the Durable Objects. Phones reconnect and recover automatically, but it shows as a brief "Reconnecting…".
- Database changes go through `wrangler d1 migrations apply`, on staging first.

## 8. Reliability

| What fails | What happens |
| --- | --- |
| A phone loses signal | It reconnects automatically with its rejoin key. Score and answer are kept. |
| The big screen or host tab refreshes | It reattaches to the room and gets the full current state. |
| The room restarts (deploy, rare platform event) | State is reloaded from Durable Object storage and clients reconnect. A running question keeps its original deadline, because the alarm is stored. |
| D1 is slow or briefly unavailable at game end | Results are kept in Durable Object storage and retried, so the game itself is unaffected. |
| An event is abandoned | An idle alarm closes it after 2 hours and clears its storage. |

## 9. Monitoring

- **Workers Logs** for errors and `wrangler tail` for live debugging during events.
- **Analytics Engine** events: `game_started`, `game_finished`, `players`, `answer_latency_ms`, `reconnects`. These feed a simple usage dashboard later.
- Alert on error spikes. Sentry (or similar) is optional in phase 2.

## 10. Capacity and growth

| Stage | Players per game | What it takes |
| --- | --- | --- |
| **Launch** | Up to **200** (current cap) | The architecture above plus the per-answer message change. Load-test 200 simulated phones before the first paid event. |
| **Grow** | 500–1,000 | Batch "answered" updates, keep each phone's view small, load-test again, raise the cap. |
| **Big events** | 1,000+ | Split connections across several "relay" objects that the main room broadcasts to. Build this only when a customer needs it. |

There's no limit on **games at once**, because each event is its own object.

**Cost:** Cloudflare has a free tier, and the Workers Paid plan (about $5/month at the time of writing) raises the limits for Durable Objects and D1. A weekly quiz night with around 100 players should cost very little beyond that base. **Check Cloudflare's current pricing page** before launch, and keep an eye on usage in the dashboard.

## 11. Roadmap

Each phase ships on its own. Start small, then add.

### Phase 1: Launch (target: about 1–2 weeks of work)
- [ ] Move the server to Worker + EventRoom Durable Object + D1 (sections 3–5)
- [x] Multi-round games: plan rounds, round winners, overall winner by total points (section 4). Built 2026-11-23 in the pure engine (`server/src/game.ts`, tests in `server/tests/rounds.test.ts`), so it moves into the Durable Object unchanged. Players can join between rounds; joining mid-round is still to do.
- [ ] No repeated questions within a game; late joiners play from the next question
- [ ] Question import from a spreadsheet (CSV) with errors per row; CSV download of round and game results
- [ ] QR code and "Download QR image" on the host panel for sharing online; limit host login attempts
- [ ] Replace Socket.IO with WebSockets in the client (reconnect, acknowledgements, ping)
- [ ] Send only small updates per answer (section 3, "Speed")
- [ ] Signed host tokens, with the password as a Worker secret
- [ ] Seed script: `questions.json` → D1
- [ ] Save results to D1 after each round and at game end; read high scores from D1
- [ ] Staging + production environments, CI, custom domain
- [ ] Load test: 200 simulated phones on staging
- [ ] Pilot: one real event, measuring latency and reconnects from phones in the venue
- [ ] Settle the final brand name and finish DESIGN.md

### Phase 2: Run events confidently
- [ ] Question editor in the host panel (add, edit, deactivate, import CSV)
- [ ] Question packs (choose a pack per game)
- [ ] Game history and CSV export of results ("team-by-team results" for corporate clients)
- [ ] Host accounts, or Cloudflare Access for the host panel
- [ ] Offensive-name filter; ban a name in an event
- [ ] Usage dashboard and error alerts

### Phase 3: Grow the game
- [ ] Buzzer rounds (fastest phone wins the right to answer aloud; host marks it right or wrong)
- [ ] Teams (join a team; leaderboard shows team totals)
- [ ] Swahili / English switch for player and big-screen text
- [ ] Image and audio questions (R2)
- [ ] Per-client branding on the big screen (logo, accent color)
- [ ] Scheduled events with a run sheet planned in advance

### Phase 4: Scale and business
- [ ] Organizations (multiple hosts, private question packs)
- [ ] Billing and plans
- [ ] Large-event mode (1,000+ players, section 10)

## 12. Decisions log

| # | Decision | Why |
| --- | --- | --- |
| 1 | Cloudflare Workers + Durable Objects instead of a Node server | One ordered, authoritative room per event; global edge; no servers to run; cheap when idle |
| 2 | D1 only for permanent data, never on the live path | Speed and resilience during play |
| 3 | Plain WebSockets instead of Socket.IO | Socket.IO doesn't run on Workers; plain WebSockets are lighter and support hibernation |
| 4 | High scores derived from `game_results` | One source of truth; new leaderboards (weekly, per client) are just new queries |
| 5 | Keep the game engine pure with an injected clock | Testable without a network, and portable between runtimes |
| 6 | Players join from anywhere; the pilot runs on Cloudflare directly (no laptop + tunnel step) | Remote, same-time play is the core of the product |
| 7 | A game = rounds planned up front; round winners; overall winner by total points; host starts each round | Consistent players are rewarded; the host controls pacing between rounds |
