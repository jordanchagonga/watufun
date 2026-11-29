import { randomBytes, randomUUID } from 'node:crypto';
import type {
  Difficulty,
  EventView,
  GameSettings,
  Phase,
  PlayerView,
  PublicPlayer,
  Question,
  RevealInfo,
  RoundInfo,
  RoundPlan,
  RoundResult,
  RoundWinner,
  RoundType,
  StandingRow,
  Theme,
} from '../../shared/types.ts';
import { pickQuestions } from './questions.ts';

/**
 * Points follow the clock (host's call, 2026-11-23): a correct answer is worth the share of time left
 * times 10, rounded up, so a 10-second question loses one point a second (10 at the start, 3 with
 * 3 seconds left). Every round is scaled to 10, whatever its timer, and a correct answer always scores
 * at least 1. Wrong or no answer: 0.
 */
export const MAX_POINTS = 10;
export const MIN_POINTS = 1;
export const ROUND_TYPES: readonly RoundType[] = ['quiz', 'hottakes'];

/**
 * Hot takes (host's call, 2026-11-26): no right answer, no speed. You score the share of the room that
 * picked the same take as you, times 10, rounded: 70% gives 7. Answering always scores at least 1.
 */
export function hotTakePoints(samePick: number, answered: number): number {
  if (answered <= 0 || samePick <= 0) return 0;
  return Math.max(MIN_POINTS, Math.round((MAX_POINTS * samePick) / answered));
}
/** Most latency we'll take back out of an answer time. */
export const MAX_LATENCY_COMP_MS = 1000;
/** Server keeps a question open this long past the visible countdown, for slow connections. */
export const GRACE_MS = MAX_LATENCY_COMP_MS;
/** One name, like a nickname: a single word, short enough for every screen (host's call, 2026-11-23). */
export const MAX_NAME_LENGTH = 12;
export const MAX_PLAYERS = 200;
export const MAX_ROUNDS = 6;
export const THEMES: readonly Theme[] = ['studio', 'space', 'earth', 'stadium', 'history', 'stage'];
/** Automatic mode: pause on "Time's up!" before showing the answer. */
export const AUTO_LOCK_MS = 1500;
/** Automatic mode: how long right/wrong stays up before the next question. */
export const AUTO_REVEAL_MS = 5000;
/** How many rows of the standings each phone gets (plus its own row if lower). */
export const STANDINGS_ROWS = 10;

/** An error whose message is safe and friendly to show to users. */
export class GameError extends Error {}

export function calcPoints(correct: boolean, elapsedMs: number, limitMs: number): number {
  if (!correct) return 0;
  const left = 1 - Math.min(1, Math.max(0, elapsedMs / limitMs));
  return Math.max(MIN_POINTS, Math.ceil(MAX_POINTS * left - 1e-9));
}

/**
 * The question reaches a phone half a round trip late, and the answer comes back half a round trip late,
 * so a full round trip is subtracted from the time the server measured (capped, never below zero).
 */
export function compensateElapsed(rawElapsedMs: number, rttMs: number): number {
  const comp = Math.min(Math.max(0, rttMs), MAX_LATENCY_COMP_MS);
  return Math.max(0, rawElapsedMs - comp);
}

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
};

/** What a player did in the current round; reset when each round starts. */
interface RoundStats {
  score: number;
  correct: number;
  /** Total time taken on correct answers, for breaking ties. */
  correctMs: number;
  streak: number;
  bestStreak: number;
  fastestMs: number | null;
  /** Hot takes: times your pick was the most popular one. */
  withCrowd: number;
  /** Overall place when the round started, to show places gained. */
  startRank: number;
}

const freshRound = (startRank = 1): RoundStats => ({
  score: 0,
  correct: 0,
  correctMs: 0,
  streak: 0,
  bestStreak: 0,
  fastestMs: null,
  withCrowd: 0,
  startRank,
});

