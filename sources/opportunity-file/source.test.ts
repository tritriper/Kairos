import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import { exampleDraft } from '../example.ts';
import source from './source.ts';

async function read(content: string) {
  const folder = await mkdtemp(path.join(tmpdir(), 'kairos-'));
  try {
    const file = path.join(folder, 'import');
    await writeFile(file, content);
    return await readSource(source, { secrets: {}, redact: noRedaction, file, signal: new AbortController().signal });
  } finally {
    await rm(folder, { recursive: true });
  }
}

test('each item keeps the site it was gathered from', async () => {
  const { opportunities } = await read(JSON.stringify([exampleDraft('1', { site: 'Musée inventé' })]));
  assert.equal(opportunities[0]?.source.site, 'Musée inventé');
});

test('an item without what is required is refused with its reason', async () => {
  const { url: _, ...withoutUrl } = exampleDraft('1');
  const { opportunities, rejected } = await read(JSON.stringify([withoutUrl]));
  assert.equal(opportunities.length, 0);
  assert.match(rejected[0]!.reason, /^url/);
});

test('an empty list gives nothing, anything but a list is an error', async () => {
  assert.equal((await read('[]')).read, 0);
  await assert.rejects(read('{}'), /liste/);
  await assert.rejects(read('not json'));
});
