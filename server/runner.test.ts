import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { beforeEach, mock, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { Source } from '../sources/source.ts';
import { exampleDraft, exampleSource, exampleUnlock } from '../sources/example.ts';
import { Runner } from './runner.ts';
import { Store } from './store.ts';

const key = randomBytes(32);
const count = (store: Store) => JSON.parse(store.opportunitiesJson()).length;

let logs: unknown[];
beforeEach(() => {
  logs = [];
  mock.method(console, 'log', (line: unknown) => logs.push(line));
  mock.method(console, 'error', (line: unknown) => logs.push(line));
});

function setUp(...sources: Source[]) {
  const store = new Store(null);
  for (const source of sources) store.setEnabled(source.id, true);
  return { store, runner: new Runner(store, sources, key) };
}

test('a source that breaks keeps its last good data and its date', async () => {
  let mode: 'good' | 'cut' | 'empty' | 'changed' = 'good';
  const source = exampleSource({
    async *read() {
      if (mode !== 'empty') yield exampleDraft('1');
      if (mode === 'cut') throw new Error('connexion coupée');
      if (mode === 'good') yield exampleDraft('2');
      if (mode === 'changed') for (const k of ['3', '4']) yield exampleDraft(k, { name: '' });
    },
  });
  const { store, runner } = setUp(source);
  await runner.run(source);
  const { lastSuccessAt } = runner.view(source);
  for (const [next, message] of [['cut', /coupée/], ['empty', /Aucune fiche/], ['changed', /2 fiches refusées/]] as const) {
    mode = next;
    await runner.run(source);
    const view = runner.view(source);
    assert.match(view.lastError ?? '', message);
    assert.equal(view.count, 2);
    assert.equal(view.rejected.length, next === 'changed' ? 1 : 0);
    assert.equal(view.lastSuccessAt, lastSuccessAt);
  }
  mode = 'good';
  await runner.run(source);
  assert.equal(runner.view(source).lastError, null);
  assert.equal(count(store), 2);
});

test('a broken source does not stop the others', async () => {
  const broken = exampleSource({
    id: 'broken',
    // oxlint-disable-next-line require-yield
    async *read() {
      throw new Error('en panne');
    },
  });
  const fine = exampleSource();
  const { runner } = setUp(broken, fine);
  await Promise.all([runner.run(broken), runner.run(fine)]);
  assert.equal(runner.view(fine).count, 2);
});

test('only enabled sources run, and only when their time has come', async () => {
  const reads: string[] = [];
  const watched = (id: string) =>
    exampleSource({
      id,
      async *read() {
        reads.push(id);
        yield exampleDraft('1');
      },
    });
  const [on, off] = [watched('on'), watched('off')];
  const { runner } = setUp(on, off);
  runner.setEnabled(off, false);
  runner.setEnabled(on, true);
  while (runner.isBusy(on)) await setImmediate();
  runner.runDue(Date.now() + 23 * 3_600_000);
  assert.ok(!runner.isBusy(on));
  runner.runDue(Date.now() + 25 * 3_600_000);
  assert.ok(runner.isBusy(on));
  await runner.run(on);
  assert.deepEqual(reads, ['on', 'on', 'on']);
});

test('a source turned off while it waits does not run', async () => {
  const [first, second] = [exampleSource({ id: 'first' }), exampleSource({ id: 'second' })];
  const { runner } = setUp(first, second);
  const runs = [runner.run(first), runner.run(second)];
  runner.setEnabled(second, false);
  await Promise.all(runs);
  assert.equal(runner.view(first).count, 2);
  assert.equal(runner.view(second).lastAttemptAt, null);
});

test('stopping does not wait for a source that never answers', { timeout: 2000 }, async () => {
  const stuck = exampleSource({
    async *read() {
      await new Promise(() => undefined);
      yield exampleDraft('1');
    },
  });
  const { runner } = setUp(stuck);
  void runner.run(stuck);
  await setImmediate();
  await runner.stop();
  assert.equal(runner.view(stuck).lastError, null);
});

test('turning a source off keeps its data', async () => {
  const source = exampleSource();
  const { runner } = setUp(source);
  await runner.run(source);
  runner.setEnabled(source, false);
  assert.equal(runner.view(source).count, 2);
});

test('a token reaches the source, and nothing else', async () => {
  const token = 'invented-token';
  let failing = false;
  const source = exampleSource({
    unlock: exampleUnlock,
    async *read({ secrets }) {
      assert.equal(secrets.token, token);
      if (failing) throw new Error(`mauvaise clé ${secrets.token}`);
      yield exampleDraft('1', { url: `https://example.org/?key=${secrets.token}` });
    },
  });
  const { store, runner } = setUp(source);
  assert.equal(runner.isUnlocked(source), false);
  runner.saveSecrets(source, { user: 'kiwi', token });
  assert.equal(runner.isUnlocked(source), true);

  const seen = [await runner.test(source)] as unknown[];
  await runner.run(source);
  seen.push(store.opportunitiesJson(), Buffer.from(store.secrets(source.id).token!).toString('latin1'));
  failing = true;
  seen.push(await runner.test(source));
  await runner.run(source);
  seen.push(runner.views(), logs);
  assert.match(runner.view(source).lastError ?? '', /mauvaise clé •••/);
  assert.ok(!JSON.stringify(seen).includes(token));
});

test('deleting the token turns the source off', () => {
  const source = exampleSource({ unlock: exampleUnlock });
  const { runner } = setUp(source);
  runner.saveSecrets(source, { user: 'kiwi', token: 'invented-token' });
  runner.setEnabled(source, true);
  runner.deleteSecrets(source);
  const { enabled, unlocked } = runner.view(source);
  assert.deepEqual({ enabled, unlocked }, { enabled: false, unlocked: false });
});

test('a test saves nothing', async () => {
  const source = exampleSource();
  const { store, runner } = setUp(source);
  const report = await runner.test(source);
  assert.equal(report.kept, 2);
  assert.equal(report.example?.id, 'example:1');
  assert.equal(count(store), 0);
  assert.equal(runner.view(source).lastAttemptAt, null);
});

test('an item that only names a town is placed, in a read as in a test', async () => {
  const source = exampleSource({ map: (draft) => ({ ...draft, place: { name: 'Salle inventée', near: 'Taupō' } }) });
  const { store, runner } = setUp(source);
  store.savePlaceNames(new Date().toISOString(), [
    { name: 'Taupō', kind: 'Town', isFormer: false, districts: ['Taupo District'], lat: -38.7, lon: 176.1 },
  ]);
  assert.equal((await runner.test(source)).kept, 2);
  await runner.run(source);
  assert.equal(JSON.parse(store.opportunitiesJson())[0].place.lat, -38.7);
});

test('the Sources page knows the name and the agreement of a source, when it has them', () => {
  const [plain, special] = [exampleSource(), exampleSource({ id: 'special', title: 'Site inventé, concerts', askFirst: 'Leur demander d’abord.' })];
  const { runner } = setUp(plain, special);
  assert.equal(runner.view(special).title, 'Site inventé, concerts');
  assert.equal(runner.view(special).askFirst, 'Leur demander d’abord.');
  assert.ok(!('title' in runner.view(plain)) && !('askFirst' in runner.view(plain)));
});
