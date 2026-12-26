import { MAINTAINER, type Person } from '../shared/person.ts';
import { createSavedStore } from './store.ts';

const KEY = 'kairos.person';

function readPerson(saved: unknown): Person {
  const { id, name } = (saved ?? {}) as Partial<Person>;
  // Phones older than the other people only know the code of the maintainer.
  return typeof id === 'string' && typeof name === 'string' ? { id, name } : MAINTAINER;
}

/** Who entered their code on this phone last. */
export const personStore = createSavedStore(KEY, readPerson);

/** Whose favourites and radar this page has opened. Someone else needs a page opened again. */
const owner = personStore.get().id;

/** Where something is kept on the phone: each person has their own, even on a shared phone. */
export const personalKey = (key: string) => (owner === MAINTAINER.id ? key : `${key}.${owner}`);
export const personalPath = (kind: string) => `/personal/${encodeURIComponent(owner)}/${kind}`;

/** Notes who the server says is there. When it is someone else, opens `address` again for them and says false. */
export function recognise(person: Person, address = location.href): boolean {
  personStore.set(person);
  if (person.id === owner) return true;
  location.replace(address);
  return false;
}

// Another tab let someone else in.
window.addEventListener('storage', ({ key }) => {
  if (key === KEY && personStore.get().id !== owner) location.reload();
});
