import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAINTAINER } from '../shared/person.ts';
import { hashCode, newCode, Sessions } from './session.ts';
import { Store } from './store.ts';

const KEY = Buffer.alloc(32, 1);
const CODE = 'an-invented-code';

function setUp() {
  const store = new Store(null);
  const codes = ['kiri', 'ari'].map((id) => {
    const code = newCode();
    store.addPerson({ id, name: id });
    store.setCodeHash(id, hashCode(code));
    return code;
  });
  return { codes, store, sessions: new Sessions(KEY, CODE, store) };
}

function enter(sessions: Sessions, code: string) {
  const session = sessions.open(code);
  assert.ok(session && session !== 'locked');
  return session;
}

test('each code opens the door to its owner', () => {
  const { codes, sessions } = setUp();
  const people = [CODE, ...codes].map((code) => sessions.who(enter(sessions, code).cookie)?.id);
  assert.deepEqual(people, [MAINTAINER.id, 'kiri', 'ari']);
});

test('a given code can be typed with capitals, spaces or without dashes', () => {
  const { codes, sessions } = setUp();
  assert.match(codes[0]!, /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
  for (const typed of [codes[0]!.toUpperCase(), ` ${codes[0]!.replaceAll('-', ' ')} `, codes[0]!.replaceAll('-', '')]) {
    assert.equal(enter(sessions, typed).person.id, 'kiri');
  }
});

test('a cookie changed by hand to be someone else opens nothing', () => {
  const { codes, sessions } = setUp();
  const { cookie } = enter(sessions, codes[0]!);
  const [signature] = cookie.split('.');
  for (const forged of [signature!, `${signature}.ari`, `${signature}.maintainer`, `${signature}.nobody`, '', '.', '.kiri']) {
    assert.equal(sessions.who(forged), null, forged);
  }
});

test('an empty code never matches a person without a code', () => {
  const { store, sessions } = setUp();
  store.setCodeHash('kiri', null);
  assert.equal(sessions.open(''), null);
  assert.equal(sessions.open('---'), null);
});
