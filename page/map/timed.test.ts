import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opportunity } from '../explore/example.ts';
import { lookUp } from '../explore/select.ts';
import { daysIn, exactSpan, heightOf, isDuring, numberOf, ticksOf, timedOf, whenText } from './timed.ts';

/** A Wednesday. */
const TODAY = '2030-02-13';
const NOW = `${TODAY}T12:00`;
const WEEK = { start: NOW, end: '2030-02-19T23:59' };

const found = (start: string, end: string | null) =>
  lookUp(opportunity('event', { time: { kind: 'dated', slots: [{ start, end }] } }), null, WEEK, NOW);

test('the span starts now when its first day is today, and keeps the hours that were chosen', () => {
  assert.equal(numberOf('2030-02-15T06:00', TODAY), 2.25);
  const week = daysIn(WEEK, TODAY);
  assert.deepEqual(week, { from: 0, to: 7 });
  assert.deepEqual(exactSpan(week, 'semaine', NOW), { from: 0.5, to: 7 });
  assert.deepEqual(exactSpan({ from: 2.5, to: 9.5 }, 'semaine', NOW), { from: 2.5, to: 9.5 });
  const late = exactSpan({ from: 2, to: 3 }, { from: '2030-02-15T18:00', to: '2030-02-15T21:59' }, NOW);
  assert.deepEqual([late.from, Math.round(late.to * 24)], [2.75, 2 * 24 + 22]);
  const night = { from: '2030-02-15T18:00', to: '2030-02-16T09:00' };
  assert.deepEqual(exactSpan({ from: 2, to: 3 }, night, NOW), { from: 2.75, to: 3 });
  // All of it is past: nothing to leave out.
  assert.deepEqual(exactSpan({ from: -3, to: -1 }, { from: '2030-02-10', to: '2030-02-11' }, NOW), { from: -3, to: -1 });
});

test('what has an hour stands at it, what has none takes its day', () => {
  const [evening] = timedOf({ found: found('2030-02-15T18:00', '2030-02-15T21:00'), from: '2030-02-15', to: '2030-02-15' }, TODAY);
  assert.deepEqual([evening!.from, evening!.to, evening!.isHourKnown], [2.75, 2.875, true]);
  const [day] = timedOf({ found: found('2030-02-15', null), from: '2030-02-15', to: '2030-02-15' }, TODAY);
  assert.deepEqual([day!.from, day!.to, day!.isHourKnown, day!.isLong], [2, 3, false, false]);
  const [festival] = timedOf({ found: found('2030-02-15', '2030-02-17'), from: '2030-02-15', to: '2030-02-17' }, TODAY);
  assert.deepEqual([festival!.from, festival!.to, festival!.isLong], [2, 5, true]);
});

const run = (slots: { start: string; end: string | null }[]) => timedOf({
  found: lookUp(opportunity('event', { time: { kind: 'dated', slots } }), null, WEEK, NOW), from: '2030-02-15', to: '2030-02-16',
}, TODAY).map(({ from, isLong }) => [from, isLong]);

test('a show played two evenings in a row stands at each of them, what stays open is one bar', () => {
  assert.deepEqual(run([{ start: '2030-02-15T18:00', end: '2030-02-15T21:00' }, { start: '2030-02-16T12:00', end: null }]), [[2.75, false], [3.5, false]]);
  assert.deepEqual(run([{ start: '2030-02-15T09:00', end: '2030-02-15T18:00' }, { start: '2030-02-16T09:00', end: '2030-02-16T18:00' }]), [[2, true]]);
});

test('a night that began the day before takes the day it is still going on', () => {
  const [night] = timedOf({ found: found('2030-02-14T21:00', '2030-02-15T03:00'), from: '2030-02-15', to: '2030-02-15' }, TODAY);
  assert.deepEqual([night!.from, night!.isHourKnown], [2, false]);
});

test('only what is not over yet and starts before the end is shown, from the ground to the top', () => {
  const span = { from: 2, to: 4 };
  const at = (from: number, to: number) => isDuring({ found: found('2030-02-15', null), from, to, isLong: false, isHourKnown: true }, span);
  assert.deepEqual([at(1, 2), at(1, 2.1), at(3.9, 5), at(4, 5)], [false, true, true, false]);
  assert.deepEqual([1, 3, 9].map((day) => heightOf(day, span)), [0, 0.5, 1]);
});

test('the scale says the days, and hours when there is room', () => {
  const week = ticksOf({ from: 0.5, to: 7 }, TODAY);
  assert.deepEqual(week.map(({ text }) => text), ['jeu. 14', 'ven. 15', 'sam. 16', 'dim. 17', 'lun. 18', 'mar. 19']);
  assert.deepEqual(week.filter(({ isStrong }) => isStrong).map(({ text }) => text), ['sam. 16', 'dim. 17']);
  assert.deepEqual(ticksOf({ from: 0.5, to: 1.5 }, TODAY).map(({ text }) => text), ['18 h', 'jeu. 14', '6 h']);
  assert.deepEqual(ticksOf({ from: -1.9, to: -1 }, TODAY).map(({ text }) => text), ['6 h', '12 h', '18 h']);
  // Too close to the ground, which already says when it starts.
  assert.equal(ticksOf({ from: 0.74, to: 1 }, TODAY).length, 0);
});

test('beside a name, only what is left to know', () => {
  const [evening] = timedOf({ found: found('2030-02-15T18:30', null), from: '2030-02-15', to: '2030-02-15' }, TODAY);
  assert.equal(whenText(evening!, { from: 2, to: 3 }, TODAY), '18 h 30');
  assert.equal(whenText(evening!, { from: 1, to: 3 }, TODAY), 'ven. 18 h 30');
  assert.equal(whenText(evening!, { from: 0, to: 7 }, TODAY), 'ven.');
  assert.equal(whenText(evening!, { from: 0, to: 14 }, TODAY), 'ven. 15');
  const [unknown] = timedOf({ found: found('2030-02-15', null), from: '2030-02-15', to: '2030-02-15' }, TODAY);
  assert.equal(whenText(unknown!, { from: 2, to: 3 }, TODAY), 'heure ?');
});
