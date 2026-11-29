import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { PlayerView, RoundResult } from '../../../shared/types.ts';
import {
  AnswerTile,
  bugTab,
  categoryLabel,
  Centered,
  ConnectionBanner,
  CountUp,
  FlipCard,
  Logo,
  Move,
  MuteToggle,
  questionKey,
  PODIUM_FLIP_AT,
  ScoreBug,
  TowerSlice,
  useCountdown,
  useNextIn,
} from '../components/common.tsx';
import { IconCheck, IconCross, IconDash } from '../components/icons.tsx';
import { request, socket, useConnected, useOnConnect } from '../socket.ts';
import { play, PHONE_CUES, PHONE_GAIN, preloadSounds, unlockAudio, vibrate } from '../sound.ts';
import { suggestTheme } from '../themes.ts';
import { storage } from '../storage.ts';

interface Session {
  code: string;
  rejoinKey: string;
}

const SESSION_KEY = 'playerSession';

export default function PlayerApp() {
  const [params] = useSearchParams();
  const connected = useConnected();
  const [session, setSession] = useState<Session | null>(() => storage.getJSON<Session>(SESSION_KEY));
  const [view, setView] = useState<PlayerView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // A QR code for a different game than the one stored means the player wants the new game.
  const urlCode = params.get('code')?.toUpperCase() ?? '';
  useEffect(() => {
    if (urlCode && session && session.code !== urlCode) leave(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlCode]);

  function leave(tellServer: boolean, message: string | null = null) {
    if (tellServer) socket.emit('player:leave');
    storage.remove(SESSION_KEY);
    setSession(null);
    setView(null);
    setNotice(message);
  }

  // Rejoin after refresh / reconnect.
  useOnConnect(() => {
    if (!session) return;
    void request('player:rejoin', session).then((res) => {
      if (!res.ok) leave(false, res.error);
    });
  }, [session?.rejoinKey]);

  useEffect(() => {
    const onState = (v: PlayerView) => setView(v);
    const onKicked = () => leave(false, 'The host removed you from the game.');
    const onClosed = () => leave(false, 'The host ended this event. Thanks for playing!');
    socket.on('player:state', onState);
    socket.on('player:kicked', onKicked);
    socket.on('event:closed', onClosed);
    return () => {
      socket.off('player:state', onState);
      socket.off('player:kicked', onKicked);
      socket.off('event:closed', onClosed);
    };
  }, []);

  let body;
  if (!session) {
    body = (
      <JoinForm
        initialCode={urlCode}
        notice={notice}
        onJoined={(s) => {
          storage.setJSON(SESSION_KEY, s);
          setNotice(null);
          setSession(s);
        }}
      />
    );
  } else if (!view) {
    body = (
      <Centered>
        <div className="spinner" />
        <p className="muted">Joining {session.code}…</p>
      </Centered>
    );
  } else {
    body = <GameView view={view} onLeave={() => leave(true)} />;
  }

  // The round's world as a still glow behind the phone (no motion, nothing to download).
  const world = view?.round && view.phase !== 'lobby' && view.phase !== 'podium' ? (view.round.theme ?? suggestTheme(view.round.category)) : null;
  return (
    <div className="phone">
      {world && <div key={world} className="phone-world" data-world={world} aria-hidden />}
      <ConnectionBanner connected={connected} />
      {body}
    </div>
  );
}

function JoinForm({
  initialCode,
  notice,
  onJoined,
}: {
  initialCode: string;
  notice: string | null;
  onJoined: (s: Session) => void;
}) {
  const [code, setCode] = useState(initialCode);
  // One name, no spaces, up to 12 characters (an older saved name is trimmed to fit).
  const [name, setName] = useState(cleanNameInput(storage.get('playerName') ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    unlockAudio();
    setBusy(true);
    setError(null);
    const res = await request('player:join', { code: code.trim().toUpperCase(), name });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    storage.set('playerName', name.trim());
    onJoined({ code: code.trim().toUpperCase(), rejoinKey: res.rejoinKey });
  }

  return (
    <form className="join" onSubmit={submit}>
      <div className="join-head">
        <Logo size="lg" />
        <p className="join-tag">Live trivia. Same question, same second, wherever you are.</p>
      </div>
      {notice && <p className="notice">{notice}</p>}
      <label className="field">
        <span>Game code</span>
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="ABC123"
          autoCapitalize="characters"
          autoComplete="off"
          inputMode="text"
          required
        />
      </label>
      <label className="field">
        <span>
          Your name <small className="muted">one name, up to 12 letters</small>
        </span>
        <input
          value={name}
          onChange={(e) => setName(cleanNameInput(e.target.value))}
          maxLength={12}
          placeholder="e.g. Neema"
          autoComplete="nickname"
          required
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-big" disabled={busy || code.length < 6 || !name.trim()} aria-busy={busy}>
        {busy ? 'Joining…' : 'Join game'}
      </button>
      <nav className="join-links">
        <Link to="/highscores">High scores</Link>
        <Link to="/host">Host a game</Link>
        <Link to="/credits">Sound credits</Link>
      </nav>
    </form>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Your row of the timing tower, pinned to the top of the phone for the whole game. */
/** What the name box accepts: one name (spaces are dropped as you type), at most 12 characters. */
const cleanNameInput = (raw: string) => raw.replace(/\s+/g, '').slice(0, 12);

function YouBar({ view, showPlace, placeAfterChampion = false }: { view: PlayerView; showPlace: boolean; placeAfterChampion?: boolean }) {
  const { me } = view;
  const place = `P${me.rank}`;
  return (
    <header className="you">
      <span className="you-pos" aria-label={showPlace ? `Place ${me.rank}` : undefined}>
        {!showPlace ? '—' : placeAfterChampion ? <span className="after-champion">{place}</span> : place}
      </span>
      <span className="you-name">{me.name}</span>
      <span className="you-score">
        <CountUp value={me.score} /> <small>pts</small>
      </span>
      <MuteToggle className="you-mute" />
    </header>
  );
}

/** The gap line under your row: what it takes to overtake the player above. */
function Chase({ view }: { view: PlayerView }) {
  if (view.above && view.above.gap === 0) {
    // Level on points: they're ahead on correct answers or speed (the tie-break).
    return (
      <p className="chase">
        Level with <strong>{view.above.name}</strong>. Answer faster to pass them.
      </p>
    );
  }
  if (view.above) {
    return (
      <p className="chase">
        <strong>+{view.above.gap.toLocaleString()}</strong> to catch {view.above.name}
      </p>
    );
  }
  if (view.me.score > 0) return <p className="chase chase-lead">You're leading</p>;
  return null;
}

/** Your own result for the round that just ended (GAME_UX.md section 11). */
function RoundCard({ result: r }: { result: RoundResult }) {
  const won = r.place === 1 && r.points > 0;
  const shared = won && r.winners.names.length > 1;
  return (
    <div className="round-card-phone">
      <div className={`final-plate wipe ${won ? 'final-plate-win' : ''}`}>
        {won && <span className="winner-sweep" aria-hidden />}
        <span className="final-pos">P{r.place}</span>
        <span className="final-label">
          <strong>{won ? (shared ? 'You share the round' : 'You won the round') : 'This round'}</strong>
          {plural(r.points, 'point', 'points')} · {categoryLabel(r.category)}
        </span>
      </div>
      {!won && r.winners.names.length > 0 && (
        <p className="round-winner-line">
          Round winner: <strong>{r.winners.names.join(' and ')}</strong>
        </p>
      )}
      <dl className={`round-stats ${r.type === 'hottakes' ? 'round-stats-3' : ''}`}>
        {r.type === 'hottakes' ? (
          <>
            <div>
              <dt>With the crowd</dt>
              <dd>
                {r.withCrowd}/{r.questions}
              </dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd>{r.points}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>Correct</dt>
              <dd>
                {r.correct}/{r.questions}
              </dd>
            </div>
            <div>
              <dt>Best streak</dt>
              <dd>{r.bestStreak}</dd>
            </div>
            <div>
              <dt>Fastest</dt>
              <dd>{r.fastestMs === null ? '—' : `${(r.fastestMs / 1000).toFixed(1)}s`}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Overall</dt>
          <dd className={r.placesGained > 0 ? 'went-up' : r.placesGained < 0 ? 'went-down' : undefined}>
            {r.placesGained !== 0 && <span className="from-place">P{r.overallRank + r.placesGained}→</span>}P{r.overallRank}
            {r.placesGained !== 0 && <span className="visually-hidden">{r.placesGained > 0 ? ', up' : ', down'}</span>}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function GameView({ view, onLeave }: { view: PlayerView; onLeave: () => void }) {
  const { phase, me, question, myAnswer, result } = view;
  const msLeft = useCountdown(question, phase === 'question');
  const qKey = questionKey(question);
  const nextIn = useNextIn(view.nextInMs, `${phase}:${qKey}`);
  const [pending, setPending] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const flashedFor = useRef('');
  // Place when the current question started, so the result can show places gained or lost.
  const placeAtStart = useRef<{ key: string; rank: number; meaningful: boolean } | null>(null);

  if (phase === 'question' && question && placeAtStart.current?.key !== qKey) {
    // Before anyone has scored everyone is tied first, so a "drop" from there would mean nothing.
    placeAtStart.current = { key: qKey, rank: me.rank, meaningful: me.score > 0 || view.above !== null };
  }

  // Load this phone's few sounds while waiting in the lobby, so none waits on the network later.
  useEffect(() => preloadSounds(PHONE_CUES), []);

  // Once per reveal: your result as a buzz and a quiet personal cue, then an accent if you moved up.
  useEffect(() => {
    if (phase === 'reveal' && result && question && flashedFor.current !== qKey) {
      flashedFor.current = qKey;
      if (result.correctIndex === null) {
        // a hot take: no right or wrong, just a light nudge if you took a side
        if (myAnswer !== null) {
          vibrate(40);
          play('correct', { gain: PHONE_GAIN * 0.8 });
        }
      } else {
        vibrate(result.correct ? [60, 40, 60] : 250);
        play(result.correct ? 'correct' : 'wrong', { gain: PHONE_GAIN });
      }
      const start = placeAtStart.current;
      if (start?.meaningful && start.key === qKey && me.rank < start.rank) {
        play('overtake', { gain: PHONE_GAIN, delay: 0.7 });
      }
    }
  }, [phase, result, question, me.rank]);

  // End of a round: the round winner hears a quiet reward (once per round).
  const roundCuedFor = useRef(0);
  useEffect(() => {
    const rr = view.roundResult;
    if (phase !== 'roundover' || !rr || roundCuedFor.current === rr.round) return;
    roundCuedFor.current = rr.round;
    if (rr.place === 1 && rr.points > 0) play('correct', { gain: PHONE_GAIN, delay: 0.4 });
  }, [phase, view.roundResult]);

  // Final result: the winner hears the victory sting as their card turns; the top three a reward as
  // theirs turns; everyone else a dignified "game over" once the champion is shown.
  const finalPlayed = useRef(false);
  useEffect(() => {
    if (phase !== 'podium') {
      finalPlayed.current = false; // ready for the next game
      return;
    }
    if (finalPlayed.current) return;
    finalPlayed.current = true;
    const rank = me.rank as 1 | 2 | 3;
    if (me.rank === 1) play('victory', { gain: PHONE_GAIN * 1.4, delay: PODIUM_FLIP_AT[1] + 0.25 });
    else if (me.rank <= 3) play('correct', { gain: PHONE_GAIN, delay: PODIUM_FLIP_AT[rank] + 0.25 });
    else play('defeat', { gain: PHONE_GAIN, delay: PODIUM_FLIP_AT[1] + 0.9 });
  }, [phase, me.rank]);

  useEffect(() => {
    setPending(null);
    setError(null);
  }, [qKey]);

  async function answer(i: number) {
    if (pending !== null || myAnswer !== null) return;
    setPending(i);
    vibrate(30);
    play('lockin', { gain: PHONE_GAIN });
    const res = await request('player:answer', i);
    if (!res.ok) {
      setError(res.error);
      setPending(null);
    }
  }

  // Before anyone has scored, everyone is "first"; hide the place until it means something.
  const placeMeaningful = me.score > 0 || view.above !== null;

  if (phase === 'lobby') {
    return (
      <>
        <YouBar view={view} showPlace={false} />
        <Centered className="phone-wait">
          <h1 className="big-word wipe">You're in</h1>
          <p>Waiting for the host to start the show.</p>
          <p className="muted">{plural(view.playerCount, 'player', 'players')} on the start list</p>
          <button className="btn btn-ghost" onClick={onLeave}>
            Leave game
          </button>
        </Centered>
      </>
    );
  }

  if (view.standings) {
    const title = me.rank === 1 ? 'Champion' : me.rank <= 3 ? 'On the podium' : 'Well played';
    // At the final, a top-three card stays face down until the big screen turns that place,
    // and the standings wait for the champion, so no phone spoils the reveal in the room.
    const flipAt = phase === 'podium' && me.rank <= 3 ? PODIUM_FLIP_AT[me.rank as 1 | 2 | 3] : null;
    const rr = view.roundResult;
    const plate = (
      <div className={`final-plate ${flipAt === null ? 'wipe' : 'flipcard-front'} ${me.rank === 1 ? 'final-plate-win' : ''}`}>
        {me.rank === 1 && <span className="winner-sweep" aria-hidden />}
        <span className="final-pos">P{me.rank}</span>
        <span className="final-label">
          <strong>{title}</strong>
          {plural(me.score, 'point', 'points')} · {plural(view.playerCount, 'player', 'players')}
        </span>
      </div>
    );
    return (
      <>
        <YouBar view={view} showPlace placeAfterChampion={phase === 'podium'} />
        <div className="phone-final">
          <h1 className="final-title">
            {phase === 'podium' ? 'Final result' : rr && rr.rounds > 1 ? `Round ${rr.round} of ${rr.rounds}` : 'Round over'}
          </h1>
          {phase === 'roundover' && rr ? (
            <RoundCard result={rr} />
          ) : flipAt === null ? (
            plate
          ) : (
            <FlipCard at={flipAt} back={<span className="flipcard-pos">Top three…</span>}>
              {plate}
            </FlipCard>
          )}
          <div className={phase === 'podium' ? 'after-champion' : undefined}>
          <h2 className="final-standings-title">{phase === 'roundover' && rr && rr.rounds > 1 ? 'Overall standings' : 'Standings'}</h2>
          <ol className="tower tower-compact">
            {view.standings.map((r, i) => (
              <li
                key={`${r.rank}-${r.name}`}
                className={`tower-row ${r.rank === 1 ? 'tower-lead' : ''} ${r.me ? 'tower-me' : ''} ${r.me && i >= 10 ? 'tower-gapped' : ''}`}
                style={{ animationDelay: `${i * 40}ms` }}
                aria-current={r.me ? 'true' : undefined}
              >
                <span className="tower-pos">{r.rank}</span>
                <span className="tower-name">
                  {r.name}
                  {r.me && <span className="tower-you">You</span>}
                </span>
                <span className="tower-score">{r.score.toLocaleString()}</span>
              </li>
            ))}
          </ol>
          </div>
          <p className="muted small">
            {phase === 'podium'
              ? 'Stay here. The host may start another game.'
              : rr && rr.round < rr.rounds
                ? `Waiting for the host to start round ${rr.round + 1}.`
                : 'Look up. The final results are coming.'}
          </p>
        </div>
      </>
    );
  }

  if (phase === 'podium') {
    return (
      <>
        <YouBar view={view} showPlace />
        <Centered className="phone-wait">
          <h1 className="big-word">Final result</h1>
          <p className="muted">Stay here. The host may start another round.</p>
        </Centered>
      </>
    );
  }

  if ((phase === 'reveal' || phase === 'leaderboard') && result && question) {
    const answered = myAnswer !== null;
    const isLast = question.index + 1 >= question.total;
    const hotTake = result.correctIndex === null;
    const tone = hotTake ? (answered ? 'take' : 'none') : result.correct ? 'good' : answered ? 'bad' : 'none';
    const start = placeAtStart.current;
    const moved = start && start.key === qKey && start.meaningful ? start.rank - me.rank : 0;
    return (
      <>
        <div className="phone-result">
          {hotTake ? (
            <>
              {/* A hot take: how much of the room went your way. No right or wrong. */}
              <div className={`verdict verdict-${tone} verdict-hottake wipe`}>
                <h1 className="verdict-word">{answered ? `${result.sharePct ?? 0}%` : 'No take'}</h1>
                {answered && <span className="verdict-points">+{result.points}</span>}
              </div>
              {answered && myAnswer !== null && (
                <p className="verdict-answer">
                  of the room went with <strong>{question.choices[myAnswer]}</strong>
                </p>
              )}
            </>
          ) : (
            <>
              <div className={`verdict verdict-${tone} wipe`}>
                <span className="verdict-icon">{result.correct ? <IconCheck /> : answered ? <IconCross /> : <IconDash />}</span>
                <h1 className="verdict-word">{result.correct ? 'Correct' : answered ? 'Wrong' : 'No answer'}</h1>
                {result.correct && <span className="verdict-points">+{result.points.toLocaleString()}</span>}
              </div>
              {!result.correct && result.correctIndex !== null && (
                <p className="verdict-answer">
                  Answer: <strong>{question.choices[result.correctIndex]}</strong>
                </p>
              )}
            </>
          )}
          <div className="standing">
            <span className="standing-pos">{placeMeaningful ? `P${me.rank}` : 'Level'}</span>
            <Move by={moved} />
            <span className="standing-of">
              {placeMeaningful ? `of ${view.playerCount}` : `all ${plural(view.playerCount, 'player', 'players')} tied`}
            </span>
          </div>
          <div className="slice-block">
            <TowerSlice rows={view.nearby} moved={moved} />
            <Chase view={view} />
          </div>
          {me.streak >= 2 && <p className="streak-line">{me.streak} in a row</p>}
          {phase === 'reveal' && nextIn !== null && (
            <div className="next-plate" aria-live="polite">
              <span>{isLast ? 'Final standings' : 'Next question'}</span>
              <strong>{nextIn}</strong>
            </div>
          )}
        </div>
      </>
    );
  }

  if (!question) return <YouBar view={view} showPlace={placeMeaningful} />;


  const picked = myAnswer ?? pending;
  const locked = phase === 'locked' || msLeft <= 0;
  const closed = picked !== null || locked;

  return (
    <div className="play">
      <ScoreBug
        tab={bugTab(question)}
        msLeft={phase === 'question' ? msLeft : undefined}
        seconds={phase === 'question' ? question.seconds : undefined}
        speedScores={!question.hotTake}
        status="Time"
      />
      <div className="slice-block">
        <TowerSlice rows={view.nearby} />
        <Chase view={view} />
      </div>
      <section className="lower-third wipe" key={qKey}>
        <span className="lt-tab">{question.category}</span>
        <p className="lt-text">{question.text}</p>
      </section>
      <div className={`phone-tiles ${phase === 'locked' ? 'tiles-hold' : ''}`}>
        {question.choices.map((c, i) => (
          <AnswerTile
            key={i}
            index={i}
            text={c}
            state={picked === i ? 'picked' : closed ? 'muted' : 'idle'}
            onClick={() => answer(i)}
            disabled={closed}
          />
        ))}
      </div>
      <p className="play-status" aria-live="polite">
        {picked !== null
          ? myAnswer !== null
            ? 'Locked in. Wait for the reveal.'
            : 'Sending…'
          : locked
            ? "Time's up. Waiting for the reveal…"
            : question.hotTake
              ? 'Pick your take. No wrong answers.'
              : 'Tap your answer. Faster scores more.'}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
