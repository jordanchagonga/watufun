import { useEffect, useMemo, useState } from 'react';
import type { EventView, PublicPlayer } from '../../../shared/types.ts';
import { AvatarSlot, categoryLabel, CountUp, Move, useFlip } from '../components/common.tsx';
import { play } from '../sound.ts';

/** How many standings rows the big screen shows; the rest are summed up as "+N more". */
const ROWS = 10;
/** The reveal: the board enters in the old order, reshuffles, then the leader gets their moment. */
const SHUFFLE_AT_MS = 1600;
const LEADER_AT_MS = 2600;

type Stage = 'before' | 'shuffled' | 'leader';

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The reveal plays once per round end. A big screen that reloads or reconnects during the hold shows
 * the finished board straight away. The key includes the round winners, so a new game in the same
 * event (round numbers start again) still gets its reveal.
 */
function revealKey(view: EventView): string {
  const w = view.roundWinners[view.round!.number - 1];
  return `watufun-board:${view.code}:${view.round!.number}:${w?.names.join('+')}:${w?.score}:${view.players.length}`;
}
function alreadyRevealed(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function markRevealed(key: string) {
  try {
    sessionStorage.setItem(key, '1');
  } catch {
    /* private mode: the reveal may replay on reload, which is harmless */
  }
}

/**
 * End of a round on the big screen: the round winner, then the overall standings as a tournament
 * reveal. The board appears in the order it had when the round started, with the scores from then;
 * the rows then slide into the new order while totals count up and each player's round points pop
 * in; finally the leader's total slams in and a light sweeps across their row.
 * All data comes from the server (scores, places, the round start places); nothing is worked out here
 * except the old order for the replay. Transform and opacity only.
 */
export function RoundBoard({ view }: { view: EventView }) {
  const round = view.round!;
  const key = revealKey(view);
  const [stage, setStage] = useState<Stage>(() => (alreadyRevealed(key) || reducedMotion() ? 'leader' : 'before'));

  useEffect(() => {
    if (stage === 'leader') return;
    const timers = [
      setTimeout(() => {
        setStage('shuffled');
        play('transition');
      }, SHUFFLE_AT_MS),
      setTimeout(() => {
        setStage('leader');
        play('leaderboard');
        markRevealed(key);
      }, LEADER_AT_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [key]); // runs once when this round's board appears

  const before = stage === 'before';
  // The old order (places when the round started), or the new one the server sent.
  const rows = useMemo(() => {
    const list = before ? [...view.players].sort((a, b) => a.roundStartRank - b.roundStartRank || a.name.localeCompare(b.name)) : view.players;
    return list.slice(0, ROWS);
  }, [before, view.players]);
  const flip = useFlip();
  const winners = view.roundWinners[round.number - 1];
  const last = round.number >= round.total;
  const next = view.settings?.rounds[round.number];
  const more = view.players.length - rows.length;

  return (
    <main className="stage-main stage-board round-over round-board" data-stage={stage}>
      <div className="board-head wipe">
        <h1 className="stage-title">{round.total > 1 ? `Round ${round.number} of ${round.total}` : 'Results'}</h1>
        <p className="stage-sub">{categoryLabel(round.category)}</p>
      </div>
      {winners && winners.names.length > 0 ? (
        <div className="final-plate final-plate-win wipe round-winner">
          <span className="final-pos">{winners.names.length > 1 ? 'Tie' : 'Win'}</span>
          <span className="final-label">
            <strong>{winners.names.join(' and ')}</strong>
            {winners.names.length > 1 ? 'share the round' : 'wins the round'} with {winners.score} points
          </span>
        </div>
      ) : (
        <p className="stage-sub">Nobody scored this round.</p>
      )}
      <h2 className="board-caption">{round.total > 1 ? 'Overall standings' : 'Standings'}</h2>
      <ol className="tower board-list" aria-label="Overall standings">
        {rows.map((p, i) => (
          <BoardRow key={p.id} player={p} place={i + 1} stage={stage} lead={!before && i === 0 && p.score > 0} rowRef={flip(p.id)} index={i} />
        ))}
      </ol>
      {more > 0 && <p className="round-next">+{more} more</p>}
      <p className="round-next">
        {last ? 'Final results next' : `Next: round ${round.number + 1}${next ? `, ${categoryLabel(next.category)}` : ''}`}
      </p>
    </main>
  );
}

function BoardRow({
  player: p,
  place,
  stage,
  lead,
  rowRef,
  index,
}: {
  player: PublicPlayer;
  place: number;
  stage: Stage;
  lead: boolean;
  rowRef: (el: HTMLElement | null) => void;
  index: number;
}) {
  const before = stage === 'before';
  const shown = before ? p.score - p.roundScore : p.score;
  const moved = before ? 0 : p.roundStartRank - place;
  return (
    <li
      ref={rowRef}
      className={`tower-row board-row ${lead ? 'tower-lead board-lead' : ''} ${p.connected ? '' : 'is-away'}`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <span className="tower-pos">
        {place}
        {moved !== 0 && <Move by={moved} />}
      </span>
      <AvatarSlot name={p.name} big={lead} />
      <span className="tower-name">
        {p.name}
        {!p.connected && <span className="away-tag">away</span>}
      </span>
      <span className="board-gain">{!before && p.roundScore > 0 && `+${p.roundScore}`}</span>
      {/* The leader's total slams in (remounted when the leader moment starts); everyone else counts up. */}
      <span className={`board-score ${lead && stage === 'leader' ? 'slam' : ''}`} key={lead && stage === 'leader' ? 'slam' : 'count'}>
        <CountUp className="tower-score" value={shown} />
      </span>
      {lead && stage === 'leader' && <span className="winner-sweep" aria-hidden />}
    </li>
  );
}
