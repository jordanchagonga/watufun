import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { CategoryInfo, Difficulty, Question, RoundPlan } from '../../shared/types.ts';

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

const distinct = (choices: string[]) => new Set(choices.map((c) => c.toLowerCase())).size === choices.length;

/** A quiz question: one right answer, a difficulty. */
const quizSchema = z
  .object({
    type: z.literal('quiz').optional(),
    id: z.string().min(1),
    category: z.string().trim().min(1),
    difficulty: z.enum(DIFFICULTIES),
    question: z.string().trim().min(1),
    choices: z.array(z.string().trim().min(1)).min(2).max(6),
    answer: z.number().int().min(0),
  })
  .strict()
  .refine((q) => q.answer < q.choices.length, { message: 'answer must point at one of the choices', path: ['answer'] })
  .refine((q) => distinct(q.choices), { message: 'choices must all be different', path: ['choices'] });

/** A hot take: a statement with 2 to 4 takes on it and no right answer (no "answer", no difficulty). */
const hotTakeSchema = z
  .object({
    type: z.literal('hottake'),
    id: z.string().min(1),
    category: z.string().trim().min(1),
    question: z.string().trim().min(1),
    choices: z.array(z.string().trim().min(1)).min(2).max(4),
  })
  .strict()
  .refine((q) => distinct(q.choices), { message: 'choices must all be different', path: ['choices'] });

/** Normalises either kind to the engine's Question (a hot take has answer null). */
function parseOne(item: unknown) {
  const isHotTake = !!item && typeof item === 'object' && (item as { type?: unknown }).type === 'hottake';
  if (isHotTake) {
    const r = hotTakeSchema.safeParse(item);
    return r.success
      ? { success: true as const, data: { ...r.data, difficulty: 'medium' as Difficulty, answer: null } satisfies Question }
      : r;
  }
  const r = quizSchema.safeParse(item);
  if (!r.success) return r;
  const { type: _type, ...q } = r.data;
  return { success: true as const, data: q satisfies Question };
}

/** Validates raw JSON. Throws one error listing every bad entry, naming it by id or position. */
export function parseQuestions(raw: unknown): Question[] {
  if (!Array.isArray(raw)) throw new Error('questions.json must contain a JSON array of questions');
  const problems: string[] = [];
  const out: Question[] = [];
  const seen = new Set<string>();
  raw.forEach((item, i) => {
    const label =
      item && typeof item === 'object' && 'id' in item && typeof item.id === 'string' ? `"${item.id}"` : `#${i + 1}`;
    const res = parseOne(item);
    if (!res.success) {
      for (const issue of res.error.issues) {
        problems.push(`  question ${label}: ${issue.path.join('.') || '(entry)'} - ${issue.message}`);
      }
      return;
    }
    if (seen.has(res.data.id)) {
      problems.push(`  question ${label}: duplicate id`);
      return;
    }
    seen.add(res.data.id);
    out.push(res.data);
  });
  if (problems.length) throw new Error(`Problems in questions.json:\n${problems.join('\n')}`);
  if (out.length === 0) throw new Error('questions.json has no questions');
  return out;
}

export function loadQuestions(path: string): Question[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`Could not read ${path}: ${(err as Error).message}`);
  }
  return parseQuestions(raw);
}

export function categoryInfo(questions: Question[]): CategoryInfo[] {
  const map = new Map<string, CategoryInfo>();
  for (const q of questions) {
    const info = map.get(q.category) ?? { name: q.category, counts: { easy: 0, medium: 0, hard: 0 }, hotTakes: 0 };
    if (q.answer === null) info.hotTakes++;
    else info.counts[q.difficulty]++;
    map.set(q.category, info);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Picks questions matching the settings, in random order, with choices shuffled. */
/** Picks one round's questions, skipping any already used in this game (`exclude`, by id), with shuffled choices. */
export function pickQuestions(
  all: Question[],
  plan: Pick<RoundPlan, 'category' | 'difficulty' | 'count' | 'type'>,
  rand: () => number = Math.random,
  exclude: ReadonlySet<string> = new Set(),
): Question[] {
  const hotTakes = plan.type === 'hottakes';
  const matching = all.filter(
    (q) =>
      !exclude.has(q.id) &&
      // a hot-takes round only uses hot takes, and a quiz round never does
      (q.answer === null) === hotTakes &&
      (plan.category === 'any' || q.category === plan.category) &&
      (hotTakes || plan.difficulty === 'any' || q.difficulty === plan.difficulty),
  );
  return shuffle(matching, rand)
    .slice(0, plan.count)
    .map((q) => {
      const order = shuffle(
        q.choices.map((_, i) => i),
        rand,
      );
      return { ...q, choices: order.map((i) => q.choices[i]), answer: q.answer === null ? null : order.indexOf(q.answer) };
    });
}
