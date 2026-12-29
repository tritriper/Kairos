import { createHash, createHmac, hkdfSync, randomInt, timingSafeEqual } from 'node:crypto';
import { MAINTAINER, type Person } from '../shared/person.ts';

const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;

/** Without the characters that look alike. 16 of them cannot be guessed, even from their hash. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE_LENGTH = 16;

/** A code to send to someone, in groups of 4. */
export function newCode(): string {
  const letters = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return letters.match(/.{4}/g)!.join('-');
}

/** What the database keeps of a code. Capitals, spaces and dashes do not count: it is typed on a phone. */
export function hashCode(code: string): string {
  return createHash('sha256').update(code.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('base64url');
}

/** Everyone but the maintainer. */
export interface People {
  personByCode(codeHash: string): Person | null;
  /** The hash of the code a person has now, if any. */
  codeHash(id: string): string | null;
  person(id: string): Person | null;
}

/** Checks a personal code, signs the cookie that replaces it, and says who holds it. */
export class Sessions {
  readonly #signingKey: Buffer;
  readonly #maintainerCode: string;
  readonly #people: People;
  #failures: number[] = [];

  constructor(secretKey: Buffer, maintainerCode: string, people: People) {
    this.#signingKey = Buffer.from(hkdfSync('sha256', secretKey, '', 'kairos-session', 32));
    this.#maintainerCode = maintainerCode;
    this.#people = people;
  }

  /** Who has this code and their cookie, `null` for a wrong one, `'locked'` after too many wrong ones. */
  open(code: string): { person: Person; cookie: string } | null | 'locked' {
    const since = Date.now() - WINDOW_MS;
    this.#failures = this.#failures.filter((time) => time > since);
    if (this.#failures.length >= MAX_FAILURES) return 'locked';
    const isMaintainers = safeEqual(this.#sign(code.trim()), this.#sign(this.#maintainerCode));
    const person = isMaintainers ? MAINTAINER : this.#people.personByCode(hashCode(code));
    const cookie = person && this.#cookie(person.id);
    if (cookie) return { person, cookie };
    this.#failures.push(Date.now());
    return null;
  }

  /** Whose cookie this is. It depends on the code: changing the code closes every session of its owner. */
  who(cookie: string | undefined): Person | null {
    if (cookie === undefined) return null;
    const id = cookie.split('.')[1] ?? MAINTAINER.id;
    const expected = this.#cookie(id);
    if (expected === null || !safeEqual(cookie, expected)) return null;
    return id === MAINTAINER.id ? MAINTAINER : this.#people.person(id);
  }

  /** `signature.id`, or the signature alone for the maintainer: the cookies older than the other people stay good. */
  #cookie(id: string): string | null {
    if (id === MAINTAINER.id) return this.#sign(this.#maintainerCode);
    const codeHash = this.#people.codeHash(id);
    return codeHash && `${this.#sign(`${id} ${codeHash}`)}.${id}`;
  }

  #sign(text: string): string {
    return createHmac('sha256', this.#signingKey).update(text).digest('base64url');
  }
}

function safeEqual(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}