interface Player {
  id: string;
  name: string;
  rejoinKey: string;
  socketId: string | null;
  score: number;
  streak: number;
  rttMs: number;
  answer: { choice: number; elapsedMs: number } | null;
  lastPoints?: number;
  round: RoundStats;
  /** Correct answers and the time they took, across the whole game: the tie-breakers. */
  correct: number;
  correctMs: number;
}

export function cleanName(name: unknown): string {
  if (typeof name !== 'string') throw new GameError('Please enter a name.');
  const n = name.replace(/\s+/g, ' ').trim();
  if (!n) throw new GameError('Please enter a name.');
  if (n.includes(' ')) throw new GameError('Use just one name, with no spaces.');
  if (n.length > MAX_NAME_LENGTH) throw new GameError(`Names can be up to ${MAX_NAME_LENGTH} characters.`);
  return n;
}

/** "Amina" taken? Suggest "Amina2", "Amina3"… (kept within the length limit). */
function suggestName(name: string, taken: Set<string>): string | null {
  for (let n = 2; n <= 99; n++) {
    const candidate = name.slice(0, MAX_NAME_LENGTH - String(n).length) + n;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return null;
}

function validateRound(v: unknown, label: string): RoundPlan {
  const r = v as Partial<RoundPlan> | null;
  if (!r || typeof r !== 'object') throw new GameError(`${label} is missing its settings.`);
  const category = typeof r.category === 'string' && r.category ? r.category : 'any';
  const difficulty = (r.difficulty ?? 'any') as Difficulty | 'any';
  if (!['any', 'easy', 'medium', 'hard'].includes(difficulty)) throw new GameError(`${label}: unknown difficulty.`);
  const count = Number(r.count);
  const seconds = Number(r.seconds);
  if (!Number.isInteger(count) || count < 1 || count > 50) throw new GameError(`${label}: number of questions must be 1–50.`);
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) throw new GameError(`${label}: seconds per question must be 5–120.`);
  if (r.theme !== undefined && !THEMES.includes(r.theme)) throw new GameError(`${label}: unknown background.`);
  if (r.type !== undefined && !ROUND_TYPES.includes(r.type)) throw new GameError(`${label}: unknown round type.`);
  const plan: RoundPlan = { category, difficulty: r.type === 'hottakes' ? 'any' : difficulty, count, seconds };
  if (r.theme) plan.theme = r.theme;
  if (r.type === 'hottakes') plan.type = 'hottakes';
  return plan;
}

/**
 * Checks the host's game plan. Accepts `{ rounds: [...] }`, or the older single-round shape
 * `{ category, difficulty, count, seconds }`, which becomes a one-round game.
 */
export function validateSettings(s: unknown): GameSettings {
  const v = s as (Partial<GameSettings> & Partial<RoundPlan>) | null;
  if (!v || typeof v !== 'object') throw new GameError('Missing game settings.');
  const raw = Array.isArray(v.rounds) ? v.rounds : [v];
  if (raw.length < 1) throw new GameError('Plan at least one round.');
  if (raw.length > MAX_ROUNDS) throw new GameError(`A game can have up to ${MAX_ROUNDS} rounds.`);
  const rounds = raw.map((r, i) => validateRound(r, raw.length > 1 ? `Round ${i + 1}` : 'The game'));
  return { rounds, auto: v.auto === true };
}

/** What a place is decided on: points, then correct answers, then less time spent on them. */
interface Standing {
  score: number;
  correct: number;
  correctMs: number;
}
const overall = (p: Player): Standing => p;
const thisRound = (p: Player): Standing => p.round;

/**
 * The standings rule (host's call, 2026-11-23): more points first; on equal points, more correct answers;
 * then the faster player (less total time on correct answers). Returns 0 only for a perfect tie.
 */
export function compareStanding(a: Standing, b: Standing): number {
  return b.score - a.score || b.correct - a.correct || a.correctMs - b.correctMs;
}

/** Players in standings order (names settle perfect ties, for a stable display). */
function sortPlayers(players: Player[], key: (p: Player) => Standing): Player[] {
  return [...players].sort((a, b) => compareStanding(key(a), key(b)) || a.name.localeCompare(b.name));
}

