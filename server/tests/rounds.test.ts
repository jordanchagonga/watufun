import { describe, expect, it } from 'vitest';
import type { Question } from '../../shared/types.ts';
import { AUTO_LOCK_MS, AUTO_REVEAL_MS, MAX_POINTS, TriviaEvent, type Clock } from '../src/game.ts';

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

// 9 questions in 3 categories, so three rounds of 3 can each have their own topic.
const POOL: Question[] = ['Geo', 'Sci', 'Art'].flatMap((cat) =>
  [1, 2, 3].map((n) => ({
    id: `${cat}-${n}`,
    category: cat,
    difficulty: 'easy' as const,
    question: `${cat} ${n}?`,
    choices: ['A', 'B', 'C', 'D'],
    answer: 0,
  })),
);
const round = (category: string, count = 3) => ({ category, difficulty: 'any' as const, count, seconds: 10 });
const THREE = { rounds: [round('Geo'), round('Sci'), round('Art')], auto: false };

function setup() {
  const clock = new FakeClock();
  const event = new TriviaEvent('ROUNDS', () => POOL, clock);
  const alice = event.addPlayer('Alice');
  const bob = event.addPlayer('Bob');
  event.setSocket(alice.id, 's1');
  event.setSocket(bob.id, 's2');
  return { clock, event, alice, bob };
}

const correctChoice = (event: TriviaEvent) => event.currentQuestion!.answer;
const wrongChoice = (event: TriviaEvent) => (event.currentQuestion!.answer! + 1) % 4;

/** Plays one question: each listed player answers instantly, right or wrong; then the host moves on. */
function playQuestion(event: TriviaEvent, answers: [string, boolean][]) {
  for (const [id, right] of answers) event.submitAnswer(id, right ? correctChoice(event) : wrongChoice(event));
  event.reveal();
  event.next();
}

