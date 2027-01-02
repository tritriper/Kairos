import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { ApiError } from './api.ts';

const kiri = { id: 'kiri', name: 'Kiri', isAdmin: false };
let saved: Map<string, string>;
let opened: string[];
let listeners: ((event: { key: string }) => void)[];

beforeEach(() => {
  saved = new Map();
  opened = [];
  listeners = [];
  Object.assign(globalThis, {
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
    location: { href: '/carnet', replace: (address: string) => opened.push(address), reload: () => opened.push('reload') },
    window: { addEventListener: (_: string, listener: (typeof listeners)[number]) => listeners.push(listener) },
  });
});

/** The browser tells the other tabs. */
const tell = () => listeners.forEach((listener) => listener({ key: 'kairos.person' }));

let openings = 0;
/** Opens the page: it reads once whose phone this is. */
const open = (): Promise<typeof import('./person.ts')> => import(`./person.ts?${(openings += 1)}`);

test('a phone used before there were several people belongs to the maintainer, under the same names', async () => {
  const { personalKey, personalPath, recognise } = await open();
  assert.equal(personalKey('kairos.notebook'), 'kairos.notebook');
  assert.equal(personalPath('notebook'), '/personal/maintainer/notebook');
  assert.equal(recognise({ id: 'maintainer', name: 'Mainteneur', isAdmin: true }), true);
  assert.deepEqual(opened, []);
});

test('someone else gets a page opened again, with what is theirs', async () => {
  assert.equal((await open()).recognise(kiri, '/'), false);
  assert.deepEqual(opened, ['/']);
  const { personalKey, personalPath, recognise } = await open();
  assert.equal(personalKey('kairos.notebook'), 'kairos.notebook.kiri');
  assert.equal(personalPath('notebook'), '/personal/kiri/notebook');
  assert.equal(recognise(kiri), true);
  assert.equal(opened.length, 1);
});

test('a right given or taken back follows at the next answer, without opening the page again', async () => {
  saved.set('kairos.person', JSON.stringify({ id: 'kiri', name: 'Kiri' }));
  const { personStore, recognise } = await open();
  const rights = [personStore.get().isAdmin];
  for (const isAdmin of [true, false]) {
    assert.equal(recognise({ ...kiri, isAdmin }), true);
    rights.push(personStore.get().isAdmin);
  }
  assert.deepEqual([rights, opened], [[false, true, false], []]);
});

test('the maintainer noted before there were admins keeps the way to Sources', async () => {
  saved.set('kairos.person', JSON.stringify({ id: 'maintainer', name: 'Mainteneur' }));
  assert.equal((await open()).personStore.get().isAdmin, true);
});

test('an answer cut on the way does not change whose phone it is', async () => {
  saved.set('kairos.person', JSON.stringify(kiri));
  const { personStore, recognise } = await open();
  for (const answer of [null, {}, { id: 'kiri' }, []]) assert.throws(() => recognise(answer), ApiError);
  assert.deepEqual([personStore.get(), JSON.parse(saved.get('kairos.person')!)], [kiri, kiri]);
});

test('a tab left open follows the person who entered in another one, and only then', async () => {
  await open();
  tell();
  assert.deepEqual(opened, []);
  saved.set('kairos.person', JSON.stringify(kiri));
  tell();
  assert.deepEqual(opened, ['reload']);
});
