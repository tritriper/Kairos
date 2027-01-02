/** Someone who enters the site with a code of their own. */
export interface Person {
  /** Never changes: what the person keeps hangs on it. */
  id: string;
  name: string;
  /** Runs the site like the maintainer: *Sources*, *Personnes*, and the rights of the others. */
  isAdmin: boolean;
}

/** The code of the maintainer is a setting of the server, not a row of the database. */
export const MAINTAINER: Person = { id: 'maintainer', name: 'Mainteneur', isAdmin: true };

export const isMaintainer = (person: Person) => person.id === MAINTAINER.id;

/** A person as the *Personnes* page sees them. Never holds a code. */
export interface PersonView extends Person {
  /** False once the code is taken back: what the person keeps waits for a new one. */
  hasCode: boolean;
}

/** The only moment when a code can be read. */
export interface NewCode {
  person: PersonView;
  code: string;
}
