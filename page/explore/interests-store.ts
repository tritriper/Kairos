import { api } from '../api.ts';
import { personalKey, personalPath } from '../person.ts';
import { PersonalSync } from '../personal-sync.ts';
import { createSavedStore } from '../store.ts';
import { changeRadar, DEFAULT_INTERESTS, readSavedInterests, type Interests, type SavedInterests } from './interests.ts';

const savedStore = createSavedStore(personalKey('kairos.interests'), readSavedInterests);
const serverStore = createSavedStore(personalKey('kairos.interests.server'), readSavedInterests);
const current = ({ radar }: SavedInterests): Interests => radar ?? DEFAULT_INTERESTS;

/** The radar and the types turned off, kept on this phone. */
export const interestsStore = {
  use: () => current(savedStore.use()),
  set: (interests: Interests) => savedStore.set(changeRadar(savedStore.get(), serverStore.get(), interests)),
};

/** The same on the server, for another phone or after an installation. */
export const interestsSync = new PersonalSync(
  savedStore,
  serverStore,
  readSavedInterests,
  (mine) => api.exchange(personalPath('interests'), mine),
);