describe('rounds', () => {
  it('plays every planned round, stopping between rounds for the host, then the podium', () => {
    const { event, alice, bob } = setup();
    const ended: string[] = [];
    let over = 0;
    event.onRoundOver = (_e, plan) => ended.push(plan.category);
    event.onGameOver = () => over++;
    event.start(THREE);
    for (let r = 1; r <= 3; r++) {
      expect(event.eventView().round).toMatchObject({ number: r, total: 3 });
      expect(event.eventView().question).toMatchObject({ index: 0, total: 3, round: r, rounds: 3 });
      for (let q = 0; q < 3; q++) playQuestion(event, [[alice.id, true], [bob.id, false]]);
      expect(event.phase).toBe('roundover');
      expect(over).toBe(0);
      event.next();
    }
    expect(event.phase).toBe('podium');
    expect(ended).toEqual(['Geo', 'Sci', 'Art']);
    expect(over).toBe(1);
  });

  it('never repeats a question within a game', () => {
    const { event, alice } = setup();
    const seen: string[] = [];
    event.start({ rounds: [round('any'), round('any'), round('any')], auto: false });
    while (event.phase !== 'podium') {
      if (event.phase === 'roundover') {
        event.next();
        continue;
      }
      seen.push(event.currentQuestion!.id);
      playQuestion(event, [[alice.id, true]]);
    }
    expect(seen).toHaveLength(9);
    expect(new Set(seen).size).toBe(9);
  });

  it('refuses a plan when a round has no questions left', () => {
    const { event } = setup();
    expect(() => event.start({ rounds: [round('Geo'), round('Geo')], auto: false })).toThrow('Round 2 has no questions left');
  });

  it('keeps the overall total across rounds and names each round winner (ties share it)', () => {
    const { event, alice, bob } = setup();
    event.start({ rounds: [round('Geo', 1), round('Sci', 1), round('Art', 1)], auto: false });
    playQuestion(event, [[alice.id, true], [bob.id, false]]); // round 1: Alice
    expect(event.eventView().roundWinners[0]).toMatchObject({ round: 1, names: ['Alice'] });
    event.next();
    playQuestion(event, [[alice.id, true], [bob.id, true]]); // round 2: a tie
    expect(event.eventView().roundWinners[1].names).toEqual(['Alice', 'Bob']);
    const players = event.eventView().players;
    expect(players.find((p) => p.name === 'Bob')!.roundScore).toBe(MAX_POINTS);
    expect(players.find((p) => p.name === 'Alice')!.score).toBe(2 * MAX_POINTS);
    event.next();
    playQuestion(event, [[alice.id, false], [bob.id, false]]); // round 3: nobody scores
    expect(event.eventView().roundWinners[2]).toMatchObject({ names: [], score: 0 });
  });

  it('gives each phone its own round result: place, points, correct, best streak, fastest, places gained', () => {
    const { clock, event, alice, bob } = setup();
    event.start({ rounds: [round('Geo', 1), round('Sci', 3)], auto: false });
    playQuestion(event, [[alice.id, true], [bob.id, false]]); // Alice leads after round 1
    event.next();
    // Round 2: Bob is right three times (first after 2 s, then instantly); Alice once.
    clock.advance(2000);
    playQuestion(event, [[bob.id, true], [alice.id, false]]);
    playQuestion(event, [[bob.id, true], [alice.id, true]]);
    playQuestion(event, [[bob.id, true], [alice.id, false]]);
    expect(event.phase).toBe('roundover');
    const b = event.playerView(bob.id)!.roundResult!;
    expect(b).toMatchObject({ round: 2, rounds: 2, category: 'Sci', place: 1, correct: 3, questions: 3, bestStreak: 3, fastestMs: 0 });
    expect(b.placesGained).toBe(1); // second -> first overall
    expect(b.winners.names).toEqual(['Bob']);
    // the big screen gets each player's place at the start of the round, to replay the reshuffle
    const bobOnScreen = event.eventView().players.find((p) => p.name === 'Bob')!;
    expect(bobOnScreen).toMatchObject({ roundStartRank: 2, roundScore: b.points });
    expect(event.eventView().players[0].name).toBe('Bob');
    const a = event.playerView(alice.id)!.roundResult!;
    expect(a).toMatchObject({ place: 2, correct: 1, bestStreak: 1, placesGained: -1 });
    expect(event.playerView(alice.id)!.standings![0].name).toBe('Bob');
  });

  it('lets new players join between rounds, but not mid-round', () => {
    const { event, alice } = setup();
    event.start({ rounds: [round('Geo', 1), round('Sci', 1)], auto: false });
    expect(() => event.addPlayer('Carol')).toThrow('between rounds');
    playQuestion(event, [[alice.id, true]]);
    const carol = event.addPlayer('Carol');
    event.next();
    expect(event.phase).toBe('question');
    expect(event.playerView(carol.id)!.me.score).toBe(0);
  });

  it('waits for the host after a round, even in automatic mode', () => {
    const { clock, event, alice, bob } = setup();
    event.start({ rounds: [round('Geo', 1), round('Sci', 1)], auto: true });
    event.submitAnswer(alice.id, correctChoice(event));
    event.submitAnswer(bob.id, correctChoice(event));
    clock.advance(AUTO_LOCK_MS);
    clock.advance(AUTO_REVEAL_MS);
    expect(event.phase).toBe('roundover');
    clock.advance(10 * 60_000);
    expect(event.phase).toBe('roundover');
    expect(event.eventView().nextInMs).toBeNull();
  });

  it('shows the big screen who has locked in, but never what they picked', () => {
    const { event, alice, bob } = setup();
    event.start(THREE);
    event.submitAnswer(alice.id, wrongChoice(event));
    const view = event.eventView();
    expect(view.players.find((p) => p.name === 'Alice')!.answered).toBe(true);
    expect(view.players.find((p) => p.name === 'Bob')!.answered).toBe(false);
    expect(view.reveal).toBeNull();
    // nothing in the screen's view says which choice Alice made
    expect(JSON.stringify(view)).not.toMatch(/"choice"|"answer"\s*:/);
    event.submitAnswer(bob.id, correctChoice(event));
    expect(event.phase).toBe('locked');
    expect(event.eventView().players.every((p) => p.answered)).toBe(true);
  });

  it('never sends the answer early in a later round', () => {
    const { event, alice, bob } = setup();
    event.start(THREE);
    for (let q = 0; q < 3; q++) playQuestion(event, [[alice.id, true], [bob.id, true]]);
    event.next(); // round 2, question 1 is live
    expect(event.phase).toBe('question');
    expect(event.eventView().reveal).toBeNull();
    expect(JSON.stringify(event.eventView())).not.toContain('hostAnswer');
    expect(event.playerView(alice.id)!.result).toBeNull();
    expect(event.eventView(true).hostAnswer).toBe(correctChoice(event));
  });

  it('checks the plan: 1 to 6 valid rounds; the old single-round shape still works', () => {
    const { event } = setup();
    expect(() => event.start({ rounds: [], auto: false })).toThrow('at least one round');
    expect(() => event.start({ rounds: Array(7).fill(round('any', 1)), auto: false })).toThrow('up to 6 rounds');
    expect(() => event.start({ rounds: [round('Geo'), { ...round('Sci'), seconds: 2 }], auto: false })).toThrow('Round 2');
    event.start({ category: 'Geo', difficulty: 'any', count: 2, seconds: 10 });
    expect(event.eventView().round).toMatchObject({ number: 1, total: 1, count: 2 });
  });

  it('carries each round background to the screens, and refuses unknown ones', () => {
    const { event } = setup();
    expect(() => event.start({ rounds: [{ ...round('Geo'), theme: 'disco' }], auto: false })).toThrow('unknown background');
    event.start({ rounds: [{ ...round('Sci'), theme: 'space' }, round('Geo')], auto: false });
    expect(event.eventView().round!.theme).toBe('space');
    expect(event.eventView().settings!.rounds[1].theme).toBeUndefined();
    event.backToLobby();
    event.start({ rounds: [{ ...round('Art'), theme: 'stage' }], auto: false });
    expect(event.eventView().round!.theme).toBe('stage');
  });
});

