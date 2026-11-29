// Types shared by the server and the client. Type-only: no runtime code here.

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  category: string;
  difficulty: Difficulty;
  question: string;
  choices: string[];
  /**
   * Index into `choices` of the correct answer, or null for a hot take: an opinion with no right answer,
   * scored by how much of the room picked the same choice (GAME_UX.md section 10b).
   */
  answer: number | null;
}

export type Phase =
  | 'lobby' // players joining, host picking settings
  | 'question' // question live, countdown running
  | 'locked' // time up or everyone answered, waiting for the reveal
  | 'reveal' // correct answer shown
  | 'leaderboard' // standings between questions (manual mode)
  | 'roundover' // a round has ended: round results; the host starts the next round or the final
  | 'podium'; // game over

/** The big screen's world for a round (DESIGN.md section 14). */
export type Theme = 'studio' | 'space' | 'earth' | 'stadium' | 'history' | 'stage';

/** One round, planned by the host before the game starts (docs/SYSTEM_DESIGN.md section 4). */
export interface RoundPlan {
  category: string; // a category name or 'any'
  difficulty: Difficulty | 'any';
  count: number; // number of questions
  seconds: number; // seconds per question
  /** Big-screen background; when missing, the screen suggests one from the category. */
  theme?: Theme;
  /** Quiz (right answers, speed scores) or hot takes (opinions, scored by the room). Missing = quiz. */
  type?: RoundType;
}

export type RoundType = 'quiz' | 'hottakes';

export interface GameSettings {
  rounds: RoundPlan[];
  /** Automatic mode: questions reveal and advance on their own; the host starts each round and the final. */
  auto: boolean;
}

/** The round being played (1-based number). */
export interface RoundInfo extends RoundPlan {
  number: number;
  total: number;
}

/** Who won a finished round. Empty `names` when nobody scored. Ties share the win. */
export interface RoundWinner {
  round: number;
  category: string;
  names: string[];
  score: number;
}

/** One player's own result for the round that just ended (GAME_UX.md section 11). */
export interface RoundResult {
  round: number;
  rounds: number;
  category: string;
  /** Place in this round by round points; ties share a place. */
  place: number;
  points: number;
  correct: number;
  questions: number;
  /** Hot-take rounds: how many times your pick was the room's most popular. */
  withCrowd: number;
  type: RoundType;
  bestStreak: number;
  /** Fastest correct answer this round, in milliseconds; null if none were correct. */
  fastestMs: number | null;
  /** Overall places gained during the round (negative = lost). */
  placesGained: number;
  overallRank: number;
  winners: RoundWinner;
}

export interface PublicPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  streak: number;
  /** Points earned on the most recent revealed question (undefined before any reveal). */
  lastPoints?: number;
  /** Points in the current (or just-finished) round. `score` is the overall total. */
  roundScore: number;
  /** Has locked in an answer to the current question. Never which one: the answer stays secret until the reveal. */
  answered: boolean;
  /** Overall place when the current round started, so the big screen can show how the round changed the order. */
  roundStartRank: number;
}

export interface PublicQuestion {
  /** A hot take has no right answer: the room's split is the result. */
  hotTake: boolean;
  index: number; // 0-based, within the round
  total: number; // questions in this round
  round: number; // 1-based
  rounds: number;
  text: string;
  choices: string[];
  category: string;
  difficulty: Difficulty;
  seconds: number;
  /** Milliseconds left on the countdown when this state was sent. */
  remainingMs: number;
}

export interface RevealInfo {
  /** The right answer's index; null for a hot take. */
  correct: number | null;
  /** How many players picked each choice. */
  counts: number[];
}

