import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { opportunity } from '../explore/example.ts';
import { lookUp } from '../explore/select.ts';
import { rangeOf } from '../explore/moment.ts';
import { daysAround, happenings, movedTo, weekFrom } from './days.ts';

/** A Wednesday. */
const NOW = '2030-02-13T10:00';
const WEEK = rangeOf('semaine', NOW);
const WIDE = daysAround(WEEK, '2030-02-13');

const found = (o: Opportunity) => lookUp(o, null, WIDE, NOW);
const event = (...slots: [start: string, end: string | null][]) =>
  found(opportunity('event', { time: { kind: 'dated', slots: slots.map(([start, end]) => ({ start, end })) } }));
const spans = (list: ReturnType<typeof happenings>) => list.map(({ from, to }) => [from, to]);

test('the days to slide to start today and always go further than the range', () => {
  assert.deepEqual(WIDE, { start: '2030-02-13T00:00', end: '2030-04-14T23:59' });
  const late = daysAround({ start: '2030-06-01T00:00', end: '2030-06-02T23:59' }, '2030-02-13');
  assert.equal(late.end, '2030-07-03T23:59');
  const begun = daysAround({ start: '2030-02-10T00:00', end: '2030-02-20T23:59' }, '2030-02-13');
  assert.equal(begun.start, '2030-02-10T00:00');
});

test('days that follow each other are one happening, others are apart', () => {
  const one = event(['2030-02-14', '2030-02-15'], ['2030-02-16', null], ['2030-02-19', null]);
  assert.deepEqual(spans(happenings([one], [one], WEEK, WIDE)), [['2030-02-14', '2030-02-16'], ['2030-02-19', '2030-02-19']]);
});

test('what began before today starts today, and goes on after the range', () => {
  const one = event(['2030-01-01', '2030-03-01']);
  assert.deepEqual(spans(happenings([one], [one], WEEK, WIDE)), [['2030-02-13', '2030-03-01']]);
});

test('a night belongs to the evening it starts', () => {
  const one = event(['2030-02-14T21:00', '2030-02-15T03:00']);
  assert.deepEqual(spans(happenings([one], [one], WEEK, WIDE)), [['2030-02-14', '2030-02-14']]);
});

test('a night still going on after midnight is on the first day', () => {
  const one = event(['2030-02-13T21:00', '2030-02-14T03:00']);
  const night = { start: '2030-02-14T00:30', end: '2030-02-14T23:59' };
  assert.deepEqual(spans(happenings([one], [one], night, daysAround(night, '2030-02-14'))), [['2030-02-14', '2030-02-14']]);
});

test('inside the range, only what the list has: its hours count', () => {
  const morning = event(['2030-02-14T08:00', '2030-02-14T09:00'], ['2030-02-25T08:00', '2030-02-25T09:00']);
  const afternoon = { start: '2030-02-14T14:00', end: '2030-02-14T18:00' };
  assert.deepEqual(spans(happenings([], [morning], afternoon, WIDE)), [['2030-02-25', '2030-02-25']]);
});

test('closed until a day: nothing before', () => {
  const one = found(opportunity('closed', { closedUntil: '2030-02-16', time: { kind: 'dated', slots: [{ start: '2030-02-14', end: '2030-02-18' }] } }));
  assert.deepEqual(spans(happenings([one], [one], WEEK, WIDE)), [['2030-02-16', '2030-02-18']]);
});

test('another first day keeps the length and the hours', () => {
  assert.deepEqual(movedTo('2030-02-20', 'semaine', NOW), { from: '2030-02-20', to: '2030-02-26' });
  const hours = { from: '2030-02-14T14:00', to: '2030-02-15T18:00' };
  assert.deepEqual(movedTo('2030-02-20', hours, NOW), { from: '2030-02-20T14:00', to: '2030-02-21T18:00' });
  assert.deepEqual(movedTo('2030-02-20', 'week-end', NOW), { from: '2030-02-20', to: '2030-02-22' });
});

test('back to today, the shortcuts come back too; never before today', () => {
  assert.equal(movedTo('2030-02-13', { from: '2030-02-20', to: '2030-02-26' }, NOW), 'semaine');
  assert.equal(movedTo('2030-02-01', { from: '2030-02-20', to: '2030-02-20' }, NOW), 'aujourd-hui');
  assert.equal(movedTo('2030-02-14', 'aujourd-hui', NOW), 'demain');
});

test('seven days from the first one', () => {
  assert.equal(weekFrom(rangeOf('aujourd-hui', NOW), NOW), 'semaine');
  assert.deepEqual(weekFrom(rangeOf('demain', NOW), NOW), { from: '2030-02-14', to: '2030-02-20' });
});
