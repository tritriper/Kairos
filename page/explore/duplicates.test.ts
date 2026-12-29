import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Opportunity } from '../../shared/opportunity.ts';
import { compare, timeConflict, trace } from './duplicates.ts';
import { opportunity } from './example.ts';

type Changes = Partial<Opportunity>;
const dated = (...slots: [start: string, end?: string | null][]): Opportunity['time'] => ({
  kind: 'dated',
  slots: slots.map(([start, end = start]) => ({ start, end })),
});
const weekly = (hours: string): Opportunity['time'] => ({ kind: 'recurring', hours });
const at = (name: string, lat: number, exact = true): Opportunity['place'] =>
  ({ name, lat, lon: 170.97, exact, island: 'south' });
const oamaru = at('Oamaru', -45.1, false);

/** In or near Oamaru. By default, only the position of the town is known. */
const here = (name: string, lat = -45.1, exact = false) => at(name, lat, exact);

/** The verdict, checked in both directions. By default two events of one day in one town, on two sites. */
function verdict(a: Changes, b: Changes, isOwnLink?: (link: string) => boolean) {
  const common = { time: dated(['2030-02-09']), place: oamaru };
  const one = trace(opportunity('one:1', { ...common, ...a }))!;
  const two = trace(opportunity('two:1', { ...common, ...b }))!;
  const found = compare(one, two, isOwnLink);
  assert.equal(compare(two, one, isOwnLink), found);
  return found;
}
const names = (a: string, b: string, changes: Changes = {}) => verdict({ name: a, ...changes }, { name: b, ...changes });

test('the same event under two spellings is one', () => {
  assert.equal(names('Pūkeko Festival', 'Pukeko Festival 2030'), 'same');
  assert.equal(names('Pukeko', 'The Oamaru Pukeko Music Festival'), 'same');
  assert.equal(names('Pukeko & Tui Fair', 'Pukeko and Tui Fairs'), 'same');
  assert.equal(names('Pukeko 50', 'Pukeko50'), 'same');
  assert.equal(names('Kererū Players', 'An Evening with the Kereru Players (UK), NZ Tour'), 'same');
});

test('a word that may mean another event is a doubt', () => {
  assert.equal(names('Pukeko Avenue', 'Pukeko Avenue Party'), 'maybe');
  assert.equal(names('Pukeko Festival', 'Pukeko Concert'), 'maybe');
  assert.equal(names('Pukeko Walking Group', 'Pukeko Talking Group'), 'maybe');
  assert.equal(names('Pukeko Trail Run 21 km', 'Pukeko Trail Run 10 km'), 'maybe');
  assert.equal(names('Pukeko Festival', 'Pukeko Festival: Comedy Gala'), 'maybe');
  assert.equal(names('Kererū Kings v Tūī Town', 'Kererū Queens v Tūī Town'), 'maybe');
});

test('a race is the same with or without its distance', () => {
  const race = { type: 'race' } as const;
  assert.equal(names('Pukeko', 'Pukeko Trail Run, Walk & Half Marathon', race), 'same');
  assert.equal(names('Pukeko Trail Run', 'Pukeko Half Marathon', race), 'maybe');
  for (const length of ['Half', 'Ultra']) assert.equal(names('Pukeko Marathon', `Pukeko ${length} Marathon`, race), 'maybe');
  assert.equal(names('Oamaru Half Marathon', 'Oamaru Trail Run', race), 'different');
  assert.equal(names('Pukeko', 'Pukeko Half Marathon'), 'maybe');
});

test('the weekly run of a club is not a race or an event of that day', () => {
  const club: Changes = { type: 'race', tags: ['social-run'], name: 'Oamaru Run Club', time: dated(['2030-02-09'], ['2030-02-16']) };
  assert.equal(verdict(club, { type: 'race', tags: ['official-race'], name: 'Wine Run - Oamaru' }), 'different');
  assert.equal(verdict(club, { type: 'event', name: 'Bike Festival Oamaru' }), 'different');
  assert.equal(verdict(club, club), 'same');
  // Another calendar may not say that it is a club.
  const parkrun: Changes = { ...club, name: 'Oamaru parkrun' };
  const link: Changes = { time: club.time!, officialUrl: 'https://example.org/run' };
  assert.equal(verdict({ ...club, ...link }, { ...link, name: 'Oamaru Runners' }), 'maybe');
  assert.equal(verdict(parkrun, { ...parkrun, type: 'event', tags: [] }), 'same');
});

test('common words prove nothing', () => {
  assert.equal(names('Summer Market', 'Night Market'), 'different');
  assert.equal(names('Live Music', 'Live Music'), 'maybe');
  assert.equal(names('Otago Farmers Market', 'Otago Night Run'), 'different');
  assert.equal(names('Live Music', 'Live Music', { place: at('The Pukeko, Oamaru', -45.1, false) }), 'same');
  assert.equal(names('Oamaru Farmers Market', "Oamaru Farmers' Market"), 'same');
});

