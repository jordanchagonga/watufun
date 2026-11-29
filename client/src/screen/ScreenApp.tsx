import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { QRCodeSVG } from 'qrcode.react';
import type { CategoryInfo, EventView, PublicPlayer, Theme } from '../../../shared/types.ts';
import { suggestTheme } from '../themes.ts';
import { RoundBoard } from './RoundBoard.tsx';
import {
  AnswerTile,
  bugTab,
  categoryLabel,
  Centered,
  ConnectionBanner,
  CountUp,
  difficultyLabel,
  FlipCard,
  Leaderboard,
  Logo,
  Move,
  MuteToggle,
  PODIUM_FLIP_AT,
  previousPlaces,
  questionKey,
  ScoreBug,
  useCountdown,
  useFlip,
  useNextIn,
} from '../components/common.tsx';
import { request, socket, useConnected, useOnConnect } from '../socket.ts';
import { play, playJoin, preloadSounds, SCREEN_CUES, unlockAudio, type Playing } from '../sound.ts';

/** Join URL that phones on the same network can reach, even if this screen was opened on "localhost". */
function useJoinUrl(code: string): string {
  const [host, setHost] = useState(window.location.host);
  useEffect(() => {
    const { hostname, port } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') return;
    fetch('/api/info')
      .then((r) => r.json())
      .then((info: { lan: string[] }) => {
        if (info.lan[0]) setHost(`${info.lan[0]}${port ? `:${port}` : ''}`);
      })
      .catch(() => {});
  }, []);
  return `${window.location.protocol}//${host}/join?code=${code}`;
}

