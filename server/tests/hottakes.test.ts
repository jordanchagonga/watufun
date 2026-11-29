import { describe, expect, it } from 'vitest';
import type { Question } from '../../shared/types.ts';
import { AUTO_LOCK_MS, AUTO_REVEAL_MS, hotTakePoints, TriviaEvent, type Clock } from '../src/game.ts';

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

const takes: Question[] = [1, 2, 3].map((n) => ({
  id: `ht-${n}`,
  category: 'Dating',
  difficulty: 'medium',
  question: `Hot take ${n}`,
  choices: ["No, he shouldn't", 'Yes, he should', "Uhhh, that's bare minimum"],
  answer: null,
}));
const quiz: Question[] = [1, 2].map((n) => ({
  id: `q-${n}`,
  category: 'Geo',
  difficulty: 'easy',
  question: `Quiz ${n}?`,
  choices: ['A', 'B', 'C', 'D'],
  answer: 0,
}));
const hotRound = (count = 1) => ({ category: 'any', difficulty: 'any' as const, count, seconds: 10, type: 'hottakes' as const });
const quizRound = (count = 1) => ({ category: 'any', difficulty: 'any' as const, count, seconds: 10 });

function setup(names = ['Alice', 'Bob', 'Carol', 'Dave']) {
  const clock = new FakeClock();
  const event = new TriviaEvent('HOTTKS', () => [...takes, ...quiz], clock);
  const players = names.map((n, i) => {
    const p = event.addPlayer(n);
    event.setSocket(p.id, `s${i}`);
    return p;
  });
  return { clock, event, players };
}

describe('hot takes', () => {
  it('scores the share of the room that picked the same take, at least 1, and 0 for no answer', () => {
    expect(hotTakePoints(7, 10)).toBe(7);
    expect(hotTakePoints(1, 30)).toBe(1); // a lone voice still scores
    expect(hotTakePoints(0, 10)).toBe(0);
    const { event, players } = setup();
    const [alice, bob, carol] = players;
    event.start({ rounds: [hotRound()], auto: false });
    expect(event.eventView().question!.hotTake).toBe(true);
    event.submitAnswer(alice.id, 0);
    event.submitAnswer(bob.id, 0);
    event.submitAnswer(carol.id, 1);
    event.reveal(); // Dave never answers
    expect(event.eventView().reveal).toEqual({ correct: null, counts: [2, 1, 0] });
    const score = (name: string) => event.eventView().players.find((p) => p.name === name)!.score;
    expect([score('Alice'), score('Bob'), score('Carol'), score('Dave')]).toEqual([7, 7, 3, 0]);
    expect(event.playerView(alice.id)!.result).toMatchObject({ correctIndex: null, points: 7, sharePct: 67 });
    expect(event.playerView(carol.id)!.result).toMatchObject({ points: 3, sharePct: 33 });
  });

  it('gives no speed bonus: the same take scores the same, fast or slow', () => {
    const { clock, event, players } = setup(['Alice', 'Bob']);
    event.start({ rounds: [hotRound()], auto: false });
    event.submitAnswer(players[0].id, 2);
    clock.advance(9000);
    event.submitAnswer(players[1].id, 2);
    event.reveal();
    expect(event.eventView().players.map((p) => p.score)).toEqual([10, 10]);
  });

  it('keeps the split secret until the reveal, and has no answer even for the host', () => {
    const { event, players } = setup();
    event.start({ rounds: [hotRound()], auto: false });
    event.submitAnswer(players[0].id, 1);
    expect(event.eventView().reveal).toBeNull();
    expect(event.eventView(true).hostAnswer).toBeUndefined();
    expect(event.playerView(players[0].id)!.result).toBeNull();
  });

  it('waits for the host after a hot take, even in automatic mode', () => {
    const { clock, event, players } = setup(['Alice', 'Bob']);
    event.start({ rounds: [hotRound(2)], auto: true });
    players.forEach((p) => event.submitAnswer(p.id, 0));
    clock.advance(AUTO_LOCK_MS);
    expect(event.phase).toBe('reveal');
    clock.advance(AUTO_REVEAL_MS * 10);
    expect(event.phase).toBe('reveal'); // the room is still arguing
    expect(event.eventView().nextInMs).toBeNull();
    event.next();
    expect(event.phase).toBe('question');
    expect(event.eventView().question!.index).toBe(1);
  });

  it('counts "with the crowd" for the round card and never counts as a correct answer', () => {
    const { event, players } = setup(['Alice', 'Bob', 'Carol']);
    const [alice, bob, carol] = players;
    event.start({ rounds: [hotRound(2), quizRound(1)], auto: false });
    for (let q = 0; q < 2; q++) {
      event.submitAnswer(alice.id, 0);
      event.submitAnswer(bob.id, 0);
      event.submitAnswer(carol.id, 1);
      event.reveal();
      event.next();
    }
    expect(event.phase).toBe('roundover');
    const a = event.playerView(alice.id)!.roundResult!;
    expect(a).toMatchObject({ type: 'hottakes', withCrowd: 2, correct: 0, points: 14 });
    expect(event.playerView(carol.id)!.roundResult!.withCrowd).toBe(0);
    // the quiz round that follows never uses a hot take
    event.next();
    expect(event.currentQuestion!.answer).not.toBeNull();
  });

  it('checks the round type in the plan', () => {
    const { event } = setup();
    expect(() => event.start({ rounds: [{ ...quizRound(), type: 'debate' }], auto: false })).toThrow('unknown round type');
    event.start({ rounds: [{ ...hotRound(), difficulty: 'hard' }], auto: false });
    expect(event.eventView().round).toMatchObject({ type: 'hottakes', difficulty: 'any' });
  });
});
