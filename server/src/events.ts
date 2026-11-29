import { randomInt } from 'node:crypto';
import type { Question } from '../../shared/types.ts';
import { realClock, TriviaEvent, type Clock } from './game.ts';

/** No 0/O, 1/I/L, so codes are easy to read off a screen and type on a phone. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;

export function normalizeCode(code: unknown): string {
  return typeof code === 'string' ? code.trim().toUpperCase() : '';
}

export class EventRegistry {
  private events = new Map<string, TriviaEvent>();

  constructor(
    private getQuestions: () => Question[],
    private clock: Clock = realClock,
  ) {}

  create(): TriviaEvent {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.events.has(code));
    const event = new TriviaEvent(code, this.getQuestions, this.clock);
    this.events.set(code, event);
    return event;
  }

  get(code: unknown): TriviaEvent | undefined {
    return this.events.get(normalizeCode(code));
  }

  delete(code: string) {
    this.events.get(code)?.dispose();
    this.events.delete(code);
  }

  all(): TriviaEvent[] {
    return [...this.events.values()];
  }

  /** Codes of events nobody has touched for a while. */
  idleCodes(idleMs = IDLE_LIMIT_MS): string[] {
    const cutoff = this.clock.now() - idleMs;
    return this.all()
      .filter((e) => e.lastActivity < cutoff)
      .map((e) => e.code);
  }
}
