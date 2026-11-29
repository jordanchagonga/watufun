import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const hash = (s: string) => createHash('sha256').update(s).digest();

/** Single admin password; sessions are random tokens kept in memory (a server restart signs hosts out). */
export class HostAuth {
  private tokens = new Map<string, number>(); // token -> expiry
  private readonly passwordHash: Buffer;

  constructor(password: string) {
    this.passwordHash = hash(password);
  }

  checkPassword(attempt: unknown): boolean {
    if (typeof attempt !== 'string') return false;
    return timingSafeEqual(hash(attempt), this.passwordHash);
  }

  issueToken(): string {
    const token = randomBytes(32).toString('hex');
    this.tokens.set(token, Date.now() + TOKEN_TTL_MS);
    return token;
  }

  isValid(token: unknown): boolean {
    if (typeof token !== 'string') return false;
    const expiry = this.tokens.get(token);
    if (!expiry) return false;
    if (expiry < Date.now()) {
      this.tokens.delete(token);
      return false;
    }
    return true;
  }
}
