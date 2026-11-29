import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { CategoryInfo, Difficulty, EventView, GameSettings, HostAction, Phase, RoundPlan, Theme } from '../../../shared/types.ts';
import { suggestTheme, THEME_LABELS } from '../themes.ts';
import {
  categoryLabel,
  Centered,
  ConnectionBanner,
  difficultyLabel,
  LETTERS,
  Logo,
  questionKey,
  ScoreBug,
  useCountdown,
  useNextIn,
} from '../components/common.tsx';
import { IconArrowLeft, IconArrowRight, IconCopy, IconCross, IconExternal, IconPause, IconPlay, IconPlus } from '../components/icons.tsx';
import { reconnectWithAuth, request, socket, useConnected, useOnConnect } from '../socket.ts';
import { storage } from '../storage.ts';

const hasToken = () => !!storage.get('hostToken');

function signOut() {
  storage.remove('hostToken');
  reconnectWithAuth();
}

/** If the server forgot our session (e.g. it restarted), send the host back to sign in. */
function handleAuthError(error: string, onSignedOut: () => void) {
  if (/sign in/i.test(error)) {
    signOut();
    onSignedOut();
    return true;
  }
  return false;
}

// ---------- /host ----------

export function HostHome() {
  const [signedIn, setSignedIn] = useState(hasToken());
  return signedIn ? <Dashboard onSignedOut={() => setSignedIn(false)} /> : <Login onSignedIn={() => setSignedIn(true)} />;
}

function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error ?? 'Sign in failed.');
      storage.set('hostToken', data.token);
      reconnectWithAuth();
      onSignedIn();
    } catch (err) {
      setError((err as Error).message === 'Failed to fetch' ? 'Cannot reach the server.' : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="host-page">
      <form className="card login" onSubmit={submit}>
        <Logo size="lg" />
        <h1>Host sign in</h1>
        <label className="field">
          <span>Admin password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-big" disabled={busy || !password} aria-busy={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <Link to="/" className="muted small">
          <IconArrowLeft /> Back to join page
        </Link>
      </form>
    </div>
  );
}

const AUTO_LABEL: Partial<Record<Phase, (s: number, isLast: boolean) => string>> = {
  locked: (s) => `Answer in ${s}s`,
  reveal: (s, isLast) => (isLast ? `Round results in ${s}s` : `Next question in ${s}s`),
};

const PHASE_LABEL: Record<Phase, string> = {
  lobby: 'In lobby',
  question: 'Question live',
  locked: 'Answers locked',
  reveal: 'Answer revealed',
  leaderboard: 'Leaderboard',
  roundover: 'Round over',
  podium: 'Finished',
};

