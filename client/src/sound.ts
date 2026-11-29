import { storage } from './storage.ts';

/*
 * Game sounds: small MP3 files in /sounds (built by tools/sound/build_final.py, listed in
 * tools/sound/sounds.json), played through Web Audio so they start instantly and can overlap.
 * Files are fetched and decoded ahead of time (in the lobby), never on the live path.
 * The big screen is the main speaker; phone cues play quieter (GAME_UX.md section 18).
 */

export type Cue =
  | 'intro' | 'question' | 'tick' | 'tickfinal' | 'finalpulse' | 'lockin' | 'timeup' | 'allin' | 'reveal'
  | 'correct' | 'wrong' | 'overtake' | 'transition' | 'leaderboard' | 'join' | 'buildup' | 'flip' | 'victory' | 'defeat'
  | 'roundwin';

export const SCREEN_CUES: Cue[] = [
  'roundwin',
  'intro', 'question', 'tick', 'tickfinal', 'finalpulse', 'reveal', 'transition',
  'leaderboard', 'join', 'buildup', 'flip', 'victory',
];
export const PHONE_CUES: Cue[] = ['lockin', 'correct', 'wrong', 'overtake', 'victory', 'defeat'];

/** Phone cues sit about 9 dB under the big screen: personal, not a second PA. */
export const PHONE_GAIN = 0.35;

/**
 * When two cues land together, the more important one plays (GAME_UX section 18: no overlapping cues).
 * Ticks, the pulse and the click never compete, so they're absent here.
 */
const PRIORITY: Partial<Record<Cue, number>> = {
  intro: 3, reveal: 3, victory: 3, roundwin: 3, leaderboard: 2, timeup: 2, allin: 2, correct: 2, wrong: 2, defeat: 2,
  question: 1, transition: 1, overtake: 1, flip: 1,
};
const CLASH_MS = 300;

let ctx: AudioContext | null = null;
let muted = storage.get('muted') === '1';
const buffers = new Map<Cue, AudioBuffer>();
const loading = new Map<Cue, Promise<void>>();
let lastBig: { priority: number; at: number } = { priority: 0, at: 0 };

function context(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); // starts suspended until a tap; decoding works meanwhile
  }
  return ctx;
}

/** Browsers only allow audio after a click/tap; call this from one. */
export function unlockAudio() {
  const c = context();
  if (c && c.state === 'suspended') void c.resume();
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  storage.set('muted', m ? '1' : '0');
}

/** Fetch and decode cues ahead of time. Safe to call repeatedly; failures just mean silence. */
export function preloadSounds(cues: Cue[]) {
  const c = context();
  if (!c) return;
  for (const cue of cues) {
    if (buffers.has(cue) || loading.has(cue)) continue;
    loading.set(
      cue,
      fetch(`/sounds/${cue}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
        .then((data) => c.decodeAudioData(data))
        .then((buf) => void buffers.set(cue, buf))
        .catch(() => void loading.delete(cue)),
    );
  }
}

export interface Playing {
  stop: (fadeMs?: number) => void;
}

/** Plays a cue now (or after `delay` seconds). Returns a handle to stop it, or null if it didn't play. */
export function play(cue: Cue, opts: { gain?: number; rate?: number; delay?: number } = {}): Playing | null {
  const c = ctx;
  const buf = buffers.get(cue);
  if (!c || !buf || muted || c.state !== 'running') return null;
  const priority = PRIORITY[cue] ?? 0;
  const now = performance.now() + (opts.delay ?? 0) * 1000;
  if (priority > 0) {
    if (now - lastBig.at < CLASH_MS && lastBig.priority > priority) return null;
    lastBig = { priority, at: now };
  }
  const src = c.createBufferSource();
  const gain = c.createGain();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;
  gain.gain.value = opts.gain ?? 1;
  src.connect(gain).connect(c.destination);
  const start = c.currentTime + (opts.delay ?? 0);
  src.start(start);
  return {
    stop(fadeMs = 120) {
      const t = c.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
      try {
        src.stop(Math.max(t, start) + fadeMs / 1000 + 0.02);
      } catch {
        /* already stopped */
      }
    },
  };
}

let lastJoin = 0;
/** A player joined: at most about two a second, each at a slightly different pitch so a crowd sounds alive. */
export function playJoin() {
  const now = performance.now();
  if (now - lastJoin < 450) return;
  lastJoin = now;
  play('join', { rate: 0.9 + Math.random() * 0.25 });
}

export function vibrate(pattern: number | number[]) {
  if (muted) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}
