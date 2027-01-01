import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { opportunity } from './example.ts';
import { DEFAULT_INTERESTS, setLevel, toggle } from './interests.ts';
import { byDay, distance, outlook, possible, select, sessionsOf, widen, type Found } from './select.ts';

const PLACE = { name: 'Taupō', lat: -38.69, lon: 176.07, exact: true, island: 'north' as const };
const AREA = { lat: -38.69, lon: 176.07, radius: 30 };
/** A Saturday: sunset is at about 20:15. */
const DAY = '2030-02-16';
const WHOLE_DAY = { start: `${DAY}T00:00`, end: `${DAY}T23:59` };
const WEEK = { start: '2030-02-11T00:00', end: '2030-02-17T23:59' };

const walk = (hours: number | null, maxHours = hours) =>
  opportunity(`walk of ${hours} h`, {
    type: 'walk',
    time: { kind: 'daylight', alertsUrl: null },
    minutes: hours === null ? null : { min: hours * 60, max: maxHours! * 60 },
  });
const event = (id: string, start: string, end: string | null = start, part: Partial<Opportunity> = {}) =>
  opportunity(id, { time: { kind: 'dated', slots: [{ start, end }] }, ...part });

const evening = (from: string) => ({ start: `${DAY}T${from}`, end: `${DAY}T23:59` });
/** From Monday the 11th. */
const days = (last: string) => ({ start: '2030-02-11T00:00', end: `${last}T23:59` });

const usual = { area: AREA, range: WHOLE_DAY, interests: DEFAULT_INTERESTS, liked: new Set<never>(), isToday: false };
const names = (list: Found[]) => list.map((found) => found.opportunity.name);

test('an event shows as soon as a part of it is in the range', () => {
  const festival = event('festival', `${DAY}T15:00`, `${DAY}T22:00`);
  assert.ok(possible(festival, { start: `${DAY}T14:00`, end: `${DAY}T18:00` }));
  assert.equal(possible(festival, { start: `${DAY}T10:00`, end: `${DAY}T14:30` }), null);
  assert.equal(possible(festival, { start: `${DAY}T22:30`, end: `${DAY}T23:59` }), null);
});

test('without a known end, an event may last until the evening', () => {
  const concert = event('concert', `${DAY}T15:00`, null);
  assert.ok(possible(concert, { start: `${DAY}T18:00`, end: `${DAY}T23:59` }));
  assert.equal(possible(concert, { start: '2030-02-17T00:00', end: '2030-02-17T23:59' }), null);
});

test('a walk must fit in the range', () => {
  const afternoon = { start: `${DAY}T14:00`, end: `${DAY}T18:00` };
  assert.equal(possible(walk(6), afternoon), null);
  assert.ok(possible(walk(2), afternoon));
  assert.deepEqual(possible(walk(2, 6), afternoon)?.doubts, ['too-long']);
  assert.deepEqual(possible(walk(null), afternoon)?.doubts, ['duration']);
});

test('a walk ends before the night, with a margin', () => {
  assert.ok(possible(walk(2), evening('17:00')));
  assert.equal(possible(walk(2), evening('18:00')), null);
  assert.equal(possible(walk(null), evening('21:00')), null);
});

test('a walk of several days needs as many days', () => {
  assert.equal(possible(walk(72), days('2030-02-12')), null);
  assert.ok(possible(walk(72), days('2030-02-13')));
  // 14 hours of walking: too long for one day, fine with a night on the way.
  assert.equal(possible(walk(14), days('2030-02-11')), null);
  assert.ok(possible(walk(14), days('2030-02-12')));
});

test('short winter days are still whole days for a walk over several', () => {
  const south = { ...walk(48), place: { ...PLACE, lat: -45.4, lon: 167.7 } };
  assert.ok(possible(south, { start: '2030-06-17T00:00', end: '2030-06-23T23:59' }));
});

