import type { SourceView, TestReport } from '../shared/api.ts';
import type { Notebook } from '../shared/notebook.ts';
import type { Opportunity } from '../shared/opportunity.ts';
import type { PlaceName } from '../shared/place-name.ts';

/** The server refused, with a sentence to show. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof Blob;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'Content-Type': isFile ? 'application/octet-stream' : 'application/json' };
    init.body = isFile ? body : JSON.stringify(body);
  }
  const response = await fetch(`/api${path}`, init).catch(() => {
    throw new ApiError(0, 'Serveur injoignable. Vérifie le réseau.');
  });
  if (response.status === 204) return undefined as T;
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, answer?.error ?? `Erreur ${response.status} du serveur.`);
  return answer;
}

const source = (id: string) => `/sources/${encodeURIComponent(id)}`;

/** Every call the page makes to the server. */
export const api = {
  open: (code: string) => call<void>('POST', '/session', { code }),
  close: () => call<void>('DELETE', '/session'),
  opportunities: () => call<Opportunity[]>('GET', '/opportunities'),
  places: () => call<PlaceName[]>('GET', '/places'),
  /** Sends what this phone keeps, and gives back that and what the server knew, put together. */
  notebook: (mine: Notebook) => call<unknown>('POST', '/notebook', mine),
  sources: () => call<SourceView[]>('GET', '/sources'),
  enable: (id: string, enabled: boolean) => call<SourceView>('PUT', `${source(id)}/enabled`, { enabled }),
  test: (id: string) => call<TestReport>('POST', `${source(id)}/test`),
  run: (id: string) => call<SourceView>('POST', `${source(id)}/run`),
  saveSecrets: (id: string, values: Record<string, string>) =>
    call<SourceView>('PUT', `${source(id)}/secrets`, values),
  deleteSecrets: (id: string) => call<SourceView>('DELETE', `${source(id)}/secrets`),
  importFile: (id: string, file: File) => call<SourceView>('POST', `${source(id)}/import`, file),
};
