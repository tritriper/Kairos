import type { SourceView, TestReport } from '../shared/api.ts';
import type { MapSummary } from '../shared/map.ts';
import type { NewCode, PersonView } from '../shared/person.ts';
import type { StreetsState } from '../shared/streets.ts';

/** The server refused, with a sentence to show. Status 0: it could not be reached. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const UNREACHABLE = 'Serveur injoignable. Vérifie le réseau.';

/** The personal code is missing, or no longer the right one. */
export const isRefused = (failure: unknown) => failure instanceof ApiError && failure.status === 401;

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const isFile = body instanceof Blob;
  const init: RequestInit = { method, ...(signal && { signal }) };
  if (body !== undefined) {
    init.headers = { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' };
    init.body = isFile ? body : JSON.stringify(body);
  }
  const response = await send(path, init);
  if (response.status === 204) return undefined as T;
  return response.json().catch(() => null);
}

/** Resolves for a success or « not changed », throws an `ApiError` for anything else. */
async function send(path: string, init: RequestInit): Promise<Response> {
  const response = await fetch(`/api${path}`, init).catch(() => {
    throw new ApiError(0, UNREACHABLE);
  });
  if (response.ok || response.status === 304) return response;
  const answer = await response.json().catch(() => null);
  throw new ApiError(response.status, answer?.error ?? `Erreur ${response.status} du serveur.`);
}

export interface Text {
  text: string;
  etag: string | null;
}

/** The whole answer of an address, or null when it has not changed since `etag`. */
export async function readIfNewer(path: string, etag: string | null, signal: AbortSignal): Promise<Text | null> {
  const response = await send(path, { signal, headers: etag === null ? {} : { 'If-None-Match': etag } });
  if (response.status === 304) return null;
  const text = await response.text().catch(() => {
    throw new ApiError(0, UNREACHABLE);
  });
  return { text, etag: response.headers.get('ETag') };
}

/** Some bytes of the file of the streets, fewer at its end. */
export async function streetBytes(version: string, from: number, length: number, init: RequestInit): Promise<ArrayBuffer> {
  const response = await send(`/map/streets/parts/${encodeURIComponent(version)}?from=${from}&length=${length}`, init);
  return response.arrayBuffer().catch(() => {
    throw new ApiError(0, UNREACHABLE);
  });
}

const person = (id: string) => `/people/${encodeURIComponent(id)}`;
const source = (id: string) => `/sources/${encodeURIComponent(id)}`;

/** Every call the page makes to the server. */
export const api = {
  open: (code: string) => call<unknown>('POST', '/session', { code }),
  session: () => call<unknown>('GET', '/session', undefined, AbortSignal.timeout(30_000)),
  close: () => call<void>('DELETE', '/session'),
  /** Sends what this phone keeps, and gives back that and what the server knew, put together. */
  exchange: (path: string, mine: unknown) => call<unknown>('POST', path, mine, AbortSignal.timeout(30_000)),
  failingSources: () => call<string[]>('GET', '/failing-sources'),
  people: () => call<PersonView[]>('GET', '/people'),
  addPerson: (name: string) => call<NewCode>('POST', '/people', { name }),
  renewCode: (id: string) => call<NewCode>('POST', `${person(id)}/code`),
  takeCodeBack: (id: string) => call<PersonView>('DELETE', `${person(id)}/code`),
  setAdmin: (id: string, isAdmin: boolean) => call<PersonView>('PUT', `${person(id)}/admin`, { isAdmin }),
  /** Gives them a copy of the maintainer's favourites, notes and radar. */
  giveMine: (id: string) => call<void>('POST', `${person(id)}/personal`),
  deletePerson: (id: string) => call<void>('DELETE', person(id)),
  map: () => call<MapSummary>('GET', '/map'),
  importMap: (file: File) => call<MapSummary>('POST', '/map', file),
  streets: () => call<StreetsState>('GET', '/map/streets'),
  fetchStreets: () => call<StreetsState>('POST', '/map/streets'),
  sources: () => call<SourceView[]>('GET', '/sources'),
  enable: (id: string, enabled: boolean) => call<SourceView>('PUT', `${source(id)}/enabled`, { enabled }),
  test: (id: string) => call<TestReport>('POST', `${source(id)}/test`),
  run: (id: string) => call<SourceView>('POST', `${source(id)}/run`),
  saveSecrets: (id: string, values: Record<string, string>) =>
    call<SourceView>('PUT', `${source(id)}/secrets`, values),
  deleteSecrets: (id: string) => call<SourceView>('DELETE', `${source(id)}/secrets`),
  eraseData: (id: string) => call<SourceView>('DELETE', `${source(id)}/opportunities`),
  importFile: (id: string, file: File) => call<SourceView>('POST', `${source(id)}/import`, file),
};
