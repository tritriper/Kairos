import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const entry = { name: 'Lake walk', favourite: true, done: false, note: '', changedAt: '2030-01-01T00:00:00.000Z' };

test('all is copied only once the server answered with what this phone keeps', async () => {
  const saved = new Map([['kairos.notebook', JSON.stringify({ 'example:lake': entry })]]);
  Object.assign(globalThis, {
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
    location: { href: '/personnes' },
    window: { addEventListener: () => undefined },
  });
  mock.timers.enable({ apis: ['setTimeout'] });
  let isDown = true;
  mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (isDown) return Response.json({ error: 'en panne' }, { status: 503 });
    if (url === '/api/session') return Response.json({ id: 'maintainer', name: 'Mainteneur', isAdmin: true });
    return new Response(init.body);
  });
  const { isAllCopied } = await import('./personal.ts');
  assert.equal(await isAllCopied(), false);
  isDown = false;
  assert.equal(await isAllCopied(), true);
});
