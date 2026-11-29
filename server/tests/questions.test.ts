import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HighScores } from '../src/highscores.ts';
import { categoryInfo, loadQuestions, parseQuestions, pickQuestions } from '../src/questions.ts';

const good = {
  id: 'a',
  category: 'Geo',
  difficulty: 'easy',
  question: 'Q?',
  choices: ['One', 'Two', 'Three'],
  answer: 2,
};

describe('question validation', () => {
  it('accepts the bundled questions file', () => {
    const qs = loadQuestions(fileURLToPath(new URL('../data/questions.json', import.meta.url)));
    expect(qs.length).toBeGreaterThan(0);
  });

  it('names the bad entry and the problem', () => {
    const bad = [good, { ...good, id: 'broken', answer: 7 }, { ...good, id: 'b', difficulty: 'insane' }];
    expect(() => parseQuestions(bad)).toThrow(/"broken": answer/);
    expect(() => parseQuestions(bad)).toThrow(/"b": difficulty/);
  });

  it('catches duplicate ids, repeated choices and non-arrays', () => {
    expect(() => parseQuestions([good, good])).toThrow(/duplicate id/);
    expect(() => parseQuestions([{ ...good, choices: ['Yes', 'yes'] , answer: 0 }])).toThrow(/different/);
    expect(() => parseQuestions({})).toThrow(/array/);
  });
});

describe('picking questions', () => {
  const pool = parseQuestions([
    good,
    { ...good, id: 'b', difficulty: 'hard' },
    { ...good, id: 'c', category: 'Sci' },
  ]);

  it('filters by category and difficulty and respects the count', () => {
    expect(pickQuestions(pool, { category: 'Geo', difficulty: 'any', count: 10 })).toHaveLength(2);
    expect(pickQuestions(pool, { category: 'any', difficulty: 'easy', count: 10 })).toHaveLength(2);
    expect(pickQuestions(pool, { category: 'any', difficulty: 'any', count: 1 })).toHaveLength(1);
  });

  it('keeps the answer pointing at the right text after shuffling choices', () => {
    for (let i = 0; i < 20; i++) {
      const [q] = pickQuestions(pool, { category: 'Geo', difficulty: 'easy', count: 1 });
      expect(q.choices[q.answer!]).toBe('Three');
    }
  });

  it('summarises categories', () => {
    expect(categoryInfo(pool)).toEqual([
      { name: 'Geo', counts: { easy: 1, medium: 0, hard: 1 }, hotTakes: 0 },
      { name: 'Sci', counts: { easy: 1, medium: 0, hard: 0 }, hotTakes: 0 },
    ]);
  });
});

describe('hot takes in the question bank', () => {
  const take = {
    type: 'hottake',
    id: 'ht-1',
    category: 'Dating',
    question: 'A boy should pay for the first date.',
    choices: ["No, he shouldn't", 'Yes, he should', "Uhhh, that's bare minimum"],
  };

  it('loads a hot take with no right answer, and keeps it out of quiz rounds', () => {
    const [ht, quiz] = parseQuestions([take, { id: 'q1', category: 'Dating', difficulty: 'easy', question: 'Q?', choices: ['A', 'B'], answer: 0 }]);
    expect(ht.answer).toBeNull();
    expect(categoryInfo([ht, quiz])).toEqual([{ name: 'Dating', counts: { easy: 1, medium: 0, hard: 0 }, hotTakes: 1 }]);
    const quizRound = pickQuestions([ht, quiz], { category: 'any', difficulty: 'any', count: 5 });
    expect(quizRound.map((q) => q.id)).toEqual(['q1']);
    const hotRound = pickQuestions([ht, quiz], { category: 'any', difficulty: 'any', count: 5, type: 'hottakes' });
    expect(hotRound.map((q) => q.id)).toEqual(['ht-1']);
    expect(hotRound[0].answer).toBeNull();
    expect(hotRound[0].choices).toHaveLength(3);
  });

  it('rejects a hot take with an answer, too many takes, or a quiz question without an answer', () => {
    expect(() => parseQuestions([{ ...take, answer: 1 }])).toThrow('ht-1');
    expect(() => parseQuestions([{ ...take, choices: ['a', 'b', 'c', 'd', 'e'] }])).toThrow('choices');
    expect(() => parseQuestions([{ id: 'q2', category: 'X', difficulty: 'easy', question: 'Q?', choices: ['A', 'B'] }])).toThrow('answer');
  });
});

describe('high scores', () => {
  it('keeps the top 10 per board, skips zeros, and survives a reload', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'hs-')), 'hs.json');
    const hs = new HighScores(path);
    hs.record('Geo', 'easy', Array.from({ length: 12 }, (_, i) => ({ name: `P${i}`, score: i * 100 })));
    const board = hs.all()['Geo|easy'];
    expect(board).toHaveLength(10);
    expect(board[0]).toMatchObject({ name: 'P11', score: 1100 });
    expect(board.some((e) => e.score === 0)).toBe(false);
    expect(new HighScores(path).all()).toEqual(JSON.parse(readFileSync(path, 'utf8')));
  });
});
