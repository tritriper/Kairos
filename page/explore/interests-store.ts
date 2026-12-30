import { changeAfter } from '../../shared/personal.ts';
import { api } from '../api.ts';
import { personalKey, personalPath } from '../person.ts';
import { createSavedStore, createStore } from '../store.ts';
import { DEFAULT_INTERESTS, type Interests } from './interests.ts';
import { readSavedInterests, type SavedInterests } from './interests-saved.ts';
import { syncInterests } from './interests-sync.ts';

const savedStore = createSavedStore(personalKey('kairos.interests'), readSavedInterests);
const current = ({ radar }: SavedInterests): Interests => radar ?? DEFAULT_INTERESTS;

/** The radar and the types turned off, kept on this phone. */
export const interestsStore = {
  use: () => current(savedStore.use()),
  set: ({ axes, off }: Interests) =>
    savedStore.set({ radar: { axes, off, changedAt: changeAfter(savedStore.get().radar) } }),
};

/** « Tout »: everything shows, whatever the interests. Never saved: the next opening starts from them. */
export const everythingStore = createStore(false);

/** The same on the server, for another phone or after an installation. */
export const interestsSync = syncInterests(
  savedStore,
  createSavedStore(personalKey('kairos.interests.server'), readSavedInterests),
  (mine) => api.exchange(personalPath('interests'), mine),
);
