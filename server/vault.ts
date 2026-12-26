import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Source } from '../sources/source.ts';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Encrypts a token. `owner` ties the result to its source and field, so rows cannot be swapped. */
export function encrypt(key: Buffer, owner: string, value: string): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

/** Reverses `encrypt`. Throws when the key or the owner differs. */
export function decrypt(key: Buffer, owner: string, sealed: Uint8Array): string {
  const bytes = Buffer.from(sealed);
  const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES })
    .setAAD(Buffer.from(owner))
    .setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
}

const base64 = (text: string) => Buffer.from(text).toString('base64');
const inJson = (text: string) => JSON.stringify(text).slice(1, -1);

/** Leaves everything as it is, until the tokens are known. */
export const noRedaction = <T>(value: T): T => value;

/** Returns a function that masks the tokens of a source in any text or object it is given. */
export function redactor(source: Source, secrets: Record<string, string>): <T>(value: T) => T {
  const fields = source.unlock?.fields ?? [];
  const passwords = fields.filter((f) => f.kind === 'password').map((f) => secrets[f.name] ?? '');
  // A site may echo the whole `Authorization: Basic` header.
  const pair = fields.map((f) => secrets[f.name] ?? '').join(':');
  const needles = passwords
    .filter((p) => p !== '')
    .flatMap((p) => [p, encodeURIComponent(p), base64(p), base64(pair)])
    // As they look inside JSON, with or without PHP's escaped slashes.
    .flatMap((form) => [form, inJson(form), inJson(form).replaceAll('/', '\\/')])
    // Longest first: a short form inside a longer one would leave a piece behind.
    .toSorted((a, b) => b.length - a.length);

  const mask = (value: unknown): unknown => {
    if (typeof value === 'string') return needles.reduce((text, n) => text.replaceAll(n, '•••'), value);
    if (Array.isArray(value)) return value.map(mask);
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [mask(k), mask(v)]));
    }
    return value;
  };
  if (needles.length === 0) return noRedaction;
  return <T>(value: T) => mask(value) as T;
}
