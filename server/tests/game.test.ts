import { describe, expect, it } from 'vitest';
import type { Question } from '../../shared/types.ts';
import {
  calcPoints,
  compensateElapsed,
  GameError,
  AUTO_LOCK_MS,
  AUTO_REVEAL_MS,
  GRACE_MS,
  MAX_LATENCY_COMP_MS,
  MAX_POINTS,
  TriviaEvent,
  type Clock,
} from '../src/game.ts';
import { EventRegistry } from '../src/events.ts';

class FakeClock implements Clock {
  t = 1_000_000;
  private timers: { at: number; fn: () => void; id: number }[] = [];
  private nextId = 1;
  now = () => this.t;
  setTimeout = (fn: () => void, ms: number) => {
    const id = this.nextId++;
    this.timers.push({ at: this.t + ms, fn, id });
    return id;
  };
  clearTimeout = (id: unknown) => {
    this.timers = this.timers.filter((t) => t.id !== id);
  };
  advance(ms: number) {
    this.t += ms;
    const due = this.timers.filter((t) => t.at <= this.t);
    this.timers = this.timers.filter((t) => t.at > this.t);
    due.forEach((t) => t.fn());
  }
}

const QUESTIONS: Question[] = [1, 2, 3].map((n) => ({
  id: `q${n}`,
  category: 'Test',
  difficulty: 'easy',
  question: `Question ${n}?`,
  choices: ['A', 'B', 'C', 'D'],
  answer: 0,
}));

const SETTINGS = { category: 'any', difficulty: 'any' as const, count: 3, seconds: 10 };

function setup() {
  const clock = new FakeClock();
  const event = new TriviaEvent('ABCDEF', () => QUESTIONS, clock);
  const alice = event.addPlayer('Alice');
  const bob = event.addPlayer('Bob');
  event.setSocket(alice.id, 's1');
  event.setSocket(bob.id, 's2');
  return { clock, event, alice, bob };
}

const correctChoice = (event: TriviaEvent) => event.currentQuestion!.answer;
const wrongChoice = (event: TriviaEvent) => (event.currentQuestion!.answer! + 1) % 4;

describe('scoring', () => {
  it('gives full points for an instant correct answer and base points at the buzzer', () => {
    // A 10-second question: one point per second left on the clock.
    expect(calcPoints(true, 0, 10_000)).toBe(10);
    expect(calcPoints(true, 400, 10_000)).toBe(10); // 9.6 s left still shows "10" on the clock
    expect(calcPoints(true, 7_000, 10_000)).toBe(3); // 3 seconds left: 3 points
    expect(calcPoints(true, 10_000, 10_000)).toBe(1); // right at the buzzer: never less than 1
    // Longer timers are scaled to 10: a 20-second question loses a point every 2 seconds.
    expect(calcPoints(true, 0, 20_000)).toBe(MAX_POINTS);
    expect(calcPoints(true, 7_000, 20_000)).toBe(7); // 13 s of 20 left
    expect(calcPoints(true, 19_900, 20_000)).toBe(1);
  });

  it('gives nothing for a wrong answer', () => {
    expect(calcPoints(false, 0, 10_000)).toBe(0);
  });

  it('takes the round trip out of answer time, capped and never negative', () => {
    expect(compensateElapsed(3000, 200)).toBe(2800);
    expect(compensateElapsed(3000, 5000)).toBe(3000 - MAX_LATENCY_COMP_MS);
    expect(compensateElapsed(100, 300)).toBe(0);
  });
});

