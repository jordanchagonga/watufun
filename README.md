# WatuFun — Live Trivia

A live "game show" trivia app. A big screen (TV or projector) shows the questions and leaderboard, players answer on their phones after scanning a QR code (no app, no account), and a host controls each step.

## Quick start

You need Node.js 20 or newer.

```bash
npm install
cp server/.env.example server/.env    # then set ADMIN_PASSWORD in server/.env
npm run dev
```

- Host panel: http://localhost:5173/host (sign in with `ADMIN_PASSWORD`; if it isn't set, development uses `admin`)
- Players: scan the QR code on the big screen, or open the site and type the code.

## Running a game

1. Go to **/host**, sign in, and click **Create new event**.
2. Click **Open big screen ↗**. Drag that tab onto the TV/projector and click **Click to start the show** (this turns on sound and full screen).
3. Players scan the QR code with their phones and enter a name.
4. On the host panel, **plan the game**: 1 to 6 rounds. For each round pick the **round type** (Quiz or Hot takes), category, difficulty (quiz only), number of questions, seconds per question and the big-screen background. Then choose how questions advance and press **Start round 1**.
5. **Automatically** (the default): each question runs until time is up or everyone has answered, the answer is revealed, and the next question starts on its own. A **hot take** waits on its reveal until you press the button, so the room can argue. You can **Pause auto-play** at any time.
   **When I press Next**: for each question press the big button (or **Space** / **→**).
6. After each round the screens show the round results and hold. Press **Start round 2** (and so on), then **Show the final results** for the podium. Round scores are saved to **High scores**. Players can join between rounds.

**Scoring.** Quiz: a right answer is worth the share of time left × 10 (10 if instant, at least 1), wrong is 0. Hot takes: the share of the room that picked the same take × 10 (70% → 7), at least 1 for answering, and no speed bonus. Ties go to more correct answers, then speed.

Phones must be on the same Wi-Fi network as the computer running the app. The big screen works out your computer's network address for the QR code automatically. If phones can't connect, allow Node.js through the Windows Firewall when Windows asks.

## Adding your own questions

Edit `server/data/questions.json` and restart the server. Each question looks like this:

```json
{
  "id": "geo-013",
  "category": "Geography",
  "difficulty": "easy",
  "question": "What is the capital of Kenya?",
  "choices": ["Mombasa", "Nairobi", "Kisumu", "Nakuru"],
  "answer": 1
}
```

- `id` must be unique.
- `difficulty` is `easy`, `medium` or `hard`.
- `choices` holds 2 to 6 different answers. Choices are shuffled every game.
- `answer` is the position of the correct choice, **counting from 0** (so `1` means the second choice, "Nairobi").
- A new `category` name appears in the host's category list automatically.

### Hot takes

A hot take is a statement with no right answer. Players pick a take, and score by how much of the room picked the same. Mark it with `"type": "hottake"`, give 2 to 4 takes, and leave out `answer` and `difficulty`:

```json
{
  "type": "hottake",
  "id": "ht-013",
  "category": "Dating",
  "question": "A boy should pay for the first date.",
  "choices": ["No, he shouldn't", "Yes, he should", "Uhhh, that's bare minimum"]
}
```

- Hot takes only appear in **Hot takes** rounds, and quiz questions never do.
- Keep them fun for mixed crowds: dating, food, money and everyday life work well. Politics, religion and tribe tend to sour a room.
- Keep takes short (under about 30 characters) so they read well on the big screen.

If something is wrong, the server won't start and tells you which question has the problem.

## Scoring

A correct answer is worth 200 points plus a speed bonus of up to 800, depending on how much time was left: answer instantly and you get close to 1,000, answer at the last second and you get 200. A wrong answer or no answer scores 0. Each phone's connection delay is measured during the game and taken off its answer time (up to 1 second), so a slow connection doesn't cost points.

## Running for real (one process)

```bash
npm run build
npm start
```

This serves everything from http://localhost:3001 (change `PORT` in `server/.env`). In this mode `ADMIN_PASSWORD` must be set.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Server + client with live reload |
| `npm test` | Server tests (scoring, game flow, question checks, high scores) |
| `npm run typecheck` | Type-check server and client |
| `npm run build` / `npm start` | Production build and server |

## Project layout

```
shared/types.ts      Types shared by server and client
server/src/          Express + Socket.IO server: game.ts (game logic and scoring), events.ts, questions.ts, highscores.ts, auth.ts
server/data/         questions.json (yours) and highscores.json (created automatically)
client/src/          React app: player/ (phones), screen/ (big screen), host/ (control panel)
```

Events are kept in memory, so restarting the server ends any running games and signs hosts out. High scores are saved to disk.
