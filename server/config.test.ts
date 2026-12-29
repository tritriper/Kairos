import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from './config.ts';

const key = Buffer.alloc(32, 1).toString('base64');

test('the server refuses to start with a weak setting, without quoting it', () => {
  assert.throws(() => readConfig({ KAIROS_MAINTAINER_CODE: 'long-enough-code' }), /KAIROS_SECRET_KEY/);
  assert.throws(
    () => readConfig({ KAIROS_SECRET_KEY: key, KAIROS_MAINTAINER_CODE: 'short' }),
    (error: Error) => /KAIROS_MAINTAINER_CODE/.test(error.message) && !error.message.includes('short'),
  );
});
