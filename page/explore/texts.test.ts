import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { dayText, distanceText, durationText, endOfOngoing, hoursText, monthText, priceText, rangeText, shortRangeText, shortWarnings, slotText, warningTexts, whyText } from './texts.ts';

const DAY = '2030-02-13';

test('a range is told shortly', () => {
  const now = `${DAY}T17:05`;
  assert.equal(rangeText({ start: now, end: `${DAY}T23:59` }, now), 'Mer. 13 févr., dès 17 h 05');
  assert.equal(rangeText({ start: `${DAY}T14:00`, end: `${DAY}T18:00` }, now), 'Mer. 13 févr., 14 h à 18 h');
  assert.equal(rangeText({ start: now, end: '2030-02-19T23:59' }, now), 'Du mer. 13 au mar. 19 févr.');
  assert.equal(rangeText({ start: '2030-02-27T00:00', end: '2030-03-02T18:30' }, now), 'Du mer. 27 févr. au sam. 2 mars 18 h 30');
  assert.equal(rangeText({ start: '2031-02-13T00:00', end: '2031-02-13T23:59' }, now), 'Jeu. 13 févr. 2031');
});

test('the button of the dates says the range in a few words', () => {
  const now = `${DAY}T17:05`;
  const text = (start: string, end: string) => shortRangeText({ start, end }, now);
  assert.equal(text(now, `${DAY}T23:59`), 'Aujourd’hui');
  assert.equal(text(now, `${DAY}T18:00`), 'Aujourd’hui, jusqu’à 18 h');
  assert.equal(text('2030-02-16T00:00', '2030-02-16T23:59'), 'Sam. 16 févr.');
  assert.equal(text('2030-02-16T14:00', '2030-02-16T18:00'), 'Sam. 16 févr., 14 h – 18 h');
  assert.equal(text('2030-02-16T14:00', '2030-02-16T23:59'), 'Sam. 16 févr., dès 14 h');
  assert.equal(text(now, '2030-02-19T23:59'), '13 – 19 févr.');
  assert.equal(text('2030-02-27T00:00', '2030-03-01T23:59'), '27 févr. – 1er mars');
  assert.equal(text('2030-02-15T17:00', '2030-02-17T23:59'), '15 févr. 17 h – 17 févr.');
  assert.equal(text('2031-02-13T00:00', '2031-02-14T23:59'), '13 – 14 févr. 2031');
});

test('a month says its year when it is another one', () => {
  assert.equal(monthText('2030-02-01', DAY), 'Février');
  assert.equal(monthText('2031-01-01', DAY), 'Janvier 2031');
});

test('a session says what is known, and only that', () => {
  assert.equal(slotText({ start: DAY, end: DAY }, DAY), null);
  assert.equal(slotText({ start: `${DAY}T19:30`, end: null }, DAY), '19 h 30, fin inconnue');
  assert.equal(slotText({ start: `${DAY}T15:00`, end: `${DAY}T22:00` }, DAY), '15 h à 22 h');
  assert.equal(slotText({ start: `${DAY}T22:00`, end: '2030-02-14T03:00' }, DAY), '22 h à 3 h');
  assert.equal(slotText({ start: DAY, end: '2030-02-16' }, DAY), 'jusqu’au sam. 16 févr.');
  assert.equal(slotText({ start: DAY, end: '2030-02-16' }, '2030-02-16'), 'dernier jour');
  assert.equal(slotText({ start: DAY, end: '2031-03-01' }, DAY), 'jusqu’au sam. 1 mars 2031');
});

test('a day far away says its year', () => {
  assert.equal(dayText('2030-02-16', DAY), 'sam. 16 févr.');
  assert.equal(dayText('2032-01-10', DAY), 'sam. 10 janv. 2032');
});

test('durations, prices and distances', () => {
  assert.equal(durationText({ min: 90, max: 90 }), '1 h 30');
  assert.equal(durationText({ min: 240, max: 360 }), '4 à 6 h');
  assert.equal(durationText({ min: 45, max: 120 }), '45 min à 2 h');
  assert.equal(durationText({ min: 1440, max: 4320 }), '1 jour à 3 jours');
  assert.equal(durationText({ min: 2880, max: 4320 }), '2 à 3 jours');
  assert.equal(priceText({ kind: 'unknown' }), null);
  assert.equal(priceText({ kind: 'free' }), 'gratuit');
  assert.equal(priceText({ kind: 'paid', min: 20, max: null }), 'dès 20 $');
  assert.equal(distanceText(0.01), '50 m');
  assert.equal(distanceText(4.46), '4,5 km');
  assert.equal(distanceText(26.7), '27 km');
});

const thing = (part: object) => ({ type: 'nature', tags: [], time: { kind: 'always' }, closedUntil: null, interest: null, place: { exact: true }, ...part }) as unknown as Opportunity;

