import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import type { Ack, ClientToServerEvents, HostAction, ServerToClientEvents } from '../../shared/types.ts';
import { HostAuth } from './auth.ts';
import { EventRegistry } from './events.ts';
import { GameError, type TriviaEvent } from './game.ts';
import { HighScores } from './highscores.ts';
import { categoryInfo, loadQuestions } from './questions.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const ENV_FILE = here('../.env');
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3001;
const QUESTIONS_FILE = here('../data/questions.json');
const HIGHSCORES_FILE = here('../data/highscores.json');
const CLIENT_DIST = here('../../client/dist');

// ---------- setup ----------

let password = process.env.ADMIN_PASSWORD;
if (!password) {
  if (PROD) {
    console.error('ADMIN_PASSWORD is not set. Copy server/.env.example to server/.env and set a password.');
    process.exit(1);
  }
  password = 'admin';
  console.warn('⚠  ADMIN_PASSWORD not set; using "admin" for development. Set it in server/.env.');
}

let questions;
try {
  questions = loadQuestions(QUESTIONS_FILE);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
console.log(`Loaded ${questions.length} questions.`);

const auth = new HostAuth(password);
const highScores = new HighScores(HIGHSCORES_FILE);
const registry = new EventRegistry(() => questions);

// ---------- HTTP ----------

const app = express();
app.use(express.json({ limit: '10kb' }));

app.post('/api/login', async (req, res) => {
  if (auth.checkPassword(req.body?.password)) {
    res.json({ ok: true, token: auth.issueToken() });
  } else {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    res.status(401).json({ ok: false, error: 'Wrong password.' });
  }
});

app.get('/api/categories', (_req, res) => {
  res.json(categoryInfo(questions));
});

app.get('/api/highscores', (_req, res) => {
  res.json(highScores.all());
});

/** LAN addresses, so a big screen opened on "localhost" can still show a QR code phones can reach. */
app.get('/api/info', (_req, res) => {
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address);
  res.json({ lan });
});

if (existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(`${CLIENT_DIST}/index.html`);
  });
}

const httpServer = createServer(app);

// ---------- sockets ----------

interface SocketData {
  isHost: boolean;
  player?: { code: string; id: string };
  pingTimer?: NodeJS.Timeout;
}
type IO = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

const io: IO = new Server(httpServer, { cors: PROD ? undefined : { origin: true } });

const screenRoom = (code: string) => `screen:${code}`;
const hostRoom = (code: string) => `host:${code}`;

function broadcast(event: TriviaEvent) {
  io.to(screenRoom(event.code)).emit('event:state', event.eventView(false));
  io.to(hostRoom(event.code)).emit('event:state', event.eventView(true));
  for (const p of event.playerList) {
    if (!p.socketId) continue;
    const view = event.playerView(p.id);
    if (view) io.to(p.socketId).emit('player:state', view);
  }
}

function wire(event: TriviaEvent) {
  event.onChange = () => broadcast(event);
  // High scores are best single-round scores per topic board (docs/SYSTEM_DESIGN.md section 5),
  // saved when each round ends so a game cut short still keeps the rounds it played.
  event.onRoundOver = (_e, plan, results) => {
    try {
      highScores.record(plan.category, plan.difficulty, results);
    } catch (err) {
      console.error('Could not save high scores:', err);
    }
  };
}

function closeEvent(code: string) {
  io.to(screenRoom(code)).to(hostRoom(code)).emit('event:closed');
  const event = registry.get(code);
  for (const p of event?.playerList ?? []) if (p.socketId) io.to(p.socketId).emit('event:closed');
  registry.delete(code);
}

/** Runs a handler, turning thrown GameErrors into { ok: false, error } replies. */
function handle<T extends object>(ack: unknown, fn: () => T | void) {
  const reply = typeof ack === 'function' ? (ack as (r: Ack<T>) => void) : () => {};
  try {
    reply({ ok: true, ...(fn() ?? ({} as T)) });
  } catch (err) {
    if (err instanceof GameError) reply({ ok: false, error: err.message });
    else {
      console.error(err);
      reply({ ok: false, error: 'Something went wrong.' });
    }
  }
}

function requireHost(socket: ClientSocket) {
  if (!socket.data.isHost) throw new GameError('Please sign in as host.');
}

function requireEvent(code: unknown): TriviaEvent {
  const event = registry.get(code);
  if (!event) throw new GameError('No game found with that code.');
  return event;
}

function startPinging(socket: ClientSocket) {
  clearInterval(socket.data.pingTimer);
  const ping = () => {
    const sentAt = Date.now();
    socket.timeout(4000).emit('latency:ping', (err: unknown) => {
      const who = socket.data.player;
      if (err || !who) return;
      registry.get(who.code)?.recordRtt(who.id, Date.now() - sentAt);
    });
  };
  ping();
  socket.data.pingTimer = setInterval(ping, 5000);
}