/** Places, where only a perfect tie shares a place (1, 2, 2, 4). Returns id -> place. */
function ranksBy(players: Player[], key: (p: Player) => Standing): Map<string, number> {
  const sorted = sortPlayers(players, key);
  const ranks = new Map<string, number>();
  let rank = 0;
  sorted.forEach((p, i) => {
    if (i === 0 || compareStanding(key(sorted[i - 1]), key(p)) !== 0) rank = i + 1;
    ranks.set(p.id, rank);
  });
  return ranks;
}

export class TriviaEvent {
  phase: Phase = 'lobby';
  settings: GameSettings | null = null;
  lastActivity: number;
  /** Called after every state change; the server uses it to broadcast. */
  onChange: () => void = () => {};
  /** Called once when each round ends, with that round's plan and every player's round points. */
  onRoundOver: (event: TriviaEvent, plan: RoundPlan, results: { name: string; score: number }[]) => void = () => {};
  /** Called once when a game reaches the podium. */
  onGameOver: (event: TriviaEvent) => void = () => {};

  private players = new Map<string, Player>();
  /** The questions for every round, picked when the game starts so nothing waits on loading mid-game. */
  private roundQuestions: Question[][] = [];
  private roundNo = 0;
  private index = -1;
  private startedAt = 0;
  private timer: unknown = null;
  private revealed: RevealInfo | null = null;
  private winners: RoundWinner[] = [];
  /** Standings sorted once per change and shared by every phone's view, so a broadcast stays O(n). */
  private rankingCache: { player: Player; rank: number }[] | null = null;
  private rankIndex = new Map<string, number>();
  private roundRankCache: Map<string, number> | null = null;
  /** When the next automatic step happens (automatic mode only). */
  private autoAt: number | null = null;

  constructor(
    readonly code: string,
    private getQuestions: () => Question[],
    private clock: Clock = realClock,
  ) {
    this.lastActivity = clock.now();
  }

  // ---------- players ----------

  addPlayer(rawName: unknown): Player {
    const name = cleanName(rawName);
    if (this.phase !== 'lobby' && this.phase !== 'podium' && this.phase !== 'roundover') {
      throw new GameError('This round has already started. You can join between rounds.');
    }
    if (this.players.size >= MAX_PLAYERS) throw new GameError('This game is full.');
    const taken = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (taken.has(name.toLowerCase())) {
      const suggestion = suggestName(name, taken);
      throw new GameError(suggestion ? `That name is taken. Try ${suggestion}.` : 'That name is taken. Try another one.');
    }
    const player: Player = {
      id: randomUUID(),
      name,
      rejoinKey: randomBytes(16).toString('hex'),
      socketId: null,
      score: 0,
      streak: 0,
      rttMs: 0,
      answer: null,
      round: freshRound(this.players.size + 1),
      correct: 0,
      correctMs: 0,
    };
    this.players.set(player.id, player);
    this.changed();
    return player;
  }

  findByRejoinKey(key: unknown): Player | undefined {
    if (typeof key !== 'string') return undefined;
    for (const p of this.players.values()) if (p.rejoinKey === key) return p;
    return undefined;
  }

  getPlayer(id: string): Player | undefined {
    return this.players.get(id);
  }

  removePlayer(id: string): Player | undefined {
    const p = this.players.get(id);
    if (!p) return undefined;
    this.players.delete(id);
    if (!this.maybeLockEarly()) this.changed();
    return p;
  }

  setSocket(id: string, socketId: string | null) {
    const p = this.players.get(id);
    if (!p) return;
    p.socketId = socketId;
    if (!this.maybeLockEarly()) this.changed();
  }

  /** Smooths round-trip samples so one slow ping doesn't swing scoring. */
  recordRtt(id: string, sampleMs: number) {
    const p = this.players.get(id);
    if (!p || !Number.isFinite(sampleMs) || sampleMs < 0) return;
    p.rttMs = p.rttMs ? 0.7 * p.rttMs + 0.3 * sampleMs : sampleMs;
  }