test('the reason names the radar, the dates and the distance', () => {
  const base = { slot: null, otherDays: 0, doubts: [], isLiked: false };
  const festival = thing({ time: { kind: 'dated', slots: [] }, interest: { level: 4, basis: 'rated' } });
  assert.equal(
    whyText({ ...base, opportunity: festival, axis: { key: 'festival', level: 5 }, rarity: 2, km: 4.2 }),
    'Festival 5/5, seulement ces dates, intérêt noté 4/5, à 4,2 km',
  );
  assert.equal(
    whyText({ ...base, opportunity: thing({ tags: ['beach'] }), axis: { key: 'beach', level: 3 }, rarity: 0, km: null, isLiked: true }),
    'Plage 3/5, ressemble à un favori',
  );
  const long = whyText({ ...base, opportunity: festival, axis: null, rarity: 1, km: null });
  assert.match(long, /sur une longue période/);
  const market = thing({ time: { kind: 'recurring', hours: 'Sa 08:00-12:00' } });
  assert.match(whyText({ ...base, opportunity: market, axis: null, rarity: 1, km: null }), /certains jours seulement/);
  const inTown = thing({ place: { exact: false } });
  assert.equal(whyText({ ...base, opportunity: inTown, axis: null, rarity: 0, km: 2.8 }), 'coupé dans tes intérêts, à env. 2,8 km');
});

test('warnings: an unknown hour, a reopening, but not for what starts with its first session', () => {
  const closed = thing({ closedUntil: '2030-02-16' });
  const week = { firstDay: DAY, isOneDay: false };
  assert.deepEqual(warningTexts({ opportunity: closed, slot: null, doubts: ['hours'] }, week), ['rouvre sam. 16 févr.', 'horaires à vérifier']);
  const session = { start: '2030-02-16T12:00', end: '2030-02-16T13:00' };
  assert.deepEqual(warningTexts({ opportunity: closed, slot: session, doubts: [] }, week), []);
  const day = { start: DAY, end: DAY };
  assert.deepEqual(warningTexts({ opportunity: thing({}), slot: day, doubts: [] }, week), ['heure à vérifier']);
  const festival = { start: DAY, end: '2030-02-16' };
  assert.deepEqual(warningTexts({ opportunity: thing({}), slot: festival, doubts: [] }, week), []);
  assert.deepEqual(warningTexts({ opportunity: thing({}), slot: festival, doubts: [] }, { ...week, isOneDay: true }), ['heure à vérifier']);
});

test('opening hours are in French, or left as they are', () => {
  assert.equal(hoursText('Mo-Fr 09:00-12:30,13:30-17:00; Sa,Su off'), 'lun. à ven. 9 h à 12 h 30, 13 h 30 à 17 h ; sam., dim. fermé');
  assert.equal(hoursText('Tu[1,-1] 12:00-13:00'), '1er et dernier mar. 12 h à 13 h');
  assert.equal(hoursText('Sa 07:50+'), 'sam. dès 7 h 50');
  assert.equal(hoursText('24/7'), 'jour et nuit');
  assert.equal(hoursText('Mo-Fr 09:00-17:00; PH Dec 25-Jan 2 off'), 'Mo-Fr 09:00-17:00; PH Dec 25-Jan 2 off');
  assert.equal(hoursText('Mo 09:00-17:00; PH off'), 'lun. 9 h à 17 h ; fériés fermé');
  assert.equal(hoursText('Oct-Apr 09:00-17:00; May-Sep closed "winter"; Dec 25,26: off'), 'oct. à avr. 9 h à 17 h ; mai à sept. fermé ; 25 et 26 déc. fermé');
  assert.equal(hoursText('sunrise-sunset'), 'sunrise-sunset');
});

test('what has already begun is told by its last day, unless that is today', () => {
  const show = { start: '2030-02-01', end: '2030-03-08' };
  assert.equal(endOfOngoing(show, DAY), '2030-03-08');
  assert.equal(endOfOngoing(show, '2030-02-01'), null);
  assert.equal(endOfOngoing(show, '2030-03-08'), null);
  assert.equal(endOfOngoing({ start: '2030-02-01T10:00', end: null }, DAY), null);
  assert.equal(endOfOngoing({ start: '2030-02-12T22:00', end: `${DAY}T03:00` }, DAY), null);
});

test('in the list, what is only unknown takes a word, what may spoil the day stays in full', () => {
  const closed = thing({ closedUntil: '2030-02-16' });
  assert.deepEqual(
    shortWarnings({ opportunity: closed, slot: null, doubts: ['date', 'hours', 'too-long'] }, { firstDay: DAY, isOneDay: true }),
    { questions: ['horaires ?'], warnings: ['rouvre sam. 16 févr.', 'date à confirmer', 'peut-être trop long'] },
  );
  assert.deepEqual(
    shortWarnings({ opportunity: thing({}), slot: { start: DAY, end: DAY }, doubts: [] }, { firstDay: DAY, isOneDay: true }),
    { questions: ['heure ?'], warnings: [] },
  );
});