describe('breaking ties', () => {
  it('ranks the faster player first when points and correct answers are equal', () => {
    const { clock, event, alice, bob } = setup();
    event.start({ rounds: [round('Geo', 2)], auto: false });
    // Question 1: Bob instantly (10), Alice after 3.5 s (7).
    event.submitAnswer(bob.id, correctChoice(event));
    clock.advance(3500);
    event.submitAnswer(alice.id, correctChoice(event));
    event.reveal();
    event.next();
    // Question 2: Alice after 6.9 s (4), Bob at the last moment (1). Both end on 11 points, 2 correct.
    clock.advance(6900);
    event.submitAnswer(alice.id, correctChoice(event));
    clock.advance(3100);
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    const [first, second] = event.eventView().players;
    expect([first.score, second.score]).toEqual([11, 11]);
    // Bob's correct answers took 10 s in total, Alice's 10.4 s: Bob ranks first, though "Alice" sorts first by name.
    expect(first.name).toBe('Bob');
    expect(event.playerView(bob.id)!.me.rank).toBe(1);
    expect(event.playerView(alice.id)!.me.rank).toBe(2);
    expect(event.playerView(alice.id)!.above).toMatchObject({ name: 'Bob', gap: 0 });
    event.next();
    expect(event.eventView().roundWinners[0].names).toEqual(['Bob']);
  });

  it('puts more correct answers ahead of speed on equal points', () => {
    const { clock, event, alice, bob } = setup();
    event.start({ rounds: [round('Geo', 3)], auto: false });
    // Alice: right instantly once (10), wrong twice. Bob: right twice at the halfway mark (5 + 5), wrong once.
    event.submitAnswer(alice.id, correctChoice(event));
    clock.advance(5_000);
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    event.next();
    event.submitAnswer(alice.id, wrongChoice(event));
    clock.advance(5_000);
    event.submitAnswer(bob.id, correctChoice(event));
    event.reveal();
    event.next();
    event.submitAnswer(alice.id, wrongChoice(event));
    event.submitAnswer(bob.id, wrongChoice(event));
    event.reveal();
    const [first, second] = event.eventView().players;
    expect([first.score, second.score]).toEqual([10, 10]);
    expect(first.name).toBe('Bob'); // 2 correct beats 1, even though Alice was faster
  });
});
