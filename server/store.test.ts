import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Store } from './store.ts';

test('the database survives a restart', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    const first = new Store(folder);
    first.setEnabled('example', true);
    first.saveFailure('example', '2030-01-01T00:00:00.000Z', 'en panne', []);
    first.close();
    const second = new Store(folder);
    const { enabled, lastError } = second.state('example');
    assert.deepEqual({ enabled, lastError }, { enabled: true, lastError: 'en panne' });
    second.close();
  } finally {
    await rm(folder, { recursive: true });
  }
});

test('the favourites kept when there was a single code stay with the maintainer', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    const entry = { name: 'Lake walk', favourite: true, done: false, note: 'By bus', changedAt: '2030-01-01T00:00:00.000Z' };
    const old = new DatabaseSync(path.join(folder, 'kairos.db'));
    old.exec(`
      CREATE TABLE notebook (opportunity_id TEXT PRIMARY KEY, changed_at TEXT NOT NULL, content TEXT NOT NULL) STRICT;
      PRAGMA user_version = 3;`);
    old.prepare('INSERT INTO notebook VALUES (?, ?, ?)').run('example:lake', entry.changedAt, JSON.stringify(entry));
    old.close();
    const store = new Store(folder);
    assert.deepEqual(store.personal('maintainer', 'notebook'), { 'example:lake': entry });
    assert.deepEqual(store.people(), []);
    store.close();
  } finally {
    await rm(folder, { recursive: true });
  }
});

test('the people added before there were admins enter as before, without the right', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    new Store(folder).close();
    const old = new DatabaseSync(path.join(folder, 'kairos.db'));
    old.exec(`
      ALTER TABLE person DROP COLUMN is_admin;
      INSERT INTO person VALUES ('kiri', 'Kiri', 'a-hash');
      PRAGMA user_version = 6;`);
    old.close();
    const store = new Store(folder);
    assert.deepEqual(store.personByCode('a-hash'), { id: 'kiri', name: 'Kiri', isAdmin: false });
    store.close();
  } finally {
    await rm(folder, { recursive: true });
  }
});

test('a database left in WAL mode is read, then changed to the mode for a network volume', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    const file = path.join(folder, 'kairos.db');
    new Store(folder).close();
    const old = new DatabaseSync(file);
    old.exec("PRAGMA journal_mode = WAL; INSERT INTO person (id, name) VALUES ('a', 'Alex');");
    old.close();
    const store = new Store(folder);
    assert.equal(store.people()[0]?.name, 'Alex');
    store.close();
    const after = new DatabaseSync(file);
    assert.equal(after.prepare('PRAGMA journal_mode').get()?.journal_mode, 'delete');
    after.close();
  } finally {
    await rm(folder, { recursive: true });
  }
});

test('nothing else can open the database while the server has it', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    const store = new Store(folder);
    const other = new DatabaseSync(path.join(folder, 'kairos.db'));
    assert.throws(() => other.prepare('SELECT * FROM person').all(), /locked/);
    other.close();
    store.close();
  } finally {
    await rm(folder, { recursive: true });
  }
});
