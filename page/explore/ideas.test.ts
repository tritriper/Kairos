import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { opportunity } from './example.ts';
import { byAnyId, isFrom, linksOf, toIdeas, type Idea } from './ideas.ts';

const on = (start: string, end: string | null = start): Opportunity['time'] => ({ kind: 'dated', slots: [{ start, end }] });
const event = (id: string, name: string, part: Partial<Opportunity> = {}) => opportunity(id, { name, time: on('2030-02-09'), ...part });
const doubts = (all: Opportunity[]) => toIdeas(all).filter((idea) => idea.maybe).length;
const ids = (ideas: Idea[]) => ideas.map((idea) => [idea.id, ...(idea.others ?? []).map((other) => other.id)]);

test('a festival given by three sources is one idea, the rest does not move', () => {
  const lake = opportunity('one:lake', { name: 'Lake' });
  const all = [event('one:1', 'Pukeko Festival'), lake, event('two:1', 'Pūkeko Festival 2030'), event('three:1', 'Pukeko')];
  const ideas = toIdeas(all);
  assert.deepEqual(ids(ideas), [['one:1', 'three:1', 'two:1'], ['one:lake']]);
  assert.equal(ideas[1], lake);
  assert.equal(byAnyId(ideas).get('two:1'), ideas[0]);
});

test('an idea is from each of its sources', () => {
  const [idea] = toIdeas([event('one:1', 'Pukeko Festival'), event('two:1', 'Pukeko Festival')]);
  assert.deepEqual(['one', 'two', 'three'].map((source) => isFrom(idea!, source)), [true, true, false]);
});

test('the best informed source speaks, the others fill in what it does not say', () => {
  const vague = event('one:1', 'Pukeko Festival', {
    tags: ['festival', 'family'], summary: 'Two days of birds.', price: { kind: 'free' }, details: { Salle: 'Hall', Public: 'tous', Horaires: 'À vérifier' },
    place: { name: 'Oamaru', lat: -45.1, lon: 170.97, exact: true, island: 'south' }, officialUrl: 'https://pukeko.example/',
  });
  const precise = event('two:1', 'Pukeko', {
    time: on('2030-02-09T10:00'), tags: ['festival'], details: { Salle: 'Opera House' },
    place: { name: 'Waitaki', lat: -45.1, lon: 170.9, exact: false, island: 'south' },
  });
  const [idea] = toIdeas([vague, precise]);
  assert.equal(idea!.id, 'two:1');
  assert.deepEqual(idea!.time, precise.time);
  assert.deepEqual(idea!.tags, ['festival', 'family']);
  assert.deepEqual(idea!.details, { Salle: 'Opera House', Public: 'tous' });
  assert.deepEqual([idea!.summary, idea!.price, idea!.place, idea!.officialUrl], [vague.summary, vague.price, vague.place, vague.officialUrl]);
  // The sources themselves are left as they are.
  assert.deepEqual(idea!.others, [vague]);
});

test('the official site wins, then a confirmed date', () => {
  const official = event('one:1', 'Pukeko', { confirmed: false });
  const agenda = event('two:1', 'Pukeko', { time: on('2030-02-09T10:00') });
  assert.equal(toIdeas([official, agenda])[0]!.id, 'two:1');
  // Not written exactly the same way.
  const officialUrl = `${official.source.url.replace('https://', 'http://www.')}/`;
  assert.equal(toIdeas([official, { ...agenda, officialUrl }])[0]!.id, 'one:1');
});

test('a weekly market keeps its other weeks', () => {
  const weekly = event('one:1', 'Pukeko Farmers Market', { time: { kind: 'recurring', hours: 'Su 09:00-13:00' }, confirmed: false });
  const once = event('two:1', 'Pukeko Farmers Market', { time: on('2030-02-10T09:00'), summary: 'This Sunday.' });
  const ideas = toIdeas([once, weekly]);
  assert.deepEqual(ids(ideas), [['one:1', 'two:1']]);
  assert.deepEqual(ideas[0]!.time, weekly.time);
});