describe('game flow', () => {
  it('runs a full game through every phase to the podium', () => {
    const { event, alice, bob } = setup();
    let finished = 0;
    event.onGameOver = () => finished++;
    event.start(SETTINGS);
    for (let i = 0; i < 3; i++) {
      expect(event.phase).toBe('question');
      event.submitAnswer(alice.id, correctChoice(event));
      event.submitAnswer(bob.id, wrongChoice(event));
      expect(event.phase).toBe('locked'); // everyone answered
      event.reveal();
      expect(event.phase).toBe('reveal');
      event.showLeaderboard();
      event.next();
    }
    expect(event.phase).toBe('roundover');
    expect(finished).toBe(0);
    event.next();
    expect(event.phase).toBe('podium');
    expect(finished).toBe(1);
    const [first, second] = event.sortedPlayers();
    expect(first.name).toBe('Alice');
    expect(first.score).toBe(3 * MAX_POINTS);
    expect(first.streak).toBe(3);
    expect(second.score).toBe(0);
  });

  it('rewards speed', () => {
    const { clock, event, alice, bob } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, correctChoice(event));
    clock.advance(6000);
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    const a = event.playerView(alice.id)!;
    const b = event.playerView(bob.id)!;
    expect(a.result!.points).toBeGreaterThan(b.result!.points);
    expect(b.result!.points).toBe(4); // 4 of 10 seconds left
    expect(a.me.rank).toBe(1);
    expect(b.me.rank).toBe(2);
  });

  it('locks when time runs out (after the grace period)', () => {
    const { clock, event, alice } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, correctChoice(event));
    clock.advance(10_000);
    expect(event.phase).toBe('question');
    clock.advance(GRACE_MS);
    expect(event.phase).toBe('locked');
  });

  it('rejects answers past the time limit, but accepts a laggy one inside it', () => {
    const { clock, event, alice, bob } = setup();
    event.recordRtt(bob.id, 600);
    event.start(SETTINGS);
    clock.advance(10_400);
    expect(() => event.submitAnswer(alice.id, 0)).toThrow(GameError);
    expect(() => event.submitAnswer(bob.id, 0)).not.toThrow();
  });

  it('does not count disconnected players when deciding everyone has answered', () => {
    const { event, alice, bob } = setup();
    event.start(SETTINGS);
    event.setSocket(bob.id, null);
    event.submitAnswer(alice.id, 0);
    expect(event.phase).toBe('locked');
  });

  it('locks if the last unanswered player disconnects', () => {
    const { event, alice, bob } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, 0);
    expect(event.phase).toBe('question');
    event.setSocket(bob.id, null);
    expect(event.phase).toBe('locked');
  });

  it('only allows one answer per question', () => {
    const { event, alice } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, 0);
    expect(() => event.submitAnswer(alice.id, 1)).toThrow('already answered');
  });

  it('blocks out-of-order host actions', () => {
    const { event } = setup();
    expect(() => event.next()).toThrow(GameError);
    expect(() => event.showLeaderboard()).toThrow(GameError);
    event.start(SETTINGS);
    expect(() => event.start(SETTINGS)).toThrow(GameError);
    expect(() => event.showLeaderboard()).toThrow(GameError);
    event.reveal(); // reveal straight from 'question' locks first
    expect(event.phase).toBe('reveal');
  });

  it('never sends the answer to players or the big screen before the reveal', () => {
    const { event, alice } = setup();
    event.start(SETTINGS);
    expect(JSON.stringify(event.playerView(alice.id))).not.toContain('correctIndex":0');
    expect(event.playerView(alice.id)!.result).toBeNull();
    expect(event.eventView(false).hostAnswer).toBeUndefined();
    expect(event.eventView(false).reveal).toBeNull();
    expect(event.eventView(true).hostAnswer).toBe(correctChoice(event));
  });

  it('resets scores when a new game starts', () => {
    const { event, alice, bob } = setup();
    event.start({ ...SETTINGS, count: 1 });
    event.submitAnswer(alice.id, correctChoice(event));
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    event.next();
    expect(event.phase).toBe('roundover');
    event.next();
    expect(event.phase).toBe('podium');
    event.backToLobby();
    event.start({ ...SETTINGS, count: 1 });
    expect(event.sortedPlayers().every((p) => p.score === 0)).toBe(true);
  });
});

describe('players', () => {
  it('rejects duplicate names (ignoring case), blank names and long names', () => {
    const { event } = setup();
    expect(() => event.addPlayer('alice')).toThrow('That name is taken. Try alice2.');
    expect(() => event.addPlayer('   ')).toThrow(GameError);
    expect(() => event.addPlayer('x'.repeat(13))).toThrow(GameError);
    expect(() => event.addPlayer('Amina Juma')).toThrow('one name');
    expect(event.addPlayer('x'.repeat(12)).name).toHaveLength(12);
  });

  it('turns away new players mid-round', () => {
    const { event } = setup();
    event.start(SETTINGS);
    expect(() => event.addPlayer('Carol')).toThrow('already started');
  });

  it('lets a player rejoin with their key and keep their score', () => {
    const { event, alice, bob } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, correctChoice(event));
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    const scoreBefore = event.playerView(alice.id)!.me.score;
    event.setSocket(alice.id, null);
    const found = event.findByRejoinKey(alice.rejoinKey);
    expect(found?.id).toBe(alice.id);
    event.setSocket(alice.id, 's9');
    expect(event.playerView(alice.id)!.me.score).toBe(scoreBefore);
    expect(event.findByRejoinKey('nope')).toBeUndefined();
  });
});

