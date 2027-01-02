import { MAINTAINER, type Person } from '../shared/person.ts';
import { ApiError } from './api.ts';
import { createSavedStore } from './store.ts';

const KEY = 'kairos.person';

function readPerson(value: unknown): Person | null {
  const { id, name, isAdmin } = (value ?? {}) as Partial<Person>;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  // Noted before there were admins: the maintainer already was one.
  return { id, name, isAdmin: isAdmin === true || id === MAINTAINER.id };
}

/** Who entered their code on this phone last. Phones older than the other people only knew the maintainer. */
export const personStore = createSavedStore(KEY, (saved) => readPerson(saved) ?? MAINTAINER);

/** Only the admins see the way to *Sources*. The server refuses the others anyway. */
export const useIsAdmin = () => personStore.use().isAdmin;

/** Whose favourites and radar this page has opened. Someone else needs a page opened again. */
const owner = personStore.get().id;

/** Where something is kept on the phone: each person has their own, even on a shared phone. */
export const personalKey = (key: string) => (owner === MAINTAINER.id ? key : `${key}.${owner}`);
export const personalPath = (kind: string) => `/personal/${encodeURIComponent(owner)}/${kind}`;

/** Notes who the server says is there. When it is someone else, opens `address` again for them and says false. */
export function recognise(answer: unknown, address = location.href): boolean {
  const person = readPerson(answer);
  // Cut on the way: this phone still belongs to the same person.
  if (!person) throw new ApiError(0, 'Réponse illisible du serveur. Réessaie.');
  personStore.set(person);
  if (person.id === owner) return true;
  location.replace(address);
  return false;
}

// Another tab let someone else in.
window.addEventListener('storage', ({ key }) => {
  if (key === KEY && personStore.get().id !== owner) location.reload();
});
