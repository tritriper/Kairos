import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;

/** Checks the personal code and signs the cookie that replaces it. */
export class Sessions {
  readonly #signingKey: Buffer;
  readonly #code: string;
  #failures: number[] = [];

  constructor(secretKey: Buffer, code: string) {
    this.#signingKey = Buffer.from(hkdfSync('sha256', secretKey, '', 'kairos-session', 32));
    this.#code = code;
  }

  /** Cookie value for a right code, `null` for a wrong one, `'locked'` after too many wrong ones. */
  open(code: string): string | null | 'locked' {
    const since = Date.now() - WINDOW_MS;
    this.#failures = this.#failures.filter((time) => time > since);
    if (this.#failures.length >= MAX_FAILURES) return 'locked';
    if (safeEqual(this.#sign(code.trim()), this.#sign(this.#code))) return this.#sign(this.#code);
    this.#failures.push(Date.now());
    return null;
  }

  /** The cookie depends on the code: changing the code closes every session. */
  isOpen(cookie: string | undefined): boolean {
    return cookie !== undefined && safeEqual(cookie, this.#sign(this.#code));
  }

  #sign(code: string): string {
    return createHmac('sha256', this.#signingKey).update(code).digest('base64url');
  }
}

function safeEqual(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}