describe('event registry', () => {
  it('makes readable 6-character codes and finds events case-insensitively', () => {
    const reg = new EventRegistry(() => QUESTIONS);
    const e = reg.create();
    expect(e.code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(reg.get(` ${e.code.toLowerCase()} `)).toBe(e);
  });

  it('reports events idle for too long', () => {
    const clock = new FakeClock();
    const reg = new EventRegistry(() => QUESTIONS, clock);
    const e = reg.create();
    clock.advance(1000);
    expect(reg.idleCodes(5000)).toEqual([]);
    clock.advance(5000);
    expect(reg.idleCodes(5000)).toEqual([e.code]);
  });
});

describe('automatic mode', () => {
  const AUTO = { ...SETTINGS, auto: true };

  it('runs every question on its own and stops on the round results for the host', () => {
    const { clock, event, alice, bob } = setup();
    let gameOver = 0;
    event.onGameOver = () => gameOver++;
    event.start(AUTO);
    for (let i = 0; i < 3; i++) {
      expect(event.phase).toBe('question');
      event.submitAnswer(alice.id, correctChoice(event));
      event.submitAnswer(bob.id, wrongChoice(event));
      expect(event.phase).toBe('locked');
      expect(event.eventView().nextInMs).toBe(AUTO_LOCK_MS);
      clock.advance(AUTO_LOCK_MS);
      expect(event.phase).toBe('reveal');
      expect(event.playerView(bob.id)!.result).toMatchObject({ correct: false, points: 0 });
      expect(event.playerView(alice.id)!.result!.correct).toBe(true);
      clock.advance(AUTO_REVEAL_MS);
    }
    expect(event.phase).toBe('roundover');
    expect(event.eventView().nextInMs).toBeNull();
    expect(gameOver).toBe(0);
    event.next();
    expect(event.phase).toBe('podium');
    expect(gameOver).toBe(1);
  });

  it('moves on when the timer runs out even if nobody answers', () => {
    const { clock, event } = setup();
    event.start(AUTO);
    clock.advance(AUTO.seconds * 1000 + GRACE_MS);
    expect(event.phase).toBe('locked');
    clock.advance(AUTO_LOCK_MS);
    expect(event.phase).toBe('reveal');
    clock.advance(AUTO_REVEAL_MS);
    expect(event.phase).toBe('question');
    expect(event.eventView().question!.index).toBe(1);
  });

  it('never sends the answer early in automatic mode', () => {
    const { event, alice } = setup();
    event.start(AUTO);
    event.submitAnswer(alice.id, 0);
    expect(event.phase).toBe('question');
    const screen = JSON.stringify(event.eventView());
    expect(event.eventView().reveal).toBeNull();
    expect(screen).not.toContain('hostAnswer');
    expect(event.playerView(alice.id)!.result).toBeNull();
  });

  it('lets the host pause and resume', () => {
    const { clock, event, alice, bob } = setup();
    event.start(AUTO);
    event.submitAnswer(alice.id, 0);
    event.submitAnswer(bob.id, 0);
    clock.advance(AUTO_LOCK_MS);
    expect(event.phase).toBe('reveal');
    event.setAuto(false);
    clock.advance(60_000);
    expect(event.phase).toBe('reveal');
    expect(event.eventView().nextInMs).toBeNull();
    event.setAuto(true);
    clock.advance(AUTO_REVEAL_MS);
    expect(event.phase).toBe('question');
    expect(event.eventView().question!.index).toBe(1);
  });

  it('lets the host skip ahead without a double advance', () => {
    const { clock, event } = setup();
    event.start(AUTO);
    event.reveal();
    event.next();
    expect(event.eventView().question!.index).toBe(1);
    clock.advance(AUTO_LOCK_MS + AUTO_REVEAL_MS);
    expect(event.eventView().question!.index).toBe(1);
    expect(event.phase).toBe('question');
  });

  it('stays manual unless asked', () => {
    const { clock, event, alice, bob } = setup();
    event.start(SETTINGS);
    event.submitAnswer(alice.id, 0);
    event.submitAnswer(bob.id, 0);
    clock.advance(60_000);
    expect(event.phase).toBe('locked');
  });
});

describe('end-of-round standings on phones', () => {
  it('are sent only once the round is over', () => {
    const { clock, event, alice, bob } = setup();
    event.start({ ...SETTINGS, auto: true });
    expect(event.playerView(alice.id)!.standings).toBeNull();
    for (let i = 0; i < 3; i++) {
      event.submitAnswer(alice.id, correctChoice(event));
      event.submitAnswer(bob.id, wrongChoice(event));
      clock.advance(AUTO_LOCK_MS);
      if (i < 2) expect(event.playerView(alice.id)!.standings).toBeNull();
      clock.advance(AUTO_REVEAL_MS);
    }
    expect(event.phase).toBe('roundover');
    const rows = event.playerView(bob.id)!.standings!;
    expect(rows.map((r) => [r.rank, r.name, r.me])).toEqual([
      [1, 'Alice', false],
      [2, 'Bob', true],
    ]);
    event.next();
    expect(event.playerView(alice.id)!.standings![0]).toMatchObject({ rank: 1, name: 'Alice', me: true });
  });

  it('are not sent on leaderboards between questions', () => {
    const { event } = setup();
    event.start(SETTINGS);
    event.reveal();
    event.showLeaderboard();
    expect(event.playerView(event.playerList[0].id)!.standings).toBeNull();
  });

  it('show the top 10 plus my own row, with ties sharing a rank', () => {
    const clock = new FakeClock();
    const event = new TriviaEvent('ABCDEF', () => QUESTIONS, clock);
    const players = Array.from({ length: 12 }, (_, i) => event.addPlayer(`P${String(i).padStart(2, '0')}`));
    players.forEach((p, i) => event.setSocket(p.id, `s${i}`));
    event.start({ ...SETTINGS, count: 1 });
    // P00 and P01 answer right at the same moment; everyone else is wrong.
    players.forEach((p, i) => event.submitAnswer(p.id, i < 2 ? correctChoice(event) : wrongChoice(event)));
    event.reveal();
    event.next();
    event.next();
    expect(event.phase).toBe('podium');
    const last = players[11];
    const rows = event.playerView(last.id)!.standings!;
    expect(rows).toHaveLength(11);
    expect(rows[0].rank).toBe(1);
    expect(rows[1].rank).toBe(1);
    expect(rows[2].rank).toBe(3);
    expect(rows[10]).toMatchObject({ name: 'P11', me: true, rank: 3 });
    expect(event.playerView(players[0].id)!.standings).toHaveLength(10);
  });
});

describe('the player just above me', () => {
  it('names the closest player ahead and the gap to catch them', () => {
    const { event, alice, bob } = setup();
    const carol = event.addPlayer('Carol');
    event.setSocket(carol.id, 's3');
    event.start(SETTINGS);
    event.submitAnswer(alice.id, correctChoice(event));
    event.submitAnswer(bob.id, correctChoice(event));
    event.submitAnswer(carol.id, wrongChoice(event));
    event.reveal();
    const a = event.playerView(alice.id)!;
    const b = event.playerView(bob.id)!;
    const c = event.playerView(carol.id)!;
    expect(a.above).toBeNull();
    // Alice and Bob answered at the same instant, so they tie and neither is above the other.
    expect(b.above).toBeNull();
    expect(c.above).toMatchObject({ gap: b.me.score });
    expect(['Alice', 'Bob']).toContain(c.above!.name);
  });

  it('is null before anyone scores', () => {
    const { event, alice } = setup();
    expect(event.playerView(alice.id)!.above).toBeNull();
  });
});

describe('my slice of the standings', () => {
  it('shows the player above, me and the player below, updated after each reveal', () => {
    const { event, alice, bob } = setup();
    const carol = event.addPlayer('Carol');
    event.setSocket(carol.id, 's3');
    event.start(SETTINGS);
    // Everyone level at the start: alphabetical, all sharing first place.
    expect(event.playerView(bob.id)!.nearby.map((r) => [r.rank, r.name, r.me])).toEqual([
      [1, 'Alice', false],
      [1, 'Bob', true],
      [1, 'Carol', false],
    ]);
    event.submitAnswer(carol.id, correctChoice(event));
    event.submitAnswer(alice.id, wrongChoice(event));
    event.submitAnswer(bob.id, wrongChoice(event));
    event.reveal();
    expect(event.playerView(carol.id)!.nearby.map((r) => [r.rank, r.name])).toEqual([
      [1, 'Carol'],
      [2, 'Alice'],
    ]);
    expect(event.playerView(bob.id)!.nearby.map((r) => r.name)).toEqual(['Alice', 'Bob']);
  });

  it('keeps up when players join and leave', () => {
    const { event, alice, bob } = setup();
    expect(event.playerView(alice.id)!.nearby).toHaveLength(2);
    const dan = event.addPlayer('Dan');
    expect(event.playerView(dan.id)!.nearby.map((r) => r.name)).toEqual(['Bob', 'Dan']);
    event.removePlayer(bob.id);
    expect(event.playerView(alice.id)!.nearby.map((r) => r.name)).toEqual(['Alice', 'Dan']);
  });
});