function Dashboard({ onSignedOut }: { onSignedOut: () => void }) {
  const navigate = useNavigate();
  const connected = useConnected();
  const [events, setEvents] = useState<{ code: string; players: number; phase: Phase }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useOnConnect(() => {
    void request('host:list').then((res) => {
      if (res.ok) setEvents(res.events);
      else if (!handleAuthError(res.error, onSignedOut)) setError(res.error);
    });
  }, []);

  async function create() {
    const res = await request('host:create');
    if (res.ok) navigate(`/host/${res.code}`);
    else if (!handleAuthError(res.error, onSignedOut)) setError(res.error);
  }

  return (
    <div className="host-page">
      <ConnectionBanner connected={connected} />
      <header className="host-head">
        <Logo />
        <nav>
          <Link to="/highscores">High scores</Link>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              signOut();
              onSignedOut();
            }}
          >
            Sign out
          </button>
        </nav>
      </header>
      <main className="host-dash">
        <section className="card">
          <h1>Run a trivia night</h1>
          <p className="muted">
            Create an event, put the big screen on a TV or projector, and players join by scanning the QR code.
          </p>
          <button className="btn btn-primary btn-big" onClick={create}>
            <IconPlus /> Create new event
          </button>
          {error && <p className="error">{error}</p>}
        </section>
        <section className="card">
          <h2>Active events</h2>
          {events === null ? (
            <div className="spinner" />
          ) : events.length === 0 ? (
            <p className="muted">No events running.</p>
          ) : (
            <ul className="event-list">
              {events.map((e) => (
                <li key={e.code}>
                  <Link to={`/host/${e.code}`}>
                    <strong className="mono">{e.code}</strong>
                    <span>{PHASE_LABEL[e.phase]}</span>
                    <span className="muted">
                      {e.players} {e.players === 1 ? 'player' : 'players'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

// ---------- /host/:code ----------

export function ControlPanel() {
  const code = (useParams().code ?? '').toUpperCase();
  const navigate = useNavigate();
  const connected = useConnected();
  const [view, setView] = useState<EventView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!hasToken()) navigate('/host');
  }, [navigate]);

  useOnConnect(() => {
    void request('host:attach', code).then((res) => {
      if (!res.ok && !handleAuthError(res.error, () => navigate('/host'))) setError(res.error);
    });
  }, [code]);

  useEffect(() => {
    const onState = (v: EventView) => v.code === code && setView(v);
    const onClosed = () => setClosed(true);
    socket.on('event:state', onState);
    socket.on('event:closed', onClosed);
    return () => {
      socket.off('event:state', onState);
      socket.off('event:closed', onClosed);
    };
  }, [code]);

  async function act(action: HostAction) {
    setBusy(true);
    setError(null);
    const res = await request('host:action', code, action);
    setBusy(false);
    if (!res.ok && !handleAuthError(res.error, () => navigate('/host'))) setError(res.error);
  }

  async function closeEvent() {
    if (!confirm(`End event ${code}? Everyone will be disconnected.`)) return;
    await request('host:close', code);
    navigate('/host');
  }

  if (closed) {
    return (
      <div className="host-page">
        <Centered>
          <h1>Event {code} has ended.</h1>
          <Link className="btn btn-primary" to="/host">
            Back to events
          </Link>
        </Centered>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="host-page">
        <Centered>
          {error ? (
            <>
              <p className="error">{error}</p>
              <Link to="/host">Back to events</Link>
            </>
          ) : (
            <div className="spinner" />
          )}
        </Centered>
      </div>
    );
  }

  const joinUrl = `${window.location.origin}/join?code=${code}`;

  return (
    <div className="host-page">
      <ConnectionBanner connected={connected} />
      <header className="host-head">
        <Link to="/host" className="muted">
          <IconArrowLeft /> Events
        </Link>
        <span className="host-code">
          <span className="muted small">Code</span> <strong className="mono">{code}</strong>
        </span>
        <span className={`phase-pill phase-${view.phase}`}>{PHASE_LABEL[view.phase]}</span>
        <nav>
          <a className="btn btn-sm" href={`/screen/${code}`} target="_blank" rel="noreferrer">
            Open big screen <IconExternal />
          </a>
          <button className="btn btn-sm btn-ghost" onClick={() => navigator.clipboard?.writeText(joinUrl)}>
            <IconCopy /> Copy join link
          </button>
          <button className="btn btn-sm btn-danger" onClick={closeEvent}>
            End event
          </button>
        </nav>
      </header>
      <main className="control">
        <section className="control-main">
          {view.phase === 'lobby' || view.phase === 'podium' ? (
            <SetupForm view={view} busy={busy} onStart={(settings) => act({ type: 'start', settings })} onLobby={() => act({ type: 'lobby' })} />
          ) : view.phase === 'roundover' ? (
            <RoundOverControls view={view} busy={busy} act={act} />
          ) : (
            <LiveControls view={view} busy={busy} act={act} />
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>
        <aside className="card control-players">
          <h2>
            Players <span className="muted">({view.players.length})</span>
          </h2>
          {view.players.length === 0 && <p className="muted small">Nobody yet. Open the big screen so people can scan in.</p>}
          <ul>
            {view.players.map((p, i) => (
              <li key={p.id} className={p.connected ? '' : 'offline'}>
                <span className="muted">{i + 1}</span>
                <span className="cp-name" title={p.connected ? 'Connected' : 'Disconnected'}>
                  <i className={`dot ${p.connected ? 'dot-on' : ''}`} />
                  <span className="cp-name-text" title={p.name}>
                    {p.name}
                  </span>
                </span>
                <span className="mono">{p.score.toLocaleString()}</span>
                <button
                  className="icon-btn icon-btn-sm"
                  title={`Remove ${p.name}`}
                  aria-label={`Remove ${p.name}`}
                  onClick={() => confirm(`Remove ${p.name} from the game?`) && act({ type: 'kick', playerId: p.id })}
                >
                  <IconCross />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}

const MAX_ROUNDS = 6;
const newRound = (): RoundPlan => ({ category: 'any', difficulty: 'any', count: 5, seconds: 20 });

/** Last plan from this browser; older saved settings (one round, no `rounds`) become a one-round plan. */
function savedPlan(): GameSettings | null {
  const saved = storage.getJSON<Partial<GameSettings> & Partial<RoundPlan>>('lastSettings');
  if (!saved) return null;
  if (Array.isArray(saved.rounds) && saved.rounds.length) return { rounds: saved.rounds, auto: saved.auto ?? true };
  if (saved.count) {
    const { category = 'any', difficulty = 'any', count, seconds = 20 } = saved;
    return { rounds: [{ category, difficulty, count, seconds }], auto: saved.auto ?? true };
  }
  return null;
}

function SetupForm({
  view,
  busy,
  onStart,
  onLobby,
}: {
  view: EventView;
  busy: boolean;
  onStart: (s: GameSettings) => void;
  onLobby: () => void;
}) {
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [settings, setSettings] = useState<GameSettings>(
    () => view.settings ?? savedPlan() ?? { rounds: [newRound(), newRound(), newRound()], auto: true },
  );

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then(setCategories)
      .catch(() => {});
  }, []);

  /** Questions in the bank for one round's type, topic and difficulty (other rounds may use some of them). */
  const availableFor = (r: RoundPlan) =>
    (r.category === 'any' ? categories : categories.filter((c) => c.name === r.category)).reduce(
      (n, c) =>
        n +
        (r.type === 'hottakes'
          ? c.hotTakes
          : r.difficulty === 'any'
            ? c.counts.easy + c.counts.medium + c.counts.hard
            : c.counts[r.difficulty]),
      0,
    );
  /** The topics a round can use: those with questions of its type. */
  const topicsFor = (r: RoundPlan) =>
    categories.filter((c) => (r.type === 'hottakes' ? c.hotTakes > 0 : c.counts.easy + c.counts.medium + c.counts.hard > 0));
  const total = settings.rounds.reduce((n, r) => n + r.count, 0);
  const bank = useMemo(
    () => categories.reduce((n, c) => n + c.counts.easy + c.counts.medium + c.counts.hard + c.hotTakes, 0),
    [categories],
  );
  const empty = categories.length > 0 && settings.rounds.some((r) => availableFor(r) === 0);

  const setRound = (i: number, patch: Partial<RoundPlan>) =>
    setSettings((s) => ({ ...s, rounds: s.rounds.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const addRound = () => setSettings((s) => ({ ...s, rounds: [...s.rounds, { ...(s.rounds.at(-1) ?? newRound()) }] }));
  const removeRound = (i: number) => setSettings((s) => ({ ...s, rounds: s.rounds.filter((_, j) => j !== i) }));

  function start(e: FormEvent) {
    e.preventDefault();
    const s = {
      ...settings,
      rounds: settings.rounds.map((r) => ({
        ...r,
        count: Math.max(1, Math.min(r.count, availableFor(r) || r.count)),
        theme: r.theme ?? suggestTheme(r.category),
      })),
    };
    storage.setJSON('lastSettings', s);
    onStart(s);
  }

  const n = settings.rounds.length;
  return (
    <form className="card setup" onSubmit={start}>
      <h1>{view.phase === 'podium' ? 'Game over. Play again?' : 'Plan the game'}</h1>
      {view.phase === 'podium' && (
        <p className="muted">
          Winner: <strong>{view.players[0]?.name ?? '—'}</strong> with {view.players[0]?.score.toLocaleString() ?? 0} points.
          Round scores are saved to High scores.
        </p>
      )}
      <ol className="round-plan">
        {settings.rounds.map((r, i) => (
          <li key={i} className="round-card">
            <div className="round-card-head">
              <h2>Round {i + 1}</h2>
              {n > 1 && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => removeRound(i)} aria-label={`Remove round ${i + 1}`}>
                  <IconCross /> Remove
                </button>
              )}
            </div>
            <div className="setup-grid">
              <label className="field">
                <span>Round type</span>
                <select
                  value={r.type ?? 'quiz'}
                  onChange={(e) =>
                    setRound(i, { type: e.target.value === 'hottakes' ? 'hottakes' : undefined, category: 'any', difficulty: 'any' })
                  }
                >
                  <option value="quiz">Quiz</option>
                  <option value="hottakes">Hot takes</option>
                </select>
              </label>
              <label className="field">
                <span>Category</span>
                <select
                  value={r.category}
                  onChange={(e) => setRound(i, { category: e.target.value, theme: suggestTheme(e.target.value) })}
                >
                  <option value="any">All categories</option>
                  {topicsFor(r).map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {r.type !== 'hottakes' && (
              <label className="field">
                <span>Difficulty</span>
                <select value={r.difficulty} onChange={(e) => setRound(i, { difficulty: e.target.value as Difficulty | 'any' })}>
                  <option value="any">Mixed</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              )}
              <label className="field">
                <span>
                  Questions <small className="muted">({availableFor(r)} in the bank)</small>
                </span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, Math.min(50, availableFor(r) || 50))}
                  value={r.count}
                  onChange={(e) => setRound(i, { count: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })}
                />
              </label>
              <label className="field">
                <span>Seconds per question</span>
                <select value={r.seconds} onChange={(e) => setRound(i, { seconds: Number(e.target.value) })}>
                  {[10, 15, 20, 30, 45, 60].map((sec) => (
                    <option key={sec} value={sec}>
                      {sec} seconds
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Big-screen background</span>
                <select value={r.theme ?? suggestTheme(r.category)} onChange={(e) => setRound(i, { theme: e.target.value as Theme })}>
                  {(Object.keys(THEME_LABELS) as Theme[]).map((t) => (
                    <option key={t} value={t}>
                      {THEME_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </li>
        ))}
      </ol>
      {n < MAX_ROUNDS && (
        <button type="button" className="btn btn-ghost add-round" onClick={addRound}>
          <IconPlus /> Add round {n + 1}
        </button>
      )}
      <label className="field">
        <span>Questions advance</span>
        <select value={settings.auto ? 'auto' : 'manual'} onChange={(e) => setSettings((s) => ({ ...s, auto: e.target.value === 'auto' }))}>
          <option value="auto">Automatically</option>
          <option value="manual">When I press Next</option>
        </select>
      </label>
      <p className="muted small">
        {n} {n === 1 ? 'round' : 'rounds'}, {total} questions. No question repeats in a game.{' '}
        {settings.auto ? 'Questions move on by themselves; you start each round. ' : ''}
        {bank > 0 && total > bank ? `Your bank has ${bank} questions, so later rounds may be shorter.` : ''}
      </p>
      <div className="setup-actions">
        <button className="btn btn-primary btn-big" disabled={busy || view.players.length === 0 || empty}>
          <IconPlay /> Start round 1
        </button>
        {view.phase === 'podium' && (
          <button type="button" className="btn btn-ghost" onClick={onLobby}>
            Back to lobby screen
          </button>
        )}
      </div>
      {view.players.length === 0 && <p className="muted small">Waiting for at least one player to join.</p>}
      {empty && <p className="error">A round has no matching questions. Pick another category or difficulty.</p>}
    </form>
  );
}

/** Between rounds: the round's winner and standings, and the button that starts the next round (or the final). */
function RoundOverControls({ view, busy, act }: { view: EventView; busy: boolean; act: (a: HostAction) => void }) {
  const round = view.round!;
  const last = round.number >= round.total;
  const winners = view.roundWinners[round.number - 1];
  const next = view.settings?.rounds[round.number];
  const byRound = [...view.players].sort((a, b) => b.roundScore - a.roundScore || a.name.localeCompare(b.name)).slice(0, 5);
  const label = last ? 'Show the final results' : `Start round ${round.number + 1}${next ? `: ${categoryLabel(next.category)}` : ''}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea, button')) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (!busy) act({ type: 'next' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="card live">
      <div className="live-top">
        <span>
          Round <strong>{round.number}</strong> of {round.total} is over
        </span>
        <span className="muted">{categoryLabel(round.category)}</span>
      </div>
      <h1 className="live-q">
        {winners?.names.length
          ? `${winners.names.join(' and ')} ${winners.names.length > 1 ? 'share' : 'wins'} the round`
          : 'Nobody scored this round'}
      </h1>
      <ol className="live-choices">
        {byRound.map((p, i) => (
          <li key={p.id}>
            <span className="tile-letter">{i + 1}</span>
            {p.name}
            <span className="choice-count">
              +{p.roundScore.toLocaleString()} · {p.score.toLocaleString()} total
            </span>
          </li>
        ))}
      </ol>
      <div className="live-actions">
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => act({ type: 'next' })}>
          {label} <IconArrowRight />
        </button>
      </div>
      <p className="muted small">The screens stay on the round results until you continue. Take a break if the room needs one.</p>
    </div>
  );
}

function LiveControls({ view, busy, act }: { view: EventView; busy: boolean; act: (a: HostAction) => void }) {
  const q = view.question!;
  const msLeft = useCountdown(q, view.phase === 'question');
  const isLast = q.index + 1 >= q.total;
  const connectedCount = view.players.filter((p) => p.connected).length;
  const auto = view.settings?.auto ?? false;
  const nextIn = useNextIn(view.nextInMs, `${view.phase}:${questionKey(q)}`);

  const primary: { label: string; action: HostAction } = (() => {
    if (auto && view.phase === 'reveal') {
      return { label: isLast ? 'Show round results now' : 'Next question now', action: { type: 'next' } };
    }
    switch (view.phase) {
      case 'question':
      case 'locked':
        return { label: 'Reveal answer', action: { type: 'reveal' } };
      case 'reveal':
        return { label: 'Show leaderboard', action: { type: 'leaderboard' } };
      default:
        return { label: isLast ? 'Show round results' : 'Next question', action: { type: 'next' } };
    }
  })();

  // Space / Enter / → triggers the main button, so a host can run the show from a keyboard or clicker.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea, button')) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (!busy) act(primary.action);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="card live">
      <div className="live-top">
        <span>
          {q.rounds > 1 && (
            <>
              Round <strong>{q.round}</strong> of {q.rounds} ·{' '}
            </>
          )}
          Question <strong>{q.index + 1}</strong> of {q.total}
        </span>
        <span className="muted">
          {categoryLabel(q.category)} · {difficultyLabel(q.difficulty)}
        </span>
      </div>
      <h1 className="live-q">{q.text}</h1>
      <ol className="live-choices">
        {q.choices.map((c, i) => (
          <li key={i} className={i === view.hostAnswer ? 'is-answer' : ''}>
            <span className="tile-letter">{LETTERS[i]}</span>
            {c}
            {i === view.hostAnswer && <span className="answer-tag">Answer</span>}
            {view.reveal && <span className="choice-count">{view.reveal.counts[i]}</span>}
          </li>
        ))}
      </ol>
      <div className="live-status">
        <ScoreBug
          tab={`Q${q.index + 1}/${q.total}`}
          msLeft={view.phase === 'question' ? msLeft : undefined}
          seconds={view.phase === 'question' ? q.seconds : undefined}
          speedScores={!q.hotTake}
          status={nextIn !== null ? AUTO_LABEL[view.phase]?.(nextIn, isLast) ?? PHASE_LABEL[view.phase] : PHASE_LABEL[view.phase]}
        />
        <span>
          <strong>{view.answeredCount}</strong> / {connectedCount} answered
        </span>
      </div>
      <div className="live-actions">
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => act(primary.action)}>
          {primary.label} <IconArrowRight />
        </button>
        {view.phase === 'question' && (
          <button className="btn" disabled={busy} onClick={() => act({ type: 'lock' })}>
            Stop the clock
          </button>
        )}
        {view.phase !== 'podium' && (auto || view.phase !== 'leaderboard') && (
          <button className="btn" disabled={busy} onClick={() => act({ type: 'auto', on: !auto })}>
            {auto ? (
              <>
                <IconPause /> Pause auto-play
              </>
            ) : (
              <>
                <IconPlay /> Resume auto-play
              </>
            )}
          </button>
        )}
        {!auto && view.phase === 'reveal' && (
          <button className="btn" disabled={busy} onClick={() => act({ type: 'next' })}>
            {isLast ? 'Skip to round results' : 'Skip to next question'}
          </button>
        )}
      </div>
      <p className="muted small">
        {auto
          ? 'Auto-play is on: questions move on by themselves, and you start each round. Pausing stops after the current answer.'
          : 'Tip: press Space or → to do the main action.'}
      </p>
    </div>
  );
}
