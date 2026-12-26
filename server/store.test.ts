import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