test('two events of one source stay two, even when a third sheet looks like both', () => {
  const ideas = toIdeas([event('one:1', 'Pukeko'), event('one:2', 'Pukeko Festival'), event('two:1', 'Pukeko')]);
  assert.deepEqual(ids(ideas), [['one:1', 'two:1'], ['one:2']]);
  assert.deepEqual([ideas[0]!.maybe, ideas[1]!.maybe], [['one:2'], ['one:1']]);
});

test('two names are compared in the order of the list, even when the sources are mixed', () => {
  const [kea, moa] = [event('two:1', 'Tui Kea'), event('one:2', 'Tui Tuis Moa')];
  assert.deepEqual([doubts([kea, moa]), doubts([moa, kea])], [0, 2]);
  const first = event('one:1', 'Pukeko');
  assert.deepEqual([doubts([first, kea, moa]), doubts([first, moa, kea])], [0, 2]);
});

test('a sheet without hour does not join the matinee and the evening', () => {
  const ideas = toIdeas([
    event('one:1', 'Pukeko', { time: on('2030-02-09T14:00', null) }),
    event('three:1', 'Pukeko', { time: on('2030-02-09T20:00', null) }),
    event('two:1', 'Pukeko'),
  ]);
  assert.deepEqual(ids(ideas), [['one:1', 'two:1'], ['three:1']]);
  assert.deepEqual(ideas[1]!.maybe, ['one:1']);
});

test('a doubt keeps two ideas that name each other', () => {
  const party = event('two:1', 'Pukeko Avenue Party');
  const ideas = toIdeas([event('one:1', 'Pukeko Avenue'), party, event('three:1', 'Pukeko Avenue')]);
  assert.deepEqual(ids(ideas), [['one:1', 'three:1'], ['two:1']]);
  assert.deepEqual([ideas[0]!.maybe, ideas[1]!.maybe], [['two:1'], ['one:1']]);
  assert.equal('maybe' in party, false);
});

test('the page of a venue does not make one event of all it hosts', () => {
  const venue = { officialUrl: 'https://hall.example/events' };
  const ideas = toIdeas([event('one:1', 'Pukeko Ball', venue), event('one:2', 'Tui Ball', venue), event('two:1', 'Kererū Pukeko', venue)]);
  assert.equal(ideas.length, 3);
});

test('every link is kept, each page once', () => {
  const [idea] = toIdeas([
    event('one:1', 'Pukeko', { officialUrl: 'https://www.pukeko.example/' }),
    event('two:1', 'Pukeko', { officialUrl: 'http://pukeko.example' }),
    event('three:1', 'Pukeko', { officialUrl: 'https://tickets.example/pukeko' }),
  ]);
  const { sources, official } = linksOf(idea!);
  assert.deepEqual(sources.map(({ site }) => site), ['one', 'three', 'two']);
  assert.deepEqual(official, ['https://www.pukeko.example/', 'https://tickets.example/pukeko']);
});

test('another hour on another site is told', () => {
  const [idea] = toIdeas([
    event('one:1', 'Pukeko', { time: on('2030-02-09T19:00', null) }),
    event('two:1', 'Pukeko', { time: on('2030-02-09T19:30', null) }),
  ]);
  assert.deepEqual(linksOf(idea!).sources.map(({ conflict }) => conflict), [null, 'hours']);
});

const PAGE = 'https://walks.example/link/lake.aspx';
const walk = (id: string, readAt: string, part: Partial<Opportunity> = {}) => {
  const o = opportunity(id, { name: 'Lake Track', type: 'walk', time: { kind: 'daylight', alertsUrl: null }, ...part });
  return { ...o, source: { ...o.source, url: PAGE, readAt } };
};

