# CLAUDE.md

Live "game show" trivia: a big screen shows questions, players answer on their phones (QR join, no account), and a host controls every step. The product is called **WatuFun**. The name lives in the `BRAND` constant in `client/src/components/common.tsx`, and the logo (three dots over a smile, green `#20CB6B` on black `#0B0B0D`) is the `BrandMark` component; the source artwork is in `reference/`.

## Where things stand

- **Today:** Node + Express + Socket.IO server in `server/`, React + Vite client in `client/`, shared types in `shared/types.ts`. Works end to end locally.
- **Next (Phase 1):** move to Cloudflare Workers + one Durable Object per event + D1. **Read [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) before any server or architecture change**; it is the source of truth for the target design and the roadmap.
- **Design:** the visual world is "Broadcast structure, editorial finish" (broadcast plates, score bug and timing tower; sentence case, normal-width Archivo, glass only for overlays). [PRODUCT.md](PRODUCT.md) holds who it's for and the UX principles; [DESIGN.md](DESIGN.md) holds the visual system; [GAME_UX.md](GAME_UX.md) holds game flow, feedback, avatars, reactions and sound. Read all three before any UI change, and ask before adding new visual patterns.

## Commands

```bash
npm install
npm run dev         # server :3001 + client :5173 (Vite proxies /api and /socket.io)
npm test            # Vitest, server game logic
npm run typecheck   # server + client
npm run build       # client production build
npm start           # production server; requires ADMIN_PASSWORD
```

Dev host password is `admin` unless `server/.env` sets `ADMIN_PASSWORD`.

## Layout

```
shared/types.ts          message contract + game types (type-only, no runtime code)
server/src/game.ts       game engine: phases, scoring, latency compensation (pure, clock injected)
server/src/events.ts     event registry, 6-char codes
server/src/questions.ts  question validation (zod), picking, shuffling
server/src/index.ts      HTTP + Socket.IO wiring only
server/data/questions.json   question bank (to move into D1)
client/src/player/       phone view
client/src/screen/       big-screen view
client/src/host/         host login, dashboard, control panel
client/src/components/   shared UI (tiles, timer, leaderboard)
```

## Rules that must not break

1. **The answer never leaves the server before the reveal.** Players and the big screen get no `answer`/`correctIndex` while a question is live; only the host view has `hostAnswer`. Tests cover this; keep them passing and extend them for new round types.
2. **The server owns time and state.** Clients only display. Phase changes happen only through host actions or the question timer. Never trust a client timestamp.
3. **Keep the engine pure.** `game.ts` takes a `Clock` and has no network, file or framework imports. New game rules go there, with unit tests that use the fake clock.
4. **Nothing on the live path waits on the database** (join, answer, reveal). Load questions at game start; write results at game end.
5. **Validate everything that comes in** at the boundary (zod / `validateSettings` / `cleanName`). Throw `GameError` for user-facing messages; anything else is logged and shown as "Something went wrong."
6. **Changes to the message contract go through `shared/types.ts`** so client and server stay in sync.

## Conventions

- TypeScript strict everywhere. Imports use explicit `.ts` extensions.
- Add a dependency only with a clear reason; prefer the platform (Web Audio, CSS animations, Web Crypto).
- Client styling: plain CSS in `client/src/styles.css` with its custom properties (`--ground`, `--plate`, `--signal`, `--gain`, `--drop`, …). No Tailwind or CSS-in-JS. Icons come from `client/src/components/icons.tsx` (no emoji or Unicode symbols as icons). Fonts are self-hosted (Archivo variable via `@fontsource-variable/archivo`).
- Big-screen sizes use `em` off the `.stage` font size, which scales with the viewport. Every page (player, host panel, high scores, and the big screen as a fallback) must be mobile responsive: no horizontal scroll at 360px, tap targets at least 44px, and layouts that adapt from phone to tablet to desktop. Mobile-first is a core requirement, not a polish step.
- Respect `prefers-reduced-motion`; sounds stay behind the mute toggle.
- User-facing copy is short, warm and plain ("That name is taken. Try another one."). Swahili support is coming, so keep strings easy to extract later.

## Testing

- Every game-rule change needs a Vitest case in `server/tests/` (and later `worker/test/`).
- For flow changes, also run a real game: host tab, big-screen tab, two or more player tabs. After the Cloudflare move, run `scripts/load-test.ts` against staging before events.
- Verify UI changes visually at phone width (390px) and big-screen width (1600px+).

## Cloudflare notes (for the Phase 1 move)

- `Date.now()` in Workers/Durable Objects only advances after I/O. Read it when a message arrives; never busy-wait.
- Use Durable Object **alarms** for question deadlines and idle cleanup, not `setTimeout`, because the object may hibernate.
- With WebSocket hibernation, in-memory state can disappear between messages. Save game state to Durable Object storage on every change, restore it on wake, and keep per-socket info (player id, role) in the socket attachment.
- Secrets (`ADMIN_PASSWORD`, token signing key) go in `wrangler secret`, never in code or `wrangler.jsonc`.
- Database changes go in new numbered files in `worker/migrations/`; never edit an applied migration.
- Never deploy to production during a live event.
