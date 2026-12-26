import { api, ApiError } from './api.ts';
import { interestsSync } from './explore/interests-store.ts';
import { notebookSync } from './explore/notebook-store.ts';
import { recognise } from './person.ts';

/** Checks who this phone belongs to, then exchanges what they keep with the server. */
export async function copyPersonal(): Promise<void> {
  try {
    if (!recognise(await api.session())) return;
  } catch (error) {
    // Out of reach, unreadable, or no code: the exchanges know what to do.
    if (!(error instanceof ApiError)) throw error;
  }
  await Promise.all([notebookSync.now(), interestsSync.now()]);
}

/** Does it when the page opens, comes back, or finds a network. */
export function keepPersonalCopied(): void {
  void copyPersonal();
  window.addEventListener('online', () => void copyPersonal());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void copyPersonal();
  });
}