  get playerList(): Player[] {
    return [...this.players.values()];
  }

  // ---------- game flow (host actions) ----------

  start(rawSettings: unknown) {
    if (this.phase !== 'lobby' && this.phase !== 'podium') throw new GameError('A game is already running.');
    if (this.players.size === 0) throw new GameError('Wait for at least one player to join.');
    const settings = validateSettings(rawSettings);
    // Pick every round now, never repeating a question within the game.
    const used = new Set<string>();
    const rounds = settings.rounds.map((plan, i) => {
      const qs = pickQuestions(this.getQuestions(), plan, Math.random, used);
      if (qs.length === 0) {
        const label = settings.rounds.length > 1 ? `Round ${i + 1}` : 'This game';
        throw new GameError(`${label} has no questions left for that category and difficulty.`);
      }
      qs.forEach((q) => used.add(q.id));
      return qs;
    });
    this.settings = settings;
    this.roundQuestions = rounds;
    this.winners = [];
    for (const p of this.players.values()) {
      p.score = 0;
      p.streak = 0;
      p.lastPoints = undefined;
      p.correct = 0;
      p.correctMs = 0;
    }
    this.startRound(0);
  }

  /** Ends the live question early (or when time runs out). */
  lock() {
    if (this.phase !== 'question') return;
    this.clearTimer();
    this.phase = 'locked';
    if (this.settings?.auto) this.scheduleAuto(() => this.reveal(), AUTO_LOCK_MS);
    this.changed();
  }

  reveal() {
    if (this.phase === 'question') this.lock();
    if (this.phase !== 'locked') throw new GameError('Nothing to reveal right now.');
    this.clearTimer();
    const q = this.currentQuestion!;
    if (q.answer === null) return this.revealHotTake(q);
    const limitMs = this.plan.seconds * 1000;
    const counts = q.choices.map(() => 0);
    for (const p of this.players.values()) {
      const correct = p.answer?.choice === q.answer;
      if (p.answer) counts[p.answer.choice]++;
      const points = p.answer ? calcPoints(correct, p.answer.elapsedMs, limitMs) : 0;
      p.score += points;
      p.lastPoints = points;
      p.streak = correct ? p.streak + 1 : 0;
      const r = p.round;
      r.score += points;
      if (correct) {
        const ms = p.answer!.elapsedMs;
        p.correct++;
        p.correctMs += ms;
        r.correct++;
        r.correctMs += ms;
        r.streak++;
        r.bestStreak = Math.max(r.bestStreak, r.streak);
        r.fastestMs = r.fastestMs === null ? p.answer!.elapsedMs : Math.min(r.fastestMs, p.answer!.elapsedMs);
      } else {
        r.streak = 0;
      }
    }
    this.revealed = { correct: q.answer, counts };
    this.phase = 'reveal';
    if (this.settings!.auto) this.scheduleAuto(() => this.advance(), AUTO_REVEAL_MS);
    this.changed();
  }

  /**
   * A hot take's reveal: everyone who answered scores the share of the room that agreed with them.
   * No speed, and it doesn't count as a correct answer (so the tie-break stays about real answers).
   * Even in automatic mode it waits for the host, so the room can argue about it.
   */
  private revealHotTake(q: Question) {
    const counts = q.choices.map(() => 0);
    let answered = 0;
    for (const p of this.players.values()) {
      if (p.answer) {
        counts[p.answer.choice]++;
        answered++;
      }
    }
    const top = Math.max(0, ...counts);
    for (const p of this.players.values()) {
      const points = p.answer ? hotTakePoints(counts[p.answer.choice], answered) : 0;
      p.score += points;
      p.lastPoints = points;
      p.round.score += points;
      if (p.answer && counts[p.answer.choice] === top) p.round.withCrowd++;
    }
    this.revealed = { correct: null, counts };
    this.phase = 'reveal';
    this.changed();
  }

