import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { sources } from './index.ts';

test('every source has its folder, its test and what its status asks for', () => {
  assert.equal(new Set(sources.map((s) => s.id)).size, sources.length);
  for (const s of sources) {
    const folder = path.join(import.meta.dirname, s.id);
    assert.ok(existsSync(path.join(folder, 'source.ts')), `${s.id}: folder and id differ`);
    assert.ok(existsSync(path.join(folder, 'source.test.ts')), `${s.id}: no test`);
    assert.equal(s.everyHours !== undefined, s.status === 'automatic' || s.status === 'locked', `${s.id}: everyHours`);
    assert.ok(sources.every((other) => other === s || (other.title ?? other.name) !== (s.title ?? s.name)), `${s.id}: name already taken`);
    assert.equal(s.unlock !== undefined, s.status === 'locked', `${s.id}: unlock`);
    assert.equal(s.file !== undefined, s.status === 'once', `${s.id}: file`);
    assert.equal(s.tried !== undefined, s.status === 'failed', `${s.id}: tried`);
  }
});
