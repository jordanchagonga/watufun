import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PublicPlayer, PublicQuestion, StandingRow } from '../../../shared/types.ts';
import { isMuted, setMuted, unlockAudio } from '../sound.ts';
import { IconDown, IconMuted, IconSound, IconUp } from './icons.tsx';

/** The product name lives here only. The wordmark sets the second part in the brand green. */
export const BRAND = 'WatuFun';
const BRAND_PARTS = ['Watu', 'Fun'] as const;

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Motion done in script (row swaps, count-ups) must honour the same setting as the CSS. */
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`logo logo-${size}`} aria-label={BRAND}>
      <BrandMark />
      <span aria-hidden>
        {BRAND_PARTS[0]}
        <span className="logo-fun">{BRAND_PARTS[1]}</span>
      </span>
    </span>
  );
}

/** The WatuFun mark: three dots over a smile, drawn from reference/Stickers and profile icon.pdf. */
export function BrandMark({ className = 'logo-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="-2 -2 177 159" aria-hidden focusable="false">
      <g fill="currentColor">
        <circle cx="30" cy="51" r="23.5" />
        <circle cx="86.5" cy="22.5" r="23.5" />
        <circle cx="143" cy="51" r="23.5" />
      </g>
      <path d="M13 105C45 135 65 141 86.5 141S128 135 160 105" fill="none" stroke="currentColor" strokeWidth="25" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Identifies one question in the game. Question numbers restart every round, so the number alone
 * isn't enough: two one-question rounds would both be "question 0".
 */
export const questionKey = (q: Pick<PublicQuestion, 'round' | 'index'> | null | undefined): string =>
  q ? `${q.round}:${q.index}` : '-';

/**
 * Milliseconds left on the live question, ticking every animation frame.
 * The deadline is fixed when a new question arrives so later state updates don't make it jump.
 */
export function useCountdown(question: PublicQuestion | null, running: boolean): number {
  const deadline = useRef(0);
  const key = questionKey(question);
  const [left, setLeft] = useState(question?.remainingMs ?? 0);

  useLayoutEffect(() => {
    if (question) deadline.current = performance.now() + question.remainingMs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!running) {
      setLeft(0);
      return;
    }
    let raf = 0;
    const loop = () => {
      const ms = Math.max(0, deadline.current - performance.now());
      setLeft(ms);
      if (ms > 0) raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [running, key]);

  return running ? left : 0;
}

/**
 * Whole seconds until the next automatic step (automatic mode), or null when nothing is scheduled.
 * `stepKey` should change with each phase/question so the deadline is fixed per step and doesn't jump.
 */
export function useNextIn(nextInMs: number | null, stepKey: string): number | null {
  const deadline = useRef<number | null>(null);
  const [secs, setSecs] = useState<number | null>(null);
  const key = `${stepKey}:${nextInMs === null}`;

  useEffect(() => {
    deadline.current = nextInMs === null ? null : performance.now() + nextInMs;
    const tick = () => setSecs(deadline.current === null ? null : Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)));
    tick();
    if (deadline.current === null) return;
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return secs;
}

/** "Q3/10", or "R2 · Q3/10" when the game has more than one round. */
export const bugTab = (q: { index: number; total: number; round: number; rounds: number }) =>
  `${q.rounds > 1 ? `R${q.round} · ` : ''}Q${q.index + 1}/${q.total}`;

/** The score bug: a signal tab (round / question) fused to the clock plate, with the time draining underneath. */
export function ScoreBug({
  tab,
  msLeft,
  seconds,
  status,
  speedScores = true,
}: {
  tab: ReactNode;
  msLeft?: number;
  seconds?: number;
  status?: ReactNode;
  /** False for hot takes: speed doesn't score, so there's no "worth X". */
  speedScores?: boolean;
}) {
  const running = msLeft !== undefined && seconds !== undefined;
  const frac = running ? Math.min(1, msLeft / (seconds * 1000)) : 0;
  const urgent = running && msLeft > 0 && msLeft <= 5000;
  // What a right answer is worth right now (mirrors calcPoints on the server: time left x 10, rounded up,
  // at least 1). On a 10-second question the clock already shows it, so the label only appears otherwise.
  const worth = running && speedScores && seconds !== 10 ? Math.max(1, Math.ceil((10 * msLeft) / (seconds * 1000) - 1e-9)) : null;
  return (
    <div className={`bug ${urgent ? 'bug-urgent' : ''} ${worth !== null ? 'bug-has-worth' : ''}`}>
      <span className="bug-tab">{tab}</span>
      <span className="bug-clock" role={running ? 'timer' : undefined} aria-label={running ? `${Math.ceil(msLeft / 1000)} seconds left` : undefined}>
        {running ? (
          // Last five seconds: each new number flips down like a split-flap board (key remounts it).
          urgent ? (
            <span key={Math.ceil(msLeft / 1000)} className="flap">
              {Math.ceil(msLeft / 1000)}
            </span>
          ) : (
            Math.ceil(msLeft / 1000)
          )
        ) : (
          status
        )}
      </span>
      {worth !== null && (
        <span className="bug-worth" aria-label={`Worth ${worth} points`}>
          worth <strong>{worth}</strong>
        </span>
      )}
      {running && (
        <span className="bug-track" aria-hidden>
          <i style={{ transform: `scaleX(${frac})` }} />
        </span>
      )}
    </div>
  );
}

/**
 * Final reveal timing in seconds, by place: third turns first, the champion last.
 * The big screen and each phone use the same numbers so a phone never spoils the room.
 */
export const PODIUM_FLIP_AT: Record<1 | 2 | 3, number> = { 1: 3.6, 2: 2.0, 3: 0.6 };

/**
 * A face-down card that turns over at `at` seconds. `children` is the face (give it the class
 * `flipcard-front`); `back` is what shows before the turn. CSS 3D only.
 */
export function FlipCard({ at, back, className = '', children }: { at: number; back: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`flipcard ${className}`} style={{ '--flip-at': `${at}s` } as CSSProperties}>
      <div className="flipcard-inner">
        {children}
        <div className="flipcard-back" aria-hidden>
          {back}
        </div>
      </div>
    </div>
  );
}

/**
 * The player's avatar. Until the artwork exists (GAME_UX.md section 13) it's their initial in a tile, so
 * the slot, its size and the layout are already in place when the art drops in.
 */
export function AvatarSlot({ name, big = false }: { name: string; big?: boolean }) {
  return (
    <span className={`avatar-slot ${big ? 'avatar-big' : ''}`} aria-hidden>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** ▲ 2 / ▼ 1 chip for a change in position. Renders nothing when there was no change. */
export function Move({ by }: { by: number }) {
  if (!by) return null;
  return (
    <span className={`move ${by > 0 ? 'move-up' : 'move-down'}`}>
      {by > 0 ? <IconUp label={`Up ${by}`} /> : <IconDown label={`Down ${-by}`} />}
      {Math.abs(by)}
    </span>
  );
}

export function AnswerTile({
  index,
  text,
  state = 'idle',
  count,
  maxCount,
  countLabel,
  onClick,
  disabled,
}: {
  index: number;
  text: string;
  state?: 'idle' | 'picked' | 'muted' | 'correct' | 'wrong' | 'dim';
  count?: number;
  maxCount?: number;
  /** Shown instead of the raw count (hot takes show the room's percentage). */
  countLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      className={`tile tile-${state}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <span className="tile-letter">{LETTERS[index]}</span>
      <span className={`tile-text ${text.length > 18 ? 'tile-text-long' : ''}`}>{text}</span>
      {count !== undefined && (
        <span className="tile-count">
          <span className="tile-count-bar" style={{ width: `${maxCount ? (count / maxCount) * 100 : 0}%` }} />
          <span className="tile-count-num">{countLabel ?? count}</span>
        </span>
      )}
    </Tag>
  );
}

/**
 * FLIP: rows keyed by a stable id slide from where they were to where they are now,
 * so an overtake is a visible swap rather than a jump.
 */
export function useFlip() {
  const els = useRef(new Map<string, HTMLElement>());
  const lastTops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    els.current.forEach((el, id) => {
      const top = el.getBoundingClientRect().top;
      tops.set(id, top);
      const prev = lastTops.current.get(id);
      if (prev !== undefined && prev !== top && !reducedMotion()) {
        // A row that climbs lifts towards the viewer and passes over the rows it overtakes;
        // a row that drops sinks back slightly. Transform only, so it stays on the GPU.
        const dy = prev - top;
        const up = dy > 0;
        const depth = up ? 'scale(1.035)' : 'scale(0.98)';
        el.style.zIndex = up ? '2' : '';
        el.animate(
          [
            { transform: `translateY(${dy}px)` },
            { transform: `translateY(${dy * 0.45}px) ${depth}`, offset: 0.45 },
            { transform: 'translateY(0)' },
          ],
          { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' },
        ).onfinish = () => {
          el.style.zIndex = '';
        };
      }
    });
    lastTops.current = tops;
  });
  return (id: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(id, el);
    else els.current.delete(id);
  };
}

/** Your slice of the timing tower on the phone: the player above, you, the player below. */
export function TowerSlice({ rows, moved = 0 }: { rows: StandingRow[]; moved?: number }) {
  const flip = useFlip();
  return (
    <ol className="tower tower-slice" aria-label="Your place">
      {rows.map((r) => (
        <li key={r.name} ref={flip(r.name)} className={`tower-row ${r.me ? 'tower-me' : ''}`} aria-current={r.me ? 'true' : undefined}>
          <span className="tower-pos">{r.rank}</span>
          <span className="tower-name">
            {r.me && <Move by={moved} />}
            {r.name}
            {r.me && <span className="tower-you">You</span>}
          </span>
          <CountUp className="tower-score" value={r.score} />
        </li>
      ))}
    </ol>
  );
}

/** Each player's place before the last question, worked out from the points it gave them. */
export function previousPlaces(players: PublicPlayer[]): Map<string, number> {
  const before = [...players].sort(
    (a, b) => b.score - (b.lastPoints ?? 0) - (a.score - (a.lastPoints ?? 0)) || a.name.localeCompare(b.name),
  );
  return new Map(before.map((p, i) => [p.id, i + 1]));
}

/** The timing tower: rows slide into their new order (FLIP) and show places gained or lost. */
export function Leaderboard({ players, limit = 10, showDelta = true }: { players: PublicPlayer[]; limit?: number; showDelta?: boolean }) {
  const rows = players.slice(0, limit);
  const before = useMemo(() => previousPlaces(players), [players]);
  const leader = players[0]?.score ?? 0;
  const flip = useFlip();

  return (
    <ol className="tower">
      {rows.map((p, i) => (
        <li
          key={p.id}
          ref={flip(p.id)}
          className={`tower-row ${i === 0 ? 'tower-lead' : ''}`}
          style={{ animationDelay: `${i * 45}ms` }}
        >
          <span className="tower-pos">{i + 1}</span>
          <span className="tower-move">{showDelta && <Move by={(before.get(p.id) ?? i + 1) - (i + 1)} />}</span>
          <span className="tower-name">
            {p.name}
            {p.streak >= 3 && <span className="streak">{p.streak} in a row</span>}
          </span>
          {showDelta && p.lastPoints ? <span className="tower-delta">+{p.lastPoints}</span> : <span />}
          <span className="tower-gap">{i === 0 ? 'Leader' : leader === p.score ? 'Level' : `−${(leader - p.score).toLocaleString()}`}</span>
          <CountUp className="tower-score" value={p.score} />
        </li>
      ))}
    </ol>
  );
}

export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (reducedMotion()) {
      setShown(value);
      from.current = value;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value]);
  return <span className={className}>{shown.toLocaleString()}</span>;
}

export function MuteToggle({ className = '' }: { className?: string }) {
  const [muted, setM] = useState(isMuted());
  return (
    <button
      className={`icon-btn ${className}`}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Turn sound on' : 'Mute sound'}
      onClick={() => {
        unlockAudio();
        setMuted(!muted);
        setM(!muted);
      }}
    >
      {muted ? <IconMuted size="1.25em" /> : <IconSound size="1.25em" />}
    </button>
  );
}

export function ConnectionBanner({ connected }: { connected: boolean }) {
  if (connected) return null;
  return <div className="conn-banner">Reconnecting…</div>;
}

export function Centered({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`centered ${className}`}>{children}</div>;
}

export const difficultyLabel = (d: string) => (d === 'any' ? 'Mixed' : d[0].toUpperCase() + d.slice(1));
export const categoryLabel = (c: string) => (c === 'any' ? 'All categories' : c);
