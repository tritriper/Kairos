import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { opportunity } from './example.ts';
import { detailsOf, type InterestKey } from './families.ts';
import { DEFAULT_INTERESTS, follow, hasWantedTag, isApart, isOn, levelOf, mainAxis, NEUTRAL, setLevel, toggle, type Interests } from './interests.ts';

const DEFAULT = DEFAULT_INTERESTS;
/** What is on in a family. */
const onIn = (interests: Interests, family: 'music' | 'walk') => detailsOf(family).filter((detail) => isOn(interests, detail));

test('turning an interest off keeps its level', () => {
  for (const key of ['walk', 'concert', 'museum'] satisfies InterestKey[]) {
    const off = toggle(setLevel(DEFAULT, key, 5), key);
    assert.equal(isOn(off, key), false);
    assert.deepEqual([isOn(toggle(off, key), key), levelOf(toggle(off, key), key)], [true, 5]);
  }
});

test('the lowest level turns a family or a detail off, and turning it on again makes it count', () => {
  for (const key of ['walk', 'concert'] satisfies InterestKey[]) {
    const lowest = setLevel(DEFAULT, key, 1);
    assert.deepEqual([isOn(lowest, key), isOn(setLevel(lowest, key, 2), key)], [false, true]);
    const again = toggle(lowest, key);
    assert.deepEqual([isOn(again, key), levelOf(again, key)], [true, NEUTRAL]);
  }
});

test('a detail follows its family, unless it was set apart', () => {
  const electronic = setLevel(DEFAULT, 'electronic', 5);
  assert.deepEqual([levelOf(electronic, 'concert'), levelOf(electronic, 'electronic')], [3, 5]);
  const raised = setLevel(electronic, 'music', 4);
  assert.deepEqual([levelOf(raised, 'concert'), levelOf(raised, 'electronic'), isApart(raised, 'electronic')], [4, 5, true]);
  assert.equal(levelOf(raised, 'market'), 3);
});

test('a detail set to the level of its family follows it again, and so do all at once', () => {
  const apart = setLevel(setLevel(DEFAULT, 'electronic', 5), 'concert', 1);
  assert.equal(isApart(setLevel(apart, 'electronic', 3), 'electronic'), false);
  assert.deepEqual(follow(toggle(apart, 'festival'), 'music'), DEFAULT);
  const walks = toggle(apart, 'walk');
  assert.deepEqual(follow(walks, 'music').off, ['walk']);
});

test('a family that is off takes everything with it, and gives it back as it was', () => {
  const set = toggle(setLevel(DEFAULT, 'electronic', 5), 'concert');
  for (const off of [toggle(set, 'music'), setLevel(set, 'music', 1)]) {
    assert.deepEqual(onIn(off, 'music'), []);
    assert.deepEqual(toggle(off, 'music'), set);
  }
});

test('in a family that is off, turning one detail on leaves the others off', () => {
  for (const off of [toggle(DEFAULT, 'music'), setLevel(DEFAULT, 'music', 1)]) {
    assert.deepEqual(onIn(setLevel(off, 'electronic', 5), 'music'), ['electronic']);
    assert.equal(levelOf(setLevel(off, 'electronic', 5), 'electronic'), 5);
    assert.deepEqual(onIn(toggle(off, 'electronic'), 'music'), ['electronic']);
  }
});

test('setting the level it already has changes nothing, unless it was off', () => {
  const lowest = setLevel(DEFAULT, 'walk', 1);
  assert.equal(setLevel(lowest, 'walk', 1), lowest);
  assert.equal(setLevel(DEFAULT, 'walk', NEUTRAL), DEFAULT);
  assert.equal(setLevel(DEFAULT, 'concert', NEUTRAL), DEFAULT);
  assert.deepEqual(setLevel(toggle(DEFAULT, 'walk'), 'walk', NEUTRAL), DEFAULT);
  assert.equal(levelOf(setLevel(DEFAULT, 'walk', 9), 'walk'), 5);
});

const thing = (type: Opportunity['type'], ...tags: Opportunity['tags']) => opportunity('thing', { type, tags });