  showLeaderboard() {
    if (this.phase !== 'reveal') throw new GameError('Reveal the answer first.');
    this.clearTimer();
    this.phase = 'leaderboard';
    this.changed();
  }

  /**
   * The host's "next": the next question; at the end of a round, the round results;
   * from the round results, the next round or (after the last round) the podium.
   */
  next() {
    if (this.phase === 'roundover') {
      if (this.roundNo + 1 < this.roundQuestions.length) this.startRound(this.roundNo + 1);
      else this.finish();
      return;
    }
    if (this.phase !== 'reveal' && this.phase !== 'leaderboard') throw new GameError('Reveal the answer first.');
    this.clearTimer();
    if (this.index + 1 < this.questions.length) this.beginNextQuestion();
    else this.endRound();
  }

  /** Turns automatic mode on or off mid-game. Turning it off pauses after the current question. */
  setAuto(on: boolean) {
    if (!this.settings) throw new GameError('Start a game first.');
    this.settings = { ...this.settings, auto: on };
    if (this.phase === 'locked' || this.phase === 'reveal') {
      this.clearTimer();
      if (on && this.phase === 'locked') this.scheduleAuto(() => this.reveal(), AUTO_LOCK_MS);
      if (on && this.phase === 'reveal' && this.currentQuestion?.answer !== null) this.scheduleAuto(() => this.advance(), AUTO_REVEAL_MS);
    }
    this.changed();
  }

  backToLobby() {
    this.clearTimer();
    this.phase = 'lobby';
    this.roundQuestions = [];
    this.roundNo = 0;
    this.index = -1;
    this.revealed = null;
    this.winners = [];
    for (const p of this.players.values()) {
      p.answer = null;
      p.lastPoints = undefined;
      p.round = freshRound();
    }
    this.changed();
  }

  // ---------- answers ----------

