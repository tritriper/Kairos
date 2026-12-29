import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { toIdeas } from './ideas.ts';

/** About a kilometre. */
const KM = 0.009;

/** An invented museum, `km` north of the others. */
function museum(id: string, name: string, km = 0, part: Partial<Opportunity> = {}): Opportunity {
  const [source] = id.split(':');
  return {
    id, name, type: 'museum', tags: ['exhibition'], summary: null, confirmed: true, closedUntil: null, minutes: null, interest: null,
    place: { name: 'Taupō', lat: -38.7 + km * KM, lon: 176.1, exact: true, island: 'north' },
    time: { kind: 'recurring', hours: null }, price: { kind: 'unknown' }, details: {}, officialUrl: null,
    source: { id: source!, site: source!, url: `https://${source}.example/${id}`, readAt: '2030-01-01T00:00:00Z', expiresAt: '2030-12-31T00:00:00Z' },
    ...part,
  };
}
const groups = (...all: Opportunity[]) => toIdeas(all).map((idea) => [idea.id, ...(idea.others ?? []).map(({ id }) => id)].toSorted().join(' + ')).toSorted();
const areOne = (one: string, other: string, km = 0.5) => groups(museum('file:1', one), museum('map:1', other, km)).length === 1;

test('the usual name of a museum is part of the full one', () => {
  assert.ok(areOne('Te Pukeko', 'Museum of New Zealand Te Pukeko Tongarewa'));
  assert.ok(areOne('The Pukeko Museum', 'Pukeko Museum'));
  assert.ok(areOne('NZ Pukeko Museum', 'Whare Kākāpō / New Zealand Pukeko Museum'));
  assert.ok(areOne('Taupō Museum', 'Taupō Museum and Art Gallery'));
  assert.ok(areOne('Taupō Art Gallery', 'Taupō Art Gallery Te Whare Kākāpō'));
});

test('neighbours and namesakes stay apart', () => {
  assert.ok(!areOne('Taupō Museum', 'Taupō Classic Car Museum'));
  assert.ok(!areOne('Tram Museum', 'Star Place', 0.05));
  assert.ok(!areOne('Pukeko House', 'Great Pukeko Museum', 2));
  assert.ok(areOne('Pukeko Museum', 'Pukeko Museum', 2));
  assert.ok(!areOne('Pukeko Museum', 'Pukeko Museum', 5));
  assert.ok(!areOne('Museum', 'Pukeko Museum'));
});

test('one museum joins one other: the closest, or the one with hours', () => {
  const file = museum('file:1', 'Pukeko');
  assert.deepEqual(groups(file, museum('map:1', 'Pukeko North', 0.1), museum('map:2', 'Pukeko South', 1)), ['file:1 + map:1', 'map:2']);
  const open = museum('map:2', 'Pukeko Museum', 0.2, { time: { kind: 'recurring', hours: '10:00-17:00' } });
  assert.deepEqual(groups(file, museum('map:1', 'Pukeko Gallery', 0.1), open), ['file:1 + map:2', 'map:1']);
});

test('the same site is enough, unless its source gives it to several museums', () => {
  const link = { officialUrl: 'https://treaty.example/' };
  const file = museum('file:1', 'Treaty Grounds', 0, link);
  assert.equal(groups(file, museum('map:1', 'Te Kākāpō', 0.2, link)).length, 1);
  assert.equal(groups(file, museum('map:1', 'Te Kākāpō', 0.2, link), museum('map:2', 'Te Weka', 0.3, link)).length, 3);
});

test('the sheet has the short name, the hours and the closure, whoever gives them', () => {
  const file = museum('file:1', 'Te Pukeko', 0, { closedUntil: '2030-06-01', time: { kind: 'recurring', hours: '10:00-17:00' } });
  const map = museum('map:1', 'Museum Te Pukeko', 0, { source: { ...museum('map:1', '').source, readAt: '2030-02-01T00:00:00Z' }, price: { kind: 'free' } });
  const [idea] = toIdeas([file, map]);
  assert.deepEqual([idea!.id, idea!.name, idea!.closedUntil, idea!.time, idea!.price], ['map:1', 'Te Pukeko', '2030-06-01', file.time, map.price]);
});

/** The price of a museum that two sources give. */
const shown = (one: Opportunity['price'], other: Opportunity['price']) =>
  toIdeas([museum('file:1', 'Pukeko', 0, { price: one }), museum('map:1', 'Pukeko', 0, { price: other })])[0]!.price;

test('the price is the one that says the most, and never free when somebody pays', () => {
  const paid = { kind: 'paid', min: 20, max: 20 } as const;
  const [vague, free, unknown] = [{ kind: 'paid', min: null, max: null }, { kind: 'free' }, { kind: 'unknown' }] as const;
  for (const [one, other, best] of [[paid, vague, paid], [paid, free, paid], [vague, free, vague], [unknown, free, free], [unknown, unknown, unknown]] as const) {
    assert.deepEqual([shown(one, other), shown(other, one)], [best, best]);
  }
});