test('too late today, a walk is kept for tomorrow and left out of the summary', () => {
  const range = { start: `${DAY}T16:30`, end: `${DAY}T23:59` };
  const found = select([walk(2), walk(6)], { ...usual, range, isToday: true });
  assert.deepEqual(names(found.always), ['walk of 2 h']);
  assert.deepEqual(names(found.tomorrow), ['walk of 6 h']);
  assert.equal(found.counts.get('walk'), 1);
  assert.deepEqual(select([walk(6)], { ...usual, range }).tomorrow, []);
});

test('opening hours: a weekly market has its day, a museum open every day is always there', () => {
  const market = opportunity('market', { type: 'market', time: { kind: 'recurring', hours: 'Sa 08:00-12:00' } });
  const museum = opportunity('museum', { type: 'museum', time: { kind: 'recurring', hours: 'Mo-Su 10:00-17:00' } });
  const unknown = opportunity('unknown', { type: 'museum', time: { kind: 'recurring', hours: null } });
  const found = select([market, museum, unknown], { ...usual, range: WEEK });
  assert.deepEqual(names(found.dated), ['market']);
  assert.equal(found.dated[0]!.slot!.start, `${DAY}T08:00`);
  assert.deepEqual(names(found.always).toSorted(), ['museum', 'unknown']);
  assert.deepEqual(found.always.find((f) => f.opportunity === unknown)!.doubts, ['hours']);
  assert.equal(possible(museum, { start: `${DAY}T18:00`, end: `${DAY}T23:59` }), null);
});

test('a night that began the day before is still going on', () => {
  const club = opportunity('club', { time: { kind: 'recurring', hours: 'Fr 22:00-03:00' } });
  assert.ok(possible(club, { start: `${DAY}T01:00`, end: `${DAY}T04:00` }));
});

test('the night before does not count as tomorrow', () => {
  const concert = event('concert', '2030-02-15T22:00', `${DAY}T03:00`);
  assert.equal(possible(concert, WHOLE_DAY), null);
  assert.ok(possible(concert, { start: `${DAY}T01:00`, end: `${DAY}T23:59` }));
  const club = opportunity('club', { time: { kind: 'recurring', hours: 'Fr,Sa 22:00-03:00' } });
  const match = possible(club, WHOLE_DAY)!;
  assert.equal(match.slot!.start, `${DAY}T22:00`);
  assert.equal(match.otherDays, 0);
  // A festival over several days is another story.
  assert.ok(possible(event('festival', '2030-02-14T10:00', '2030-02-17T18:00'), WHOLE_DAY));
});

test('closed for now: hidden until it opens again', () => {
  const closed = opportunity('closed', { closedUntil: '2030-02-17' });
  assert.equal(possible(closed, WHOLE_DAY), null);
  assert.ok(possible(closed, WEEK));
});

test('sessions on several days make one entry, with the first one of the range', () => {
  const slots = ['2030-02-05', '2030-02-12', '2030-02-14', '2030-02-20'].map((day) => ({ start: day, end: day }));
  const match = possible(opportunity('play', { time: { kind: 'dated', slots } }), WEEK)!;
  assert.equal(match.slot!.start, '2030-02-12');
  assert.equal(match.otherDays, 1);
  assert.equal(match.rarity, 1);
});

test('only what is within the radius, or the whole country without one', () => {
  const far = opportunity('far', { type: 'nature', place: { ...PLACE, lat: -39.2 } });
  assert.equal(select([far], usual).always.length, 0);
  const everywhere = select([far], { ...usual, area: null });
  assert.equal(everywhere.always[0]!.km, null);
});

test('the map leaves nothing out, and still knows how far', () => {
  const far = opportunity('far', { type: 'nature', place: { ...PLACE, lat: -39.2 } });
  const [found] = select([far], { ...usual, area: { ...AREA, radius: Infinity } }).always;
  assert.ok(found!.km! > AREA.radius && Number.isFinite(found!.points));
});

test('the distance is right', () => {
  assert.ok(Math.abs(distance({ lat: -41.2865, lon: 174.7762 }, { lat: -36.8485, lon: 174.7633 }) - 493.5) < 2);
});