test('a walk gathered by hand joins the one its page gives, and keeps what a person wrote', () => {
  const byHand = walk('file:lake', '2030-01-01T00:00:00Z', {
    tags: ['day-walk', 'beach'], summary: 'Le plus beau lac.', interest: { level: 5, basis: 'rated' }, minutes: { min: 300, max: 300 },
    details: { 'Distance (km)': 9, 'D+ (m)': 400, 'Durée annoncée': '5 h', 'À savoir sur la durée': 'Doublée' },
    place: { name: 'Otago', lat: -45, lon: 170, exact: true, island: 'south' },
  });
  const fetched = walk('site:1', '2030-02-01T00:00:00Z', {
    tags: ['short-walk'], summary: 'A lake.', minutes: { min: 60, max: 90 }, details: { 'Distance annoncée': '4 or 5 km', 'Durée annoncée': '1 hr', Chiens: 'No dogs.' },
    place: { name: 'Lake area, Otago', lat: -45.1, lon: 170.1, exact: false, island: 'south' },
  });
  const ideas = toIdeas([byHand, fetched]);
  assert.deepEqual(ids(ideas), [['site:1', 'file:lake']]);
  const idea = ideas[0]!;
  assert.deepEqual([idea.summary, idea.interest, idea.minutes], [byHand.summary, byHand.interest, byHand.minutes]);
  assert.deepEqual(idea.tags, ['day-walk', 'beach'], 'the tag goes with the duration shown');
  assert.deepEqual(idea.details, {
    'D+ (m)': 400, 'Distance annoncée': '4 or 5 km', 'Durée annoncée': '5 h', 'À savoir sur la durée': 'Doublée', Chiens: 'No dogs.',
  });
  assert.deepEqual(idea.place, { ...byHand.place, name: 'Lake area, Otago' });
  assert.deepEqual(linksOf(idea).sources.map(({ readAt }) => readAt), ['2030-02-01T00:00:00Z']);
});

test('a walk with a hut on the way keeps saying so', () => {
  const byHand = walk('file:hut', '2030-01-01T00:00:00Z', { tags: ['day-walk', 'multi-day-walk'], interest: { level: 5, basis: 'rated' }, minutes: { min: 840, max: 840 } });
  const fetched = walk('site:hut', '2030-02-01T00:00:00Z', { tags: ['day-walk'], minutes: { min: 420, max: 840 } });
  assert.deepEqual(toIdeas([byHand, fetched])[0]!.tags, ['day-walk', 'multi-day-walk']);
});

test('without a rating by hand, the last one read speaks', () => {
  const old = walk('file:lake', '2030-01-01T00:00:00Z', { summary: 'Old.', interest: { level: 3, basis: 'estimated' }, minutes: { min: 300, max: 300 } });
  const fetched = walk('site:1', '2030-02-01T00:00:00Z', { summary: 'New.', minutes: { min: 60, max: 90 } });
  const [idea] = toIdeas([old, fetched]);
  assert.deepEqual([idea!.summary, idea!.interest, idea!.minutes], ['New.', old.interest, fetched.minutes]);
});

test('a duration only known by hand keeps its own explanation', () => {
  const byHand = walk('file:lake', '2030-01-01T00:00:00Z', { minutes: { min: 300, max: 300 }, details: { 'Durée annoncée': '5 h' } });
  const fetched = walk('site:1', '2030-02-01T00:00:00Z', { details: { 'Durée annoncée': '5 hr to the hut', 'À savoir sur la durée': 'À vérifier' } });
  const [idea] = toIdeas([fetched, byHand]);
  assert.deepEqual([idea!.minutes, idea!.details], [byHand.minutes, { 'Durée annoncée': '5 h' }]);
});

test('one page for several walks of a source joins nothing', () => {
  const at = '2030-01-01T00:00:00Z';
  assert.equal(toIdeas([walk('file:a', at), walk('file:b', at), walk('site:1', at)]).length, 3);
});

test('the public holidays of an imported file are no ideas, the event of the same day is', () => {
  const holiday = event('file:1', 'Férié : Waitangi Day', { type: 'service' });
  const others = [event('file:2', 'Waitangi Day'), event('file:3', 'Laverie', { type: 'service' })];
  assert.deepEqual(ids(toIdeas([holiday, ...others])), [['file:2'], ['file:3']]);
});
