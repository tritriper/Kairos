import { PersonalSync } from '../personal-sync.ts';
import type { Store } from '../store.ts';
import { readSavedInterests, type SavedInterests } from './interests-saved.ts';

/**
 * Keeps the radar alike on the phone and on the server. `send` exchanges with the server.
 * A phone that never exchanged one takes the server's, whatever the dates: what was set here started from the default.
 */
export function syncInterests(
  phone: Store<SavedInterests>,
  server: Store<SavedInterests>,
  send: (mine: SavedInterests) => Promise<unknown>,
) {
  return new PersonalSync(phone, server, readSavedInterests, async (mine) => {
    if (server.get().radar) return send(mine);
    const answer = await send({});
    const theirs = readSavedInterests(answer);
    if (theirs.radar) phone.set(theirs);
    // Unreadable answers are left to the caller.
    return answer === null || theirs.radar || !mine.radar ? answer : send(mine);
  });
}
