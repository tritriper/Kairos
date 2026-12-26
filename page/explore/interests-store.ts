import { createSavedStore } from '../store.ts';
import { readInterests } from './interests.ts';

/** The radar and the types turned off, kept on this phone. */
export const interestsStore = createSavedStore('kairos.interests', readInterests);
