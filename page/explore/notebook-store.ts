import { api } from '../api.ts';
import { personalKey, personalPath } from '../person.ts';
import { PersonalSync } from '../personal-sync.ts';
import { createSavedStore } from '../store.ts';
import { readNotebook } from './notebook.ts';

/** Favourites, done and notes, kept on this phone. */
export const notebookStore = createSavedStore(personalKey('kairos.notebook'), readNotebook);

/** The same on the server, for another phone or after an installation. */
export const notebookSync = new PersonalSync(
  notebookStore,
  createSavedStore(personalKey('kairos.notebook.server'), readNotebook),
  readNotebook,
  (mine) => api.exchange(personalPath('notebook'), mine),
);