test('what counts is what it is first, or something else that was raised', () => {
  const walk = thing('walk', 'day-walk', 'beach');
  const lowered = setLevel(DEFAULT, 'walk', 2);
  assert.deepEqual(mainAxis(lowered, walk), { key: 'day-walk', level: 2 });
  assert.deepEqual(mainAxis(setLevel(lowered, 'nature', 4), walk), { key: 'beach', level: 4 });
  assert.deepEqual(mainAxis(setLevel(DEFAULT, 'museum', 2), thing('museum', 'exhibition')), { key: 'museum', level: 2 });
  const concert = setLevel(DEFAULT, 'concert', 2);
  assert.deepEqual(mainAxis(concert, thing('event', 'concert', 'festival')), { key: 'festival', level: 3 });
  assert.deepEqual(mainAxis(setLevel(DEFAULT, 'other', 4), thing('event')), { key: 'other', level: 4 });
  assert.deepEqual(mainAxis(setLevel(DEFAULT, 'walk', 4), thing('walk')), { key: 'walk', level: 4 });
});

test('a kind of walk that is off is off whatever else it has', () => {
  const noLong = setLevel(DEFAULT, 'multi-day-walk', 1);
  assert.equal(hasWantedTag(noLong, thing('walk', 'multi-day-walk', 'trail', 'wildlife')), false);
  assert.equal(hasWantedTag(noLong, thing('walk', 'day-walk', 'multi-day-walk')), true);
  assert.equal(hasWantedTag(noLong, thing('walk', 'beach')), true);
  assert.equal(mainAxis(setLevel(DEFAULT, 'walk', 1), thing('walk', 'beach')), null);
});

test('trail says more of a race than official', () => {
  const race = thing('race', 'official-race', 'trail');
  assert.equal(mainAxis(setLevel(DEFAULT, 'trail', 1), race), null);
  assert.equal(mainAxis(setLevel(DEFAULT, 'trail', 2), race)?.level, 2);
  assert.equal(mainAxis(setLevel(DEFAULT, 'official-race', 5), race)?.level, 5);
});

test('a detail set lower than its family counts, whatever else the thing has', () => {
  const cases = [
    ['race', 'trail', thing('race', 'official-race', 'trail')],
    ['local', 'market', thing('market', 'food-drink')],
    ['culture', 'museum', thing('museum', 'exhibition')],
  ] as const;
  for (const [family, detail, o] of cases) {
    const set = setLevel(setLevel(DEFAULT, family, 5), detail, 2);
    assert.deepEqual(mainAxis(set, o), { key: detail, level: 2 });
  }
  const workshop = setLevel(setLevel(DEFAULT, 'local', 5), 'workshop', 2);
  for (const tags of [['concert', 'workshop', 'family'], ['workshop', 'concert', 'family']] as const) {
    assert.deepEqual(mainAxis(workshop, thing('event', ...tags)), { key: 'concert', level: 3 });
  }
  const food = setLevel(setLevel(DEFAULT, 'market', 2), 'food-drink', 5);
  assert.deepEqual(mainAxis(food, thing('market', 'food-drink')), { key: 'food-drink', level: 5 });
});

test('an event stays as long as one of its tags is wanted, a market or a museum has its own switch', () => {
  const noMusic = toggle(DEFAULT, 'music');
  assert.equal(hasWantedTag(noMusic, thing('event', 'concert', 'festival')), false);
  assert.equal(hasWantedTag(noMusic, thing('event', 'concert', 'community')), true);
  assert.equal(hasWantedTag(noMusic, thing('event', 'concert', 'family')), false);
  assert.equal(hasWantedTag(noMusic, thing('event', 'family')), true);
  assert.equal(hasWantedTag(toggle(DEFAULT, 'local'), thing('event')), false);
  assert.equal(mainAxis(toggle(DEFAULT, 'food-drink'), thing('market', 'food-drink'))?.key, 'market');
  assert.equal(mainAxis(toggle(DEFAULT, 'culture'), thing('museum', 'exhibition')), null);
});
