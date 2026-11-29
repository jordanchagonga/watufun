import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { HighScoreTable } from '../../shared/types.ts';
import { categoryLabel, difficultyLabel, Logo } from './components/common.tsx';

export default function HighScoresPage() {
  const [table, setTable] = useState<HighScoreTable | null>(null);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState('any');
  const [difficulty, setDifficulty] = useState('any');

  useEffect(() => {
    fetch('/api/highscores')
      .then((r) => r.json())
      .then(setTable)
      .catch(() => setError(true));
  }, []);

  const categories = useMemo(() => {
    const set = new Set(Object.keys(table ?? {}).map((k) => k.split('|')[0]));
    set.delete('any');
    return ['any', ...[...set].sort()];
  }, [table]);

  const rows = table?.[`${category}|${difficulty}`] ?? [];

  return (
    <div className="host-page">
      <header className="host-head">
        <Link to="/">
          <Logo />
        </Link>
        <nav>
          <Link to="/">Join a game</Link>
        </nav>
      </header>
      <main className="scores">
        <h1>High scores</h1>
        <p className="muted">Top 10 for each category and difficulty. Pick the board the game was played on.</p>
        <div className="tabs" role="tablist" aria-label="Category">
          {categories.map((c) => (
            <button key={c} role="tab" aria-selected={c === category} className={c === category ? 'tab on' : 'tab'} onClick={() => setCategory(c)}>
              {categoryLabel(c)}
            </button>
          ))}
        </div>
        <div className="tabs tabs-sm" role="tablist" aria-label="Difficulty">
          {['any', 'easy', 'medium', 'hard'].map((d) => (
            <button key={d} role="tab" aria-selected={d === difficulty} className={d === difficulty ? 'tab on' : 'tab'} onClick={() => setDifficulty(d)}>
              {difficultyLabel(d)}
            </button>
          ))}
        </div>
        {error ? (
          <p className="error">Could not load high scores.</p>
        ) : !table ? (
          <div className="spinner" />
        ) : rows.length === 0 ? (
          <div className="panel empty">
            <p>No scores on this board yet.</p>
            <p className="muted small">Finish a game with these settings and the top players will appear here.</p>
          </div>
        ) : (
          <ol className="tower">
            {rows.map((r, i) => (
              <li key={`${r.name}-${r.date}-${i}`} className={`tower-row ${i === 0 ? 'tower-lead' : ''}`} style={{ animationDelay: `${i * 45}ms` }}>
                <span className="tower-pos">{i + 1}</span>
                <span className="tower-name">{r.name}</span>
                <span className="tower-date">{new Date(r.date).toLocaleDateString()}</span>
                <span className="tower-score">{r.score.toLocaleString()}</span>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
}
