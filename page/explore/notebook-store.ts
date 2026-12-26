import { createSavedStore } from '../store.ts';
import { readNotebook } from './notebook.ts';

/** Favourites, done and notes, kept on this phone. */
export const notebookStore = createSavedStore('kairos.notebook', readNotebook);
