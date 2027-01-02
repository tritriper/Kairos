import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { Backups } from './backups.ts';
import { Store } from './store.ts';

const DAY_MS = 86_400_000;
const note = { name: 'Lake walk', favourite: true, done: false, note: 'By bus', changedAt: '2030-01-01T00:00:00.000Z' };

async function newFolder(t: TestContext): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  t.after(() => rm(folder, { recursive: true }));
  return folder;
}

test('a copy put back in place gives everything back', async (t) => {
  const folder = await newFolder(t);
  const store = new Store(folder);
  store.addPerson({ id: 'a', name: 'Alex' });
  store.mergePersonal('a', 'notebook', { 'example:lake': note });
  store.setSecret('example', 'token', new Uint8Array([1, 2, 3]));
  new Backups(store, path.join(folder, 'backups')).runDue();
  store.close();

  const [copy] = await readdir(path.join(folder, 'backups'));
  const other = await newFolder(t);
  await copyFile(path.join(folder, 'backups', copy!), path.join(other, 'kairos.db'));
  const restored = new Store(other);
  assert.deepEqual(restored.people(), [{ id: 'a', name: 'Alex', isAdmin: false, hasCode: false }]);
  assert.deepEqual(restored.personal('a', 'notebook'), { 'example:lake': note });
  assert.deepEqual([...restored.secrets('example').token!], [1, 2, 3]);
  restored.close();
});

test('one copy a day, and a week of them', async (t) => {
  const folder = await newFolder(t);
  const store = new Store(null);
  let copies = 0;
  const copyTo = store.copyTo.bind(store);
  store.copyTo = (file) => {
    copies += 1;
    copyTo(file);
  };
  const backups = new Backups(store, folder);
  // A Monday, one minute after the hour of the copy.
  const monday = Date.parse('2030-01-07T14:01:00.000Z');
  const runAt = async (now: number) => {
    const before = copies;
    backups.runDue(now);
    // The clock of the test is not the clock of the disk.
    if (copies > before) await utimes(path.join(folder, `kairos-${new Date(now).getUTCDay() || 7}.db`), now / 1000, now / 1000);
  };
  await runAt(monday);
  await runAt(monday + DAY_MS / 2);
  assert.equal(copies, 1);
  for (let day = 1; day <= 7; day += 1) await runAt(monday + day * DAY_MS);
  assert.equal(copies, 8);
  assert.deepEqual((await readdir(folder)).toSorted(), [1, 2, 3, 4, 5, 6, 7].map((day) => `kairos-${day}.db`));
  store.close();
});

test('a damaged copy is thrown away and the older one stays', async (t) => {
  const folder = await newFolder(t);
  new Store(folder).close();
  // A row the table forbids: SQLite copies it, and only the check sees it.
  const raw = new DatabaseSync(path.join(folder, 'kairos.db'));
  raw.exec("PRAGMA ignore_check_constraints = ON; INSERT INTO place_names VALUES (2, '', '[]')");
  raw.close();
  const copies = path.join(folder, 'backups');
  const older = path.join(copies, 'kairos-1.db');
  const now = Date.parse('2030-01-07T14:01:00.000Z');
  await mkdir(copies);
  await writeFile(older, 'last week');
  await utimes(older, now / 1000 - 7 * 86_400, now / 1000 - 7 * 86_400);
  const errors = t.mock.method(console, 'error', () => {});
  const store = new Store(folder);
  new Backups(store, copies).runDue(now);
  store.close();
  assert.match(String(errors.mock.calls[0]?.arguments[0]), /damaged copy/);
  assert.deepEqual(await readdir(copies), ['kairos-1.db']);
  assert.equal(await readFile(older, 'utf8'), 'last week');
});