/** What the big screen and the host see. */
export interface EventView {
  code: string;
  phase: Phase;
  settings: GameSettings | null;
  /** Sorted by score, highest first. */
  players: PublicPlayer[];
  question: PublicQuestion | null;
  answeredCount: number;
  reveal: RevealInfo | null;
  /** Automatic mode: milliseconds until the next step happens on its own; null when waiting for the host. */
  nextInMs: number | null;
  /** Only sent to the host: correct answer index for the live question. */
  hostAnswer?: number;
  /** The round being played or just finished; null in the lobby. */
  round: RoundInfo | null;
  /** Winners of every finished round, in order. */
  roundWinners: RoundWinner[];
}

/** One row of the end-of-round standings sent to phones. Tied scores share a rank. */
export interface StandingRow {
  rank: number;
  name: string;
  score: number;
  /** True on the phone owner's own row. */
  me: boolean;
}

/** What one player's phone sees. */
export interface PlayerView {
  code: string;
  phase: Phase;
  me: { id: string; name: string; score: number; rank: number; streak: number };
  /** The closest player ranked above me and how many points I need to catch them; null when I'm first. */
  above: { name: string; gap: number } | null;
  /** My slice of the standings during play: the player just above me, me, and the player just below (when they exist). */
  nearby: StandingRow[];
  playerCount: number;
  question: PublicQuestion | null;
  myAnswer: number | null;
  /** Automatic mode: milliseconds until the next step happens on its own. */
  nextInMs: number | null;
  /** Filled in once the answer is revealed. */
  result: {
    correct: boolean;
    points: number;
    /** null for a hot take. */
    correctIndex: number | null;
    /** Hot takes: the share of the room (percent) that picked the same as me. */
    sharePct?: number;
  } | null;
  /** Only at the end of a round and on the podium: the overall top players, plus my own row if I'm not among them. */
  standings: StandingRow[] | null;
  round: RoundInfo | null;
  /** At the end of a round (and on the podium, for the last round): my own result for that round. */
  roundResult: RoundResult | null;
}

export interface CategoryInfo {
  name: string;
  /** Quiz questions by difficulty. */
  counts: Record<Difficulty, number>;
  /** Hot takes in this category. */
  hotTakes: number;
}

export interface HighScore {
  name: string;
  score: number;
  date: string; // ISO
}

/** Keyed by `${category}|${difficulty}`, e.g. "Geography|easy" or "any|any". */
export type HighScoreTable = Record<string, HighScore[]>;

export type HostAction =
  | { type: 'start'; settings: GameSettings }
  | { type: 'lock' } // end the question early
  | { type: 'reveal' }
  | { type: 'leaderboard' }
  | { type: 'next' }
  | { type: 'lobby' } // back to lobby for a new game
  | { type: 'auto'; on: boolean } // turn automatic mode on/off mid-game
  | { type: 'kick'; playerId: string };

export type Ack<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

export interface ServerToClientEvents {
  'event:state': (view: EventView) => void;
  'player:state': (view: PlayerView) => void;
  'player:kicked': () => void;
  'event:closed': () => void;
  /** Server measures each phone's round trip; the phone just acknowledges. */
  'latency:ping': (ack: () => void) => void;
}

export interface ClientToServerEvents {
  'host:list': (ack: (res: Ack<{ events: { code: string; players: number; phase: Phase }[] }>) => void) => void;
  'host:create': (ack: (res: Ack<{ code: string }>) => void) => void;
  'host:attach': (code: string, ack: (res: Ack) => void) => void;
  'host:action': (code: string, action: HostAction, ack: (res: Ack) => void) => void;
  'host:close': (code: string, ack: (res: Ack) => void) => void;
  'screen:watch': (code: string, ack: (res: Ack) => void) => void;
  'player:join': (
    data: { code: string; name: string },
    ack: (res: Ack<{ playerId: string; rejoinKey: string }>) => void,
  ) => void;
  'player:rejoin': (data: { code: string; rejoinKey: string }, ack: (res: Ack<{ playerId: string }>) => void) => void;
  'player:answer': (choice: number, ack: (res: Ack) => void) => void;
  'player:leave': () => void;
}