test('an agricultural show is one a year in its town, whatever its name', () => {
  assert.equal(names('Oamaru A&P Show', 'Upper Pukeko Agricultural & Pastoral Association'), 'same');
  assert.equal(names('Oamaru A & P Show', 'Pukeko Agricultural, Pastoral and Industrial Society'), 'same');
  assert.equal(names('Oamaru Farmers Market', 'Pukeko A&P Show'), 'different');
  for (const held of ['Oamaru A&P Show After Party', 'Dog Trials, A&P Showgrounds', 'Antique Fair at the A & P Hall', 'Dog Trials at the Oamaru A&P Show']) {
    assert.notEqual(names('Oamaru A&P Show', held), 'same', held);
  }
  const [north, south] = [at('Oamaru', -45, false), at('Oamaru', -45.15, false)];
  assert.notEqual(verdict({ name: 'Tui A&P Show', place: north }, { name: 'Pukeko A&P Show', place: south }), 'same');
});

test('another day, hour or place is another event', () => {
  const name = 'Pukeko Players';
  const on = (time: Opportunity['time']) => ({ name, time });
  assert.equal(verdict(on(dated(['2030-02-09'])), on(dated(['2030-02-10']))), 'different');
  assert.equal(verdict(on(dated(['2030-02-09T14:00', null])), on(dated(['2030-02-09T20:00', null]))), 'different');
  assert.equal(verdict(on(dated(['2030-02-09T19:30', null])), on(dated(['2030-02-09T20:00', null]))), 'same');
  assert.equal(verdict({ name, place: at('Oamaru', -45.1) }, { name, place: at('Oamaru', -45.2) }), 'different');
  assert.equal(verdict({ name, place: at('Oamaru', -45.1) }, { name, place: at('Oamaru', -45.11) }), 'maybe');
  assert.equal(verdict({ name, place: oamaru }, { name, place: at('Dunedin', -45.87, false) }), 'different');
});

test('the same name in two towns or two venues is a doubt', () => {
  const name = 'Pukeko Parade';
  const [north, south] = [at('Oamaru', -45, false), at('Waitaki', -45.17, false)];
  assert.equal(verdict({ name, place: north }, { name, place: south }), 'maybe');
  const [church, opera] = ["Saint Tui's Church, Oamaru", 'Oamaru Opera House, Oamaru'];
  assert.equal(verdict({ name, place: at(church, -45.1, false) }, { name, place: at(opera, -45.1, false) }), 'maybe');
  assert.equal(verdict({ name, place: at(church, -45.1) }, { name, place: at(opera, -45.1, false) }), 'maybe');
  assert.equal(verdict({ name, place: at('Queens Park, Oamaru', -45.1, false) }, { name, place: at('Rotunda, Queens Park, Oamaru', -45.1) }), 'same');
  assert.equal(verdict({ name, place: at(church, -45.1) }, { name }), 'same');
});

test('what every town has the same evening is not one event', () => {
  for (const name of ['Quiz Night', 'Live Music', 'Christmas Carols', 'Anzac Day Dawn Service', 'Karaoke', 'Pub Trivia']) {
    const pair = (a: Opportunity['place'], b: Opportunity['place']) => verdict({ name, place: a }, { name, place: b });
    assert.equal(pair(here('The Tui Bar, Oamaru', -45.1, true), here('Kererū Tavern, Oamaru', -45.101, true)), 'maybe', name);
    assert.equal(pair(here("St Tui's Church, Oamaru"), here("St Pukeko's Church, Oamaru")), 'maybe', name);
    assert.equal(pair(here('Oamaru Recreation Centre'), here("St Pukeko's Church, Oamaru")), 'maybe', name);
    assert.equal(pair(here('Oamaru'), here('Weston', -45.08)), 'maybe', name);
    assert.equal(pair(here('Community Hall, Oamaru'), here('Community Hall, Weston', -45.06)), 'maybe', name);
    assert.equal(pair(here('The Tui Bar, Oamaru', -45.1, true), here('Tui Bar, Oamaru', -45.1, true)), 'same', name);
  }
  // Even a name with a word of its own is held in one bar at a time.
  const [bar, tavern] = [here('The Tui Bar, Oamaru', -45.1, true), here('Kererū Tavern, Oamaru', -45.101, true)];
  assert.equal(verdict({ name: 'Bogan Bingo', place: bar }, { name: 'Bogan Bingo', place: tavern }), 'maybe');
  assert.equal(names("New Year's Eve", "New Year's Eve Live Music"), 'maybe');
  assert.equal(names('Matariki', 'Matariki Concert'), 'maybe');
});

test('names in other alphabets, or without any letter, are read too', () => {
  assert.equal(names('春节晚会', '中秋节'), 'different');
  assert.equal(names('春节晚会', '春节晚会 2030'), 'same');
  assert.equal(names('★★', '♥'), 'different');
});

