import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { HighScore, HighScoreTable } from '../../shared/types.ts';

export const TOP_N = 10;

export const scoreKey = (category: string, difficulty: string) => `${category}|${difficulty}`;

export class HighScores {
  private table: HighScoreTable = {};

  constructor(private path: string) {
    if (existsSync(path)) {
      try {
        const data = JSON.parse(readFileSync(path, 'utf8'));
        if (data && typeof data === 'object' && !Array.isArray(data)) this.table = data;
      } catch (err) {
        console.warn(`Could not read high scores (${(err as Error).message}); starting fresh.`);
      }
    }
  }

  all(): HighScoreTable {
    return this.table;
  }

  /** Adds scores to the board for this category/difficulty, keeping the top 10. Zero scores are skipped. */
  record(category: string, difficulty: string, entries: { name: string; score: number }[], date = new Date()) {
    const fresh: HighScore[] = entries
      .filter((e) => e.score > 0)
      .map((e) => ({ name: e.name, score: e.score, date: date.toISOString() }));
    if (!fresh.length) return;
    const key = scoreKey(category, difficulty);
    this.table[key] = [...(this.table[key] ?? []), ...fresh].sort((a, b) => b.score - a.score).slice(0, TOP_N);
    this.save();
  }

  /** Write to a temp file then rename, so a crash mid-write can't leave a half-written file. */
  private save() {
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.table, null, 2));
    renameSync(tmp, this.path);
  }
}
