import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainText } from './source.ts';

test('HTML becomes plain text, and nothing becomes null', () => {
  assert.equal(plainText('<p>Pain &amp; vin<br>caf&#233;</p>'), 'Pain & vin café');
  assert.equal(plainText('Māori &ndash; l&rsquo;&eacute;t&eacute;'), 'Māori – l’été');
  assert.equal(plainText('&constructor; &#9999999;'), '&constructor; &#9999999;');
  assert.equal(plainText(' <br> '), null);
  assert.equal(plainText(null), null);
});