test('best first: the radar, how rare it is, then how close', () => {
  const near = opportunity('near', { type: 'nature' });
  const further = opportunity('further', { type: 'nature', place: { ...PLACE, lat: -38.8 } });
  const race = event('race', DAY, DAY, { type: 'race', tags: ['official-race'] });
  const concert = event('concert', DAY, DAY, { tags: ['concert'] });
  const range = { ...usual, interests: setLevel(DEFAULT_INTERESTS, 'concert', 5) };
  const found = select([further, race, near, concert], range);
  assert.deepEqual(names(found.dated), ['concert', 'race']);
  assert.deepEqual(names(found.always), ['near', 'further']);
});

test('an interest at the lowest level leaves the list, even with another tag, and stays in the summary', () => {
  const springs = { ...walk(2), id: 'springs', name: 'springs', tags: ['hot-spring' as const] };
  const museum = opportunity('museum', { type: 'museum' });
  const range = { start: `${DAY}T16:30`, end: `${DAY}T23:59` };
  const found = select([walk(2), springs, walk(6), museum], { ...usual, range, isToday: true, interests: setLevel(DEFAULT_INTERESTS, 'walk', 1) });
  assert.deepEqual([names(found.always), names(found.tomorrow)], [['museum'], []]);
  assert.equal(found.counts.get('walk'), 2);
});

test('what looks like a favourite goes up a little', () => {
  const near = opportunity('near', { type: 'nature', tags: ['wildlife'] });
  const beach = opportunity('beach', { type: 'nature', tags: ['beach'], place: { ...PLACE, lat: -38.75 } });
  const { always } = select([near, beach], { ...usual, liked: new Set(['beach' as const]) });
  assert.deepEqual(names(always), ['beach', 'near']);
  assert.deepEqual(always.map((found) => found.isLiked), [true, false]);
});

test('raising walks moves them up; turning them off hides them but keeps their count', () => {
  const museum = opportunity('museum', { type: 'museum' });
  const near = { ...walk(2), place: { ...PLACE, lat: -38.75 } };
  assert.deepEqual(names(select([museum, near], usual).always), ['museum', 'walk of 2 h']);
  const raised = setLevel(DEFAULT_INTERESTS, 'walk', 5);
  assert.deepEqual(names(select([museum, near], { ...usual, interests: raised }).always), ['walk of 2 h', 'museum']);
  const off = select([museum, near], { ...usual, interests: toggle(raised, 'walk') });
  assert.deepEqual(names(off.always), ['museum']);
  assert.equal(off.counts.get('walk'), 1);
});

test('a tag turned off hides only what has no other tag on the radar', () => {
  const both = event('both', DAY, DAY, { tags: ['festival', 'concert'] });
  const only = event('only', DAY, DAY, { tags: ['concert', 'family'] });
  const found = select([both, only], { ...usual, interests: toggle(DEFAULT_INTERESTS, 'concert') });
  assert.deepEqual(names(found.dated), ['both']);
  assert.equal(found.counts.get('event'), 1);
});

test('what is hidden can still be told and brought back', () => {
  const concert = event('concert', DAY, DAY, { tags: ['concert'] });
  const off = select([concert], { ...usual, interests: toggle(DEFAULT_INTERESTS, 'concert') });
  assert.equal(off.hiddenByTags, 1);
  const night = { start: `${DAY}T20:00`, end: `${DAY}T23:59` };
  const later = select([walk(6)], { ...usual, range: night, isToday: true, interests: toggle(DEFAULT_INTERESTS, 'walk') });
  assert.deepEqual([...later.counts], [['walk', 0]]);
});

test('the summary counts exactly what the lists show', () => {
  const all = [walk(2), walk(20), event('today', DAY), event('gone', '2030-01-01'), opportunity('camp', { type: 'sleep' })];
  const { counts, dated, always, sleep } = select(all, usual);
  assert.equal([...counts.values()].reduce((a, b) => a + b, 0), dated.length + always.length + sleep.length);
  assert.deepEqual(Object.fromEntries(counts), { walk: 1, event: 1, sleep: 1 });
});