test('one evening of a season is a doubt, most of its days are enough', () => {
  const name = 'Pukeko Festival';
  const season = { name, time: dated(['2030-02-01', '2030-02-10']) };
  assert.equal(verdict(season, { name, time: dated(['2030-02-03']) }), 'maybe');
  assert.equal(verdict(season, { name, time: dated(['2030-02-03', '2030-02-10']) }), 'same');
  // After midnight is still the same evening.
  assert.equal(verdict({ name, time: dated(['2030-02-09T21:00', '2030-02-10T03:00']) }, { name }), 'same');
});

test('a date known only by its month agrees with any day in it', () => {
  const name = 'Pukeko Festival';
  const vague = { name, confirmed: false, time: dated(['2030-02-01', '2030-02-28']) };
  assert.equal(verdict(vague, { name, time: dated(['2030-02-08', '2030-02-10']) }), 'same');
  assert.equal(verdict(vague, { name, time: dated(['2030-02-27', '2030-03-02']) }), 'maybe');
});

test('a weekly market is recognised, against the same rhythm or against dates', () => {
  const name = 'Pukeko Farmers Market';
  const sundays = { name, time: weekly('Su 09:00-13:00') };
  assert.equal(verdict(sundays, { name, time: weekly('Su 09:30-13:30') }), 'same');
  assert.equal(verdict(sundays, { name, time: weekly('Sa 09:00-13:00') }), 'different');
  assert.equal(verdict(sundays, { name, time: dated(['2030-02-10T09:00'], ['2030-02-17T09:00'], ['2030-02-24T09:00']) }), 'same');
  assert.equal(trace(opportunity('one:1', { time: { kind: 'recurring', hours: null } })), null);
  assert.equal(trace(opportunity('one:1', { time: { kind: 'always' } })), null);
});

test('the same page is the same event, unless it is the page of a venue', () => {
  const a = { name: 'Pukeko Run', officialUrl: 'http://www.pukeko.example/run/?utm_source=one' };
  const b = { name: 'Tui Cycles Pukeko Run', officialUrl: 'https://pukeko.example/run' };
  assert.equal(verdict(a, b), 'same');
  assert.equal(verdict(a, b, () => false), 'maybe');
  assert.equal(verdict({ ...a, place: at('Tui Hall, Oamaru', -45.1, false) }, { ...b, place: at('Kererū Church, Oamaru', -45.1, false) }), 'maybe');
  assert.equal(verdict({ ...a, name: 'Pukeko Marathon' }, { ...b, name: 'Pukeko Half Marathon' }), 'maybe');
  assert.equal(verdict(a, { ...b, name: "Women's Pukeko Run" }), 'maybe');
  assert.equal(verdict(a, { ...b, name: 'Kererū Ball' }), 'maybe');
  assert.equal(verdict(a, { ...b, name: 'Pukeko Run Party' }), 'maybe');
  assert.equal(verdict(a, { ...b, name: 'Pukeko Run Masquerade' }), 'maybe');
  assert.equal(verdict({ ...a, name: 'Quiz Night' }, { ...b, name: 'Jazz Night' }), 'maybe');
  const [one, two] = ['one', 'two'].map((page) => ({ name: 'Pukeko Run', officialUrl: `https://tickets.example/#/${page}` }));
  assert.equal(verdict(one!, { ...two!, name: 'Tui Pukeko Run' }), 'maybe');
  assert.equal(verdict(a, { ...b, time: dated(['2030-02-10']) }), 'different');
});

test('« artist: name of the tour » is the artist, in the same venue', () => {
  const venue = { place: at('Opera House, Oamaru', -45.1, false) };
  assert.equal(names('Pukeko Players', 'Pukeko Players — Feathers: The Greatest Hits', venue), 'same');
  assert.equal(names('Pukeko Players', 'Pukeko Players — Feathers: The Greatest Hits'), 'maybe');
});

test('two events of one source are never compared', () => {
  const o = opportunity('one:1', { time: dated(['2030-02-09']) });
  assert.equal(compare(trace(o)!, trace({ ...o, id: 'one:2' })!), 'different');
});

test('another hour or other days are noticed', () => {
  const [seven, eight] = ['19:00', '20:00'].map((hour) => opportunity('one:1', { time: dated([`2030-02-09T${hour}`, null]) }));
  assert.equal(timeConflict(seven!, eight!), 'hours');
  assert.equal(timeConflict(seven!, seven!), null);
  const [both, moved] = ['14:00', '20:00'].map((hour) => opportunity('one:1', { time: dated(['2030-02-09T19:00', null], [`2030-02-10T${hour}`, null]) }));
  assert.equal(timeConflict(both!, moved!), 'hours');
  assert.equal(timeConflict(seven!, opportunity('two:1', { time: dated(['2030-02-09']) })), null);
  assert.equal(timeConflict(seven!, opportunity('two:1', { time: dated(['2030-02-09', '2030-02-10']) })), 'days');
});