  submitAnswer(playerId: string, choice: unknown) {
    const p = this.players.get(playerId);
    if (!p) throw new GameError('You are not in this game.');
    if (this.phase !== 'question') throw new GameError("Time's up!");
    if (p.answer) throw new GameError('You already answered.');
    const q = this.currentQuestion!;
    if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= q.choices.length) {
      throw new GameError('Invalid answer.');
    }
    const elapsedMs = compensateElapsed(this.clock.now() - this.startedAt, p.rttMs);
    if (elapsedMs > this.plan.seconds * 1000) throw new GameError("Time's up!");
    p.answer = { choice, elapsedMs };
    this.touch();
    if (!this.maybeLockEarly()) this.changed();
  }

  // ---------- views ----------

  get currentQuestion(): Question | null {
    if (this.phase === 'lobby') return null;
    return this.questions[this.index] ?? null;
  }

  get answeredCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.answer) n++;
    return n;
  }

  remainingMs(): number {
    if (this.phase !== 'question' || !this.settings) return 0;
    return Math.max(0, this.plan.seconds * 1000 - (this.clock.now() - this.startedAt));
  }

  sortedPlayers(): PublicPlayer[] {
    return sortPlayers(this.playerList, overall)
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        connected: p.socketId !== null,
        streak: p.streak,
        lastPoints: p.lastPoints,
        roundScore: p.round.score,
        answered: p.answer !== null,
        roundStartRank: p.round.startRank,
      }));
  }

  eventView(forHost = false): EventView {
    const q = this.currentQuestion;
    const live = this.phase !== 'lobby' && this.phase !== 'roundover' && this.phase !== 'podium' && q;
    const view: EventView = {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      players: this.sortedPlayers(),
      question: live || ((this.phase === 'roundover' || this.phase === 'podium') && q) ? this.publicQuestion(q!) : null,
      answeredCount: this.answeredCount,
      reveal: this.revealed && this.phase !== 'question' && this.phase !== 'locked' ? this.revealed : null,
      nextInMs: this.nextInMs(),
      round: this.roundInfo(),
      roundWinners: this.winners,
    };
    if (forHost && live && q.answer !== null) view.hostAnswer = q.answer;
    return view;
  }

  playerView(id: string): PlayerView | null {
    const p = this.players.get(id);
    if (!p) return null;
    const q = this.currentQuestion;
    const live = this.phase !== 'lobby' && q;
    if (!this.rankIndex.has(p.id)) this.rankingCache = null; // defensive: never serve a stale ranking
    const ranking = this.ranking();
    const at = this.rankIndex.get(p.id)!;
    const rank = ranking[at].rank;
    // The closest player ranked ahead of me (a perfect tie is not "above"). On equal points the gap is 0:
    // they're ahead on correct answers or speed.
    let above: Player | null = null;
    for (let i = at - 1; i >= 0; i--) {
      if (ranking[i].rank < rank) {
        above = ranking[i].player;
        break;
      }
    }
    const nearby: StandingRow[] = ranking.slice(Math.max(0, at - 1), at + 2).map((r) => ({
      rank: r.rank,
      name: r.player.name,
      score: r.player.score,
      me: r.player.id === p.id,
    }));
    const showResult = (this.phase === 'reveal' || this.phase === 'leaderboard') && q;
    return {
      code: this.code,
      phase: this.phase,
      me: { id: p.id, name: p.name, score: p.score, rank, streak: p.streak },
      above: above ? { name: above.name, gap: above.score - p.score } : null,
      nearby,
      playerCount: this.players.size,
      question: live ? this.publicQuestion(q) : null,
      myAnswer: p.answer?.choice ?? null,
      nextInMs: this.nextInMs(),
      result: showResult
        ? q.answer === null
          ? {
              correct: false,
              points: p.lastPoints ?? 0,
              correctIndex: null,
              sharePct: p.answer && this.revealed ? this.sharePct(this.revealed.counts, p.answer.choice) : undefined,
            }
          : { correct: p.answer?.choice === q.answer, points: p.lastPoints ?? 0, correctIndex: q.answer }
        : null,
      standings: this.roundOver ? this.standingsFor(p.id) : null,
      round: this.roundInfo(),
      roundResult: this.roundOver ? this.roundResultFor(p, rank) : null,
    };
  }

  /** True at the end of a round and on the podium. */
  get roundOver(): boolean {
    return this.phase === 'roundover' || this.phase === 'podium';
  }

  standingsFor(playerId: string): StandingRow[] {
    const rows: StandingRow[] = [];
    this.ranking().forEach(({ player: p, rank }, i) => {
      if (i < STANDINGS_ROWS || p.id === playerId) rows.push({ rank, name: p.name, score: p.score, me: p.id === playerId });
    });
    return rows;
  }

  dispose() {
    this.clearTimer();
    this.onChange = () => {};
    this.onRoundOver = () => {};
    this.onGameOver = () => {};
  }

  // ---------- internals ----------

  private get questions(): Question[] {
    return this.roundQuestions[this.roundNo] ?? [];
  }

  private get plan(): RoundPlan {
    return this.settings!.rounds[this.roundNo];
  }

  private roundInfo(): RoundInfo | null {
    if (this.phase === 'lobby' || !this.settings) return null;
    return { ...this.plan, count: this.questions.length, number: this.roundNo + 1, total: this.roundQuestions.length };
  }

  private sharePct(counts: number[], choice: number): number {
    const total = counts.reduce((a, b) => a + b, 0);
    return total ? Math.round((100 * counts[choice]) / total) : 0;
  }

  private roundResultFor(p: Player, overallRank: number): RoundResult {
    if (!this.roundRankCache) this.roundRankCache = ranksBy(this.playerList, thisRound);
    const winners = this.winners[this.roundNo] ?? { round: this.roundNo + 1, category: this.plan.category, names: [], score: 0 };
    return {
      round: this.roundNo + 1,
      rounds: this.roundQuestions.length,
      category: this.plan.category,
      place: this.roundRankCache.get(p.id) ?? 1,
      points: p.round.score,
      correct: p.round.correct,
      questions: this.questions.length,
      withCrowd: p.round.withCrowd,
      type: this.plan.type ?? 'quiz',
      bestStreak: p.round.bestStreak,
      fastestMs: p.round.fastestMs,
      placesGained: p.round.startRank - overallRank,
      overallRank,
      winners,
    };
  }

  private publicQuestion(q: Question) {
    return {
      hotTake: q.answer === null,
      index: this.index,
      total: this.questions.length,
      round: this.roundNo + 1,
      rounds: this.roundQuestions.length,
      text: q.question,
      choices: q.choices,
      category: q.category,
      difficulty: q.difficulty,
      seconds: this.plan.seconds,
      remainingMs: this.remainingMs(),
    };
  }

  private nextInMs(): number | null {
    return this.autoAt === null ? null : Math.max(0, this.autoAt - this.clock.now());
  }

  private scheduleAuto(step: () => void, ms: number) {
    this.clearTimer();
    this.autoAt = this.clock.now() + ms;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      this.autoAt = null;
      step();
    }, ms);
  }

  /** Automatic mode: next question, or the round results after the round's last one. */
  private advance() {
    if (this.phase !== 'reveal') return;
    if (this.index + 1 < this.questions.length) this.beginNextQuestion();
    else this.endRound();
  }

  private startRound(n: number) {
    this.roundNo = n;
    this.index = -1;
    this.revealed = null;
    const ranks = ranksBy(this.playerList, overall);
    for (const p of this.players.values()) {
      p.answer = null;
      p.streak = 0;
      p.lastPoints = undefined;
      p.round = freshRound(ranks.get(p.id) ?? 1);
    }
    this.beginNextQuestion();
  }

  /** Ends the round: the host decides when the next one starts (it never starts on its own). */
  private endRound() {
    this.clearTimer();
    const players = this.playerList;
    const [top] = sortPlayers(players, thisRound);
    const best = top?.round.score ?? 0;
    this.winners[this.roundNo] = {
      round: this.roundNo + 1,
      category: this.plan.category,
      names: best > 0 ? players.filter((p) => compareStanding(p.round, top.round) === 0).map((p) => p.name).sort() : [],
      score: best,
    };
    this.phase = 'roundover';
    this.changed();
    this.onRoundOver(this, this.plan, players.map((p) => ({ name: p.name, score: p.round.score })));
  }

  private finish() {
    this.clearTimer();
    this.phase = 'podium';
    this.changed();
    this.onGameOver(this);
  }

  private beginNextQuestion() {
    this.clearTimer();
    this.index++;
    this.revealed = null;
    for (const p of this.players.values()) p.answer = null;
    this.phase = 'question';
    this.startedAt = this.clock.now();
    this.timer = this.clock.setTimeout(() => this.lock(), this.plan.seconds * 1000 + GRACE_MS);
    this.changed();
  }

  /** Locks the question once every connected player has answered. Returns true if it locked. */
  private maybeLockEarly(): boolean {
    if (this.phase !== 'question') return false;
    const connected = this.playerList.filter((p) => p.socketId !== null);
    if (connected.length > 0 && connected.every((p) => p.answer)) {
      this.lock();
      return true;
    }
    return false;
  }

  private clearTimer() {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
    this.autoAt = null;
  }

  private touch() {
    this.lastActivity = this.clock.now();
  }

  /** Players in standings order; only perfect ties share a place. Recomputed lazily after each change. */
  private ranking(): { player: Player; rank: number }[] {
    if (this.rankingCache) return this.rankingCache;
    const sorted = sortPlayers(this.playerList, overall);
    let rank = 0;
    this.rankingCache = sorted.map((player, i) => {
      if (i === 0 || compareStanding(sorted[i - 1], player) !== 0) rank = i + 1;
      return { player, rank };
    });
    this.rankIndex = new Map(sorted.map((pl, i) => [pl.id, i]));
    return this.rankingCache;
  }

  private changed() {
    this.rankingCache = null;
    this.roundRankCache = null;
    this.touch();
    this.onChange();
  }
}