test('by day: what already began comes on the first day', () => {
  const exhibition = event('exhibition', '2030-01-01', '2030-03-31');
  const later = event('later', '2030-02-15', '2030-02-15', { interest: { level: 5, basis: 'rated' } });
  const { dated } = select([later, exhibition], { ...usual, range: WEEK });
  assert.deepEqual(names(dated), ['later', 'exhibition']);
  assert.deepEqual(names(dated.toSorted(byDay(WEEK))), ['exhibition', 'later']);
});

test('the page of an event keeps its date before, during and after', () => {
  const now = `${DAY}T09:00`;
  const at = (start: string) => outlook(event('event', start, start, { confirmed: false }), WHOLE_DAY, now);
  assert.equal(at(DAY).when, 'asked');
  assert.equal(at('2030-03-01').when, 'later');
  for (const [day, when] of [['2032-01-10', 'later'], ['2030-02-15', 'over']] as const) {
    const seen = at(day);
    assert.equal(seen.when, when);
    assert.equal(seen.slot!.start, day);
    assert.deepEqual(seen.doubts, ['date']);
  }
});

test('the page of a place closed for years still says what is not known', () => {
  const museum = opportunity('museum', { time: { kind: 'recurring', hours: null }, closedUntil: '2032-01-01' });
  assert.deepEqual(outlook(museum, WHOLE_DAY, `${DAY}T09:00`).doubts, ['hours']);
  const closed = { ...walk(null), closedUntil: '2032-01-01', confirmed: false };
  assert.deepEqual(outlook(closed, WHOLE_DAY, `${DAY}T09:00`).doubts, ['date', 'duration']);
});

const weekly = (hours: string | null) => opportunity('weekly', { type: 'market', time: { kind: 'recurring', hours } });

test('every session of the range is known, not only the first', () => {
  const twice = opportunity('twice', {
    time: { kind: 'dated', slots: [{ start: '2030-02-15', end: null }, { start: '2030-02-12', end: null }, { start: '2030-03-01', end: null }] },
  });
  assert.deepEqual(sessionsOf(twice, WEEK).map(({ start }) => start), ['2030-02-12', '2030-02-15']);
  assert.deepEqual(sessionsOf(weekly('Mo,Sa 08:00-12:00'), WEEK).map(({ start }) => start), ['2030-02-11T08:00', '2030-02-16T08:00']);
  assert.deepEqual(sessionsOf(weekly(null), WEEK), []);
  assert.deepEqual(sessionsOf(walk(2), WEEK), []);
});

const further = (all: Opportunity[], part = {}) => {
  const asked = { ...usual, ...part };
  return widen(all, asked, select(all, asked), [10, 30, 60, 100]);
};

test('with nothing around, the first distance where something is, or the whole country', () => {
  const near = event('at 44 km', DAY, DAY, { place: { ...PLACE, lat: -39.09 } });
  const far = event('at 300 km', DAY, DAY, { place: { ...PLACE, lat: -41.4 } });
  assert.deepEqual(further([near, near, far]), { radius: 60, count: 2 });
  assert.deepEqual(further([far]), { radius: null, count: 1 });
  assert.equal(further([]), null);
  assert.equal(further([near], { area: null }), null);
  const here = event('here', DAY);
  assert.equal(further([here, near]), null);
  // Turned off here: the interests are what to change, not the distance.
  assert.equal(further([here, near], { interests: toggle(DEFAULT_INTERESTS, 'event') }), null);
  // A walk left for tomorrow is nothing for tonight.
  const tonight = { range: evening('21:30'), isToday: true };
  assert.deepEqual(further([walk(2), event('late', `${DAY}T22:00`, `${DAY}T23:00`, { place: near.place })], tonight), { radius: 60, count: 1 });
});
