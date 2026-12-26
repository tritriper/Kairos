import { api } from '../api.ts';
import { createSavedStore } from '../store.ts';
import { NotebookSync } from './notebook-sync.ts';
import { readNotebook } from './notebook.ts';

/** Favourites, done and notes, kept on this phone. */
export const notebookStore = createSavedStore('kairos.notebook', readNotebook);

/** The same on the server, for another phone or after an installation. */
export const notebookSync = new NotebookSync(
  notebookStore,
  createSavedStore('kairos.notebook.server', readNotebook),
  api.notebook,
);

/** Exchanges with the server when the page opens, comes back, or finds a network. */
export function copyNotebook(): void {
  void notebookSync.now();
  window.addEventListener('online', () => void notebookSync.now());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void notebookSync.now();
  });
}