export default function ScreenApp() {
  const code = (useParams().code ?? '').toUpperCase();
  const connected = useConnected();
  const [view, setView] = useState<EventView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const joinUrl = useJoinUrl(code);
  const joinHost = joinUrl.replace(/^https?:\/\//, '').replace(/\/join\?code=.*/, '');

  useOnConnect(() => {
    void request('screen:watch', code).then((res) => {
      if (!res.ok) setError(res.error);
    });
  }, [code]);

  useEffect(() => {
    const onState = (v: EventView) => {
      setError(null);
      setView(v);
    };
    const onClosed = () => setError('This event has ended. Thanks for playing!');
    socket.on('event:state', onState);
    socket.on('event:closed', onClosed);
    return () => {
      socket.off('event:state', onState);
      socket.off('event:closed', onClosed);
    };
  }, []);

  useSounds(view, started);

  if (error) {
    return (
      <div className="stage">
        <Centered>
          <Logo size="lg" />
          <h1 className="stage-title">{error}</h1>
        </Centered>
      </div>
    );
  }

  return (
    <div className="stage">
      <Studio phase={view?.phase ?? 'lobby'} theme={worldFor(view)} />
      <ConnectionBanner connected={connected} />
      {!started && (
        <button
          className="stage-curtain"
          onClick={() => {
            unlockAudio();
            setStarted(true);
            document.documentElement.requestFullscreen?.().catch(() => {});
          }}
        >
          <Logo size="lg" />
          <span className="btn btn-primary btn-big">Start the show</span>
          <span className="muted">Turns on sound and full screen</span>
        </button>
      )}
      <header className="stage-head">
        <Logo />
        <span className="live-tag">Live</span>
        {view?.round && (
          <span className="stage-meta">
            {view.round.total > 1 && `Round ${view.round.number} of ${view.round.total} · `}
            {categoryLabel(view.round.category)} · {difficultyLabel(view.round.difficulty)}
          </span>
        )}
        <span className="stage-code">
          Join <strong>{joinHost}</strong>
          <span className="stage-code-plate">{code}</span>
        </span>
        <MuteToggle />
      </header>
      {view ? <Stage view={view} code={code} joinUrl={joinUrl} joinHost={joinHost} /> : <Centered><div className="spinner" /></Centered>}
    </div>
  );
}

/** The round's world; the lobby and the podium are home, in the studio. */
function worldFor(view: EventView | null): Theme {
  if (!view?.round || view.phase === 'lobby' || view.phase === 'podium') return 'studio';
  return view.round.theme ?? suggestTheme(view.round.category);
}

/**
 * The world behind the show (big screen only). Each round can have its own: the studio, space, earth,
 * a stadium or a Renaissance hall. A new world flies in with the round. All of them react to the game:
 * lights dim while answers are held, one flash on the reveal, a red glow in the last five seconds
 * (via :has on the clock) and a gold glow for results. Transform and opacity only.
 */
function Studio({ phase, theme }: { phase: string; theme: Theme }) {
  return (
    <div className="studio" data-phase={phase} data-world={theme} aria-hidden>
      <div className="world" key={theme}>
        {theme === 'studio' && <StudioWorld />}
        {theme === 'space' && <SpaceWorld />}
        {theme === 'earth' && <EarthWorld />}
        {theme === 'stadium' && <StadiumWorld />}
        {theme === 'history' && <HistoryWorld />}
        {theme === 'stage' && <StageWorld />}
      </div>
      <div className="studio-glow studio-glow-gold" />
      <div className="studio-glow studio-glow-urgent" />
      <div className="studio-flash" />
    </div>
  );
}

function StudioWorld() {
  return (
    <>
      <div className="studio-beam studio-beam-l" />
      <div className="studio-beam studio-beam-r" />
      <div className="studio-floor">
        <div className="studio-grid" />
      </div>
    </>
  );
}

/** Stars drifting toward the room past a planet on the horizon. */
function SpaceWorld() {
  return (
    <>
      <div className="space-nebula" />
      <div className="space-stars space-stars-1" />
      <div className="space-stars space-stars-2" />
      <div className="space-stars space-stars-3" />
      <div className="space-planet" />
    </>
  );
}

const MERIDIANS = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5];
const PARALLELS = [-60, -30, 0, 30, 60];
/** A wireframe globe turning slowly, rising from the bottom of the screen. */
function EarthWorld() {
  return (
    <>
      <div className="earth-glow" />
      <div className="globe">
        <div className="globe-spin">
          {MERIDIANS.map((deg) => (
            <i key={`m${deg}`} className="globe-line" style={{ transform: `rotateY(${deg}deg)` }} />
          ))}
          {PARALLELS.map((lat) => {
            const scale = Math.cos((lat * Math.PI) / 180);
            const y = -50 * Math.sin((lat * Math.PI) / 180);
            return (
              <i
                key={`p${lat}`}
                className="globe-line"
                style={{ transform: `translateY(${y}%) rotateX(90deg) scale(${scale})` }}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Floodlights over a striped pitch, with the crowd glowing at the far end. */
function StadiumWorld() {
  return (
    <>
      <div className="stadium-crowd" />
      <div className="studio-beam flood flood-1" />
      <div className="studio-beam flood flood-2" />
      <div className="studio-beam flood flood-3" />
      <div className="studio-beam flood flood-4" />
      <div className="studio-floor pitch">
        <div className="pitch-lines" />
      </div>
    </>
  );
}

const MOVERS = [1, 2, 3, 4, 5, 6];
/** A concert stage: a lighting rig, moving-head beams crossing through haze, a glossy floor and the crowd in front. */
function StageWorld() {
  return (
    <>
      <div className="stage-haze" />
      {MOVERS.map((n) => (
        <div key={n} className={`studio-beam mover mover-${n}`} />
      ))}
      <div className="stage-rig" />
      <div className="studio-floor stage-deck">
        <div className="studio-grid stage-deck-lines" />
      </div>
      <div className="stage-crowd" />
    </>
  );
}

/** A Renaissance hall in one-point perspective: marble floor, colonnades, light from high windows. */
function HistoryWorld() {
  return (
    <>
      <div className="hall-glow" />
      <div className="hall-wall hall-wall-l" />
      <div className="hall-wall hall-wall-r" />
      <div className="studio-beam shaft shaft-l" />
      <div className="studio-beam shaft shaft-r" />
      <div className="studio-floor marble">
        <div className="studio-grid marble-tiles" />
      </div>
    </>
  );
}

/** Show cues for phase changes. Each fires once per change; the countdown and podium handle their own. */
function useSounds(view: EventView | null, enabled: boolean) {
  const prev = useRef<EventView | null>(null);
  // Load and decode every big-screen sound while the lobby is up, so no cue ever waits on the network.
  useEffect(() => preloadSounds(SCREEN_CUES), []);
  useEffect(() => {
    const p = prev.current;
    prev.current = view;
    if (!enabled || !view || !p) return;
    if (view.players.length > p.players.length && view.phase === 'lobby') playJoin();
    if (view.phase === p.phase && questionKey(view.question) === questionKey(p.question)) return;
    if (view.phase === 'question') play(view.question?.index === 0 ? 'intro' : 'question');
    // No cue when answers close: the clock and the tilted-back bars show it, and the reveal
    // a moment later is the one big hit (host's call, 2026-11-23).
    else if (view.phase === 'reveal') play('reveal');
    else if (view.phase === 'leaderboard') play('transition');
    else if (view.phase === 'roundover') play('roundwin');
  }, [view, enabled]);
}

/** A choice's share of everyone who answered, in whole percent. */
const pct = (counts: number[], i: number) => {
  const total = counts.reduce((a, b) => a + b, 0);
  return total ? Math.round((100 * counts[i]) / total) : 0;
};

/** The last question of the round is on screen. */
const isRoundEnd = (view: EventView) => !!view.question && view.question.index + 1 >= view.question.total;


/** Category names for the reel. Loaded once; the reel simply doesn't spin if this fails. */
function useCategoryNames(): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((cats: CategoryInfo[]) => setNames(cats.map((c) => c.name)))
      .catch(() => {});
  }, []);
  return names;
}

interface Reel {
  /** "round:question", decided once per question. */
  key: string;
  /** Names the reel rolls through; the last one is the real category. Empty = no spin. */
  names: string[];
}

/**
 * Decides once per question whether the category reel spins: only when the category changes,
 * so it marks a new topic rather than playing every time.
 */
function useReel(view: EventView, allNames: string[]): Reel | null {
  const last = useRef<{ category: string | null; reel: Reel | null }>({ category: null, reel: null });
  const q = view.question;
  if (!q) return null;
  const key = questionKey(q);
  if (last.current.reel?.key !== key) {
    const others = allNames.filter((n) => n !== q.category);
    // rotate by question number so the order varies but stays stable across re-renders
    const rolled = others.map((_, i) => others[(i + q.index) % others.length]).slice(0, 5);
    const spin = q.category !== last.current.category && rolled.length > 0;
    last.current = { category: q.category, reel: { key, names: spin ? [...rolled, q.category] : [] } };
  }
  return last.current.reel;
}

function Stage({ view, code, joinUrl, joinHost }: { view: EventView; code: string; joinUrl: string; joinHost: string }) {
  const reel = useReel(view, useCategoryNames());
  switch (view.phase) {
    case 'lobby':
      return <Lobby view={view} code={code} url={joinUrl} host={joinHost} />;
    case 'question':
    case 'locked':
    case 'reveal':
      // The tower sits beside the questions for the whole round, so its rows can slide at each reveal.
      return (
        <div className="stage-split">
          <QuestionStage view={view} reel={reel} />
          <LiveTower view={view} />
        </div>
      );
    case 'leaderboard':
      return (
        <main className="stage-main stage-board">
          <div className="board-head wipe">
            <h1 className="stage-title">Standings</h1>
            <p className="stage-sub">
              {view.round && view.round.total > 1 ? `Round ${view.round.number} · ` : ''}
              After question {(view.question?.index ?? 0) + 1} of {view.question?.total}
            </p>
          </div>
          <Leaderboard players={view.players} />
        </main>
      );
    case 'roundover':
      return <RoundBoard view={view} />;
    case 'podium':
      return <PodiumStage players={view.players} winners={view.roundWinners} />;
  }
}

/**
 * Draws the reveal's effects once, invisibly, while the lobby is up: the turning answer bar, the floor
 * flash, the tower's moving row and its badge. The graphics card prepares its drawing work the first time
 * it sees each effect, which stalled the first reveal of a game for a quarter of a second; doing it here,
 * where nobody is watching, keeps the first reveal smooth.
 */
function GpuWarmUp() {
  return (
    <div className="gpu-warm" aria-hidden>
      <div className="qstage-tiles">
        <AnswerTile index={0} text="Ready" state="correct" count={2} maxCount={2} />
        <AnswerTile index={1} text="Ready" state="dim" count={1} maxCount={2} />
      </div>
      <div className="studio-flash gpu-warm-flash" />
      <ol className="tower live-tower-list">
        <li className="tower-row tower-lead gpu-warm-row">
          <span className="tower-pos">1</span>
          <span className="tower-name">Ready</span>
          <span className="tower-move">
            <Move by={2} />
          </span>
          <span className="tower-score">0</span>
        </li>
      </ol>
    </div>
  );
}

function Lobby({ view, code, url, host }: { view: EventView; code: string; url: string; host: string }) {
  return (
    <main className="stage-main lobby">
      <GpuWarmUp />
      <section className="lobby-join wipe">
        <div className="qr">
          <QRCodeSVG value={url} size={320} marginSize={2} bgColor="#ffffff" fgColor="#0b0b0d" />
        </div>
        <div className="lobby-how">
          <h1 className="lobby-title">Scan to play</h1>
          <p className="lobby-url">
            or go to <strong>{host}</strong>
          </p>
          <p className="lobby-code-label">Game code</p>
          <div className="lobby-code" aria-label={`Game code ${code}`}>
            {code.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </div>
        </div>
      </section>
      <section className="lobby-players">
        <h2 className="lobby-count">
          <CountUp value={view.players.length} /> on the start list
        </h2>
        {view.players.length === 0 ? (
          <p className="muted lobby-empty">Waiting for the first player…</p>
        ) : (
          <ol className="start-list">
            {view.players.map((p, i) => (
              <li key={p.id} className={p.connected ? '' : 'offline'}>
                <span className="start-no">{i + 1}</span>
                {p.name}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}

function QuestionStage({ view, reel }: { view: EventView; reel: Reel | null }) {
  const q = view.question!;
  const msLeft = useCountdown(q, view.phase === 'question');
  const nextIn = useNextIn(view.nextInMs, `${view.phase}:${questionKey(q)}`);
  const lastTick = useRef(99);

  // The last five seconds: a tick each second (a bigger one at 1) over a heartbeat that stops when answers close.
  const pulse = useRef<Playing | null>(null);
  useEffect(() => {
    const s = Math.ceil(msLeft / 1000);
    if (view.phase === 'question' && s <= 5 && s >= 1 && s < lastTick.current) {
      play(s === 1 ? 'tickfinal' : 'tick');
      if (s === 5 && !pulse.current) pulse.current = play('finalpulse');
    }
    lastTick.current = view.phase === 'question' ? s : 99;
    if (view.phase !== 'question' && pulse.current) {
      pulse.current.stop(150);
      pulse.current = null;
    }
  }, [msLeft, view.phase]);
  useEffect(() => () => pulse.current?.stop(150), []);

  const reveal = view.reveal;
  const maxCount = reveal ? Math.max(1, ...reveal.counts) : 0;
  const total = view.players.filter((p) => p.connected).length;
  const allIn = view.answeredCount >= total && total > 0;

  const status =
    view.phase === 'locked' ? (allIn ? 'All in' : "Time's up") : view.phase === 'reveal' ? 'Answer' : undefined;

  return (
    <main className="stage-main qstage" key={questionKey(q)}>
      <div className="qstage-top">
        <ScoreBug
          tab={bugTab(q)}
          msLeft={view.phase === 'question' ? msLeft : undefined}
          seconds={view.phase === 'question' ? q.seconds : undefined}
          speedScores={!q.hotTake}
          status={status}
        />
        <span className="live-count" aria-live="polite">
          {view.phase === 'reveal' && nextIn !== null ? (
            <>
              {isRoundEnd(view) ? 'Round results' : 'Next question'} in <strong>{nextIn}</strong>
            </>
          ) : view.phase === 'reveal' && reveal && reveal.correct !== null ? (
            <>
              <strong>{reveal.counts[reveal.correct]}</strong> of {view.answeredCount} got it right
            </>
          ) : view.phase === 'reveal' && reveal ? (
            <>
              <strong>{view.answeredCount}</strong> took a side
            </>
          ) : (
            <>
              <strong>{view.answeredCount}</strong> / {total} answered
            </>
          )}
        </span>
      </div>
      <section className="lower-third lower-third-stage wipe">
        <span className="lt-tab">
          <CategoryReel category={q.category} names={view.phase === 'question' ? (reel?.names ?? []) : []} /> ·{' '}
          {q.hotTake ? 'Hot take' : difficultyLabel(q.difficulty)}
        </span>
        <h1 className="lt-text">{q.text}</h1>
      </section>
      {/* While locked, the bars tilt back and wait; at the reveal the right one turns to face the room. */}
      <div className={`qstage-tiles ${view.phase === 'locked' ? 'tiles-hold' : ''}`}>
        {q.choices.map((c, i) => (
          <AnswerTile
            key={i}
            index={i}
            text={c}
            state={
              !reveal
                ? 'idle'
                : reveal.correct === null
                  ? // a hot take: no right or wrong; the room's favourite stands out
                    reveal.counts[i] === maxCount && maxCount > 0
                    ? 'picked'
                    : 'idle'
                  : i === reveal.correct
                    ? 'correct'
                    : 'dim'
            }
            count={reveal ? reveal.counts[i] : undefined}
            maxCount={maxCount}
            countLabel={reveal && reveal.correct === null ? `${pct(reveal.counts, i)}%` : undefined}
          />
        ))}
      </div>
    </main>
  );
}

/** The category tab rolls like a slot reel and lands on the real category. CSS transform only. */
function CategoryReel({ category, names }: { category: string; names: string[] }) {
  if (names.length < 2) return <>{category}</>;
  return (
    <span className="reel">
      <span className="reel-sizer">{category}</span>
      <span className="reel-strip" aria-hidden>
        {names.map((n, i) => (
          <span key={i}>{n}</span>
        ))}
      </span>
      <span className="visually-hidden">{category}</span>
    </span>
  );
}

const TOWER_ROWS = 8;
/**
 * The live timing tower beside the questions. While a question is live, each name lights up when that
 * player locks in (never what they picked). At the reveal the scores update and rows slide into their
 * new order, with places gained or lost.
 */
function LiveTower({ view }: { view: EventView }) {
  const live = view.phase === 'question' || view.phase === 'locked';
  const moved = view.phase === 'reveal';
  const before = useMemo(() => previousPlaces(view.players), [view.players]);
  const flip = useFlip();
  const rows = view.players.slice(0, TOWER_ROWS);
  const more = view.players.length - rows.length;
  return (
    <aside className="live-tower" aria-label="Standings">
      <h2 className="live-tower-title">Standings</h2>
      <ol className="tower live-tower-list">
        {rows.map((p, i) => (
          <li
            key={p.id}
            ref={flip(p.id)}
            className={`tower-row ${i === 0 && p.score > 0 ? 'tower-lead' : ''} ${live ? (p.answered ? 'is-in' : 'is-waiting') : ''}`}
          >
            <span className="tower-pos">
              {i + 1}
              {moved && <Move by={(before.get(p.id) ?? i + 1) - (i + 1)} />}
            </span>
            <span className="tower-name">{p.name}</span>
            <CountUp className="tower-score" value={p.score} />
          </li>
        ))}
      </ol>
      {more > 0 && <p className="live-tower-more">+{more} more</p>}
    </aside>
  );
}

function PodiumStage({ players, winners }: { players: PublicPlayer[]; winners: EventView['roundWinners'] }) {
  const [first, second, third] = players;
  const rest = players.slice(3, 10);

  // The build-up under the wait, a hit as each card turns, and the victory sting on the champion.
  // Scheduled on the audio clock (not timers) so the hits land exactly with the card turns.
  useEffect(() => {
    const at = (place: 1 | 2 | 3) => PODIUM_FLIP_AT[place] + 0.25;
    const playing = [play('buildup')];
    for (const n of [3, 2, 1] as const) {
      if (players[n - 1]) playing.push(play(n === 1 ? 'victory' : 'flip', { delay: at(n) }));
    }
    return () => playing.forEach((h) => h?.stop(200));
    // play once when the podium appears
  }, []);

  return (
    <main className="stage-main podium-stage">
      <h1 className="stage-title">Final classification</h1>
      {first && (
        <FlipCard at={PODIUM_FLIP_AT[1]} className="flipcard-winner" back={<span className="flipcard-pos">P1</span>}>
          <div className="winner-plate flipcard-front">
            <span className="winner-pos">P1</span>
            <span className="winner-name">{first.name}</span>
            <span className="winner-score">{first.score.toLocaleString()}</span>
            <span className="winner-sweep" aria-hidden />
          </div>
        </FlipCard>
      )}
      <div className="runners">
        {[second, third].map((p, i) =>
          p ? (
            <FlipCard key={p.id} at={PODIUM_FLIP_AT[(i + 2) as 2 | 3]} back={<span className="flipcard-pos">P{i + 2}</span>}>
              <div className="runner-plate flipcard-front">
                <span className="runner-pos">P{i + 2}</span>
                <span className="runner-name">{p.name}</span>
                <span className="runner-score">{p.score.toLocaleString()}</span>
              </div>
            </FlipCard>
          ) : null,
        )}
      </div>
      {winners.length > 1 && (
        <p className="round-winners">
          {winners.map((w) => `Round ${w.round}: ${w.names.length ? w.names.join(' & ') : 'no winner'}`).join(' · ')}
        </p>
      )}
      {rest.length > 0 && (
        <ol className="podium-rest" start={4}>
          {rest.map((p, i) => (
            <li key={p.id}>
              <span className="podium-rest-pos">{i + 4}</span>
              <span>{p.name}</span>
              <span>{p.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
