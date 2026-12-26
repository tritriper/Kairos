import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupClose } from './groups.ts';

const at = (item: string, x: number, y = 0) => ({ item, at: { x, y } });

test('what would overlap is one group, placed on the best item', () => {
  const groups = groupClose([at('best', 0), at('far', 100), at('close', 20), at('same place', 0)], 30);
  assert.deepEqual(groups, [
    { x: 0, y: 0, items: ['best', 'close', 'same place'] },
    { x: 100, y: 0, items: ['far'] },
  ]);
});

test('an item between two groups joins the closest one', () => {
  const groups = groupClose([at('left', 0), at('right', 40), at('middle', 25)], 30);
  assert.deepEqual(groups.map((group) => group.items), [['left'], ['right', 'middle']]);
});

test('nothing is lost, wherever it is', () => {
  const many = Array.from({ length: 500 }, (_, n) => at(String(n), (n * 37) % 400 - 200, (n * 53) % 300 - 150));
  const groups = groupClose(many, 30);
  assert.equal(groups.flatMap((group) => group.items).length, 500);
  for (const [n, a] of groups.entries()) {
    for (const b of groups.slice(n + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 30);
  }
});