/** Connects this socket to a player, dropping whatever socket that player had before. */
function attachPlayer(socket: ClientSocket, event: TriviaEvent, playerId: string) {
  const old = event.getPlayer(playerId)?.socketId;
  if (old && old !== socket.id) io.sockets.sockets.get(old)?.disconnect(true);
  socket.data.player = { code: event.code, id: playerId };
  event.setSocket(playerId, socket.id);
  startPinging(socket);
}

io.on('connection', (socket: ClientSocket) => {
  socket.data.isHost = auth.isValid(socket.handshake.auth?.token);

  // --- host ---
  socket.on('host:list', (ack) =>
    handle(ack, () => {
      requireHost(socket);
      return {
        events: registry.all().map((e) => ({ code: e.code, players: e.playerList.length, phase: e.phase })),
      };
    }),
  );

  socket.on('host:create', (ack) =>
    handle(ack, () => {
      requireHost(socket);
      const event = registry.create();
      wire(event);
      return { code: event.code };
    }),
  );

  socket.on('host:attach', (code, ack) =>
    handle(ack, () => {
      requireHost(socket);
      const event = requireEvent(code);
      socket.join(hostRoom(event.code));
      socket.emit('event:state', event.eventView(true));
    }),
  );

  socket.on('host:action', (code, action: HostAction, ack) =>
    handle(ack, () => {
      requireHost(socket);
      const event = requireEvent(code);
      switch (action?.type) {
        case 'start':
          return event.start(action.settings);
        case 'lock':
          return event.lock();
        case 'reveal':
          return event.reveal();
        case 'leaderboard':
          return event.showLeaderboard();
        case 'next':
          return event.next();
        case 'lobby':
          return event.backToLobby();
        case 'auto':
          if (typeof action.on !== 'boolean') throw new GameError('Invalid action.');
          return event.setAuto(action.on);
        case 'kick': {
          const p = event.removePlayer(action.playerId);
          if (p?.socketId) {
            const s = io.sockets.sockets.get(p.socketId);
            if (s) {
              s.emit('player:kicked');
              s.data.player = undefined;
              clearInterval(s.data.pingTimer);
            }
          }
          return;
        }
        default:
          throw new GameError('Unknown action.');
      }
    }),
  );

  socket.on('host:close', (code, ack) =>
    handle(ack, () => {
      requireHost(socket);
      closeEvent(requireEvent(code).code);
    }),
  );

  // --- big screen ---
  socket.on('screen:watch', (code, ack) =>
    handle(ack, () => {
      const event = requireEvent(code);
      socket.join(screenRoom(event.code));
      socket.emit('event:state', event.eventView(false));
    }),
  );

  // --- players ---
  socket.on('player:join', (data, ack) =>
    handle(ack, () => {
      const event = requireEvent(data?.code);
      const player = event.addPlayer(data?.name);
      attachPlayer(socket, event, player.id);
      return { playerId: player.id, rejoinKey: player.rejoinKey };
    }),
  );

  socket.on('player:rejoin', (data, ack) =>
    handle(ack, () => {
      const event = requireEvent(data?.code);
      const player = event.findByRejoinKey(data?.rejoinKey);
      if (!player) throw new GameError('You are no longer in this game. Join again.');
      attachPlayer(socket, event, player.id);
      return { playerId: player.id };
    }),
  );

  socket.on('player:answer', (choice, ack) =>
    handle(ack, () => {
      const who = socket.data.player;
      if (!who) throw new GameError('Join a game first.');
      requireEvent(who.code).submitAnswer(who.id, choice);
    }),
  );

  socket.on('player:leave', () => {
    const who = socket.data.player;
    if (!who) return;
    socket.data.player = undefined;
    clearInterval(socket.data.pingTimer);
    registry.get(who.code)?.removePlayer(who.id);
  });

  socket.on('disconnect', () => {
    clearInterval(socket.data.pingTimer);
    const who = socket.data.player;
    if (!who) return;
    const event = registry.get(who.code);
    // Only mark offline if this socket is still the player's current one (not replaced by a rejoin).
    if (event?.getPlayer(who.id)?.socketId === socket.id) event.setSocket(who.id, null);
  });
});

setInterval(() => {
  for (const code of registry.idleCodes()) {
    console.log(`Closed idle event ${code}`);
    closeEvent(code);
  }
}, 10 * 60 * 1000).unref();

httpServer.listen(PORT, () => {
  console.log(`Trivia server running on http://localhost:${PORT}`);
});
