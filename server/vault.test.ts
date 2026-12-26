import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { exampleSource, exampleUnlock } from '../sources/example.ts';
import { decrypt, encrypt, redactor } from './vault.ts';

test('a token comes back only with the same key and the same owner', () => {
  const key = randomBytes(32);
  const sealed = encrypt(key, 'example/token', 'invented-token');
  assert.equal(decrypt(key, 'example/token', sealed), 'invented-token');
  assert.throws(() => decrypt(randomBytes(32), 'example/token', sealed));
  assert.throws(() => decrypt(key, 'other/token', sealed));
});

test('a token is masked in every form a site may echo', () => {
  const secrets = { user: 'kiwi', token: 'inv/ented+token' };
  const redact = redactor(exampleSource({ unlock: exampleUnlock }), secrets);
  const basic = Buffer.from('kiwi:inv/ented+token').toString('base64');
  const masked = redact({
    plain: 'bad key inv/ented+token',
    list: [`https://example.org/?key=${encodeURIComponent(secrets.token)}`],
    header: `Basic ${basic}`,
    name: 'kiwi festival',
    php: '{"key":"inv\\/ented+token"}',
    count: 3,
  });
  assert.deepEqual(masked, {
    plain: 'bad key •••',
    list: ['https://example.org/?key=•••'],
    header: 'Basic •••',
    name: 'kiwi festival',
    php: '{"key":"•••"}',
    count: 3,
  });
});
