import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { PlaceFinder } from '../../server/place-finder.ts';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** Saturday 4 May 2030 in New Zealand. */
const NOW = new Date('2030-05-03T20:00:00Z');

const SHEET = 'https://docs.google.com/spreadsheets/d/e/invented/pub?gid=1&single=true&output=csv';
const HEAD = 'Name,Region,Island,Day,Time,Address,Latitude,Longitude,Website,Image,Seasonal,SeasonMonths,Note';

/** An invented market, in the format of the real list. */
const market = (changes: Record<string, string> = {}) => {
  const cells: Record<string, string> = {
    Name: "Invented Farmers' Market",
    Region: 'Otago',
    Island: 'South',
    Day: 'Sunday',
    Time: '8.30am - 12pm',
    Address: 'Invented Carpark, 1 Invented Street, Clyde',
    Latitude: '-45.19',
    Longitude: '169.32',
    Website: 'https://example.org/market',
    Seasonal: 'No',
    ...changes,
  };
  return HEAD.split(',').map((column) => `"${(cells[column] ?? '').replaceAll('"', '""')}"`).join(',');
};

const places = {
  finder: async () =>
    new PlaceFinder([
      { name: 'Clyde', kind: 'Town', isFormer: false, districts: ['Central Otago District'], lat: -45.188, lon: 169.317 },
    ]),
};
const { signal } = new AbortController();
const read = () => readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, places, signal });

function site(csv: string, page = `<script>var SHEET_CSV_URL = "${SHEET}";</script>`) {
  return mock.method(globalThis, 'fetch', async (url: string | URL) =>
    new Response(String(url) === SHEET ? csv : page));
}

async function readOne(changes?: Record<string, string>) {
  site([HEAD, market(changes)].join('\r\n'));
  const { opportunities, rejected } = await read();
  mock.restoreAll();
  assert.deepEqual(rejected, []);
  assert.equal(opportunities.length, 1);
  return opportunities[0]!;
}

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test('a market is open every week at its hours', async () => {
  const found = await readOne({ Note: 'Bring a "big" bag, and coins.' });
  assert.equal(found.id, 'farmers-markets:invented-farmers-market');
  assert.equal(found.type, 'market');
  assert.equal(found.summary, 'Bring a "big" bag, and coins.');
  assert.deepEqual(found.time, { kind: 'recurring', hours: 'Su 08:30-12:00' });
  assert.equal(found.confirmed, true);
  assert.deepEqual(found.price, { kind: 'unknown' });
  assert.equal(found.details.Adresse, 'Invented Carpark, 1 Invented Street, Clyde');
  assert.equal(found.officialUrl, 'https://example.org/market');
});

test('the pin of the list is approximate, and the town replaces a missing one', async () => {
  const place = { name: 'Invented Carpark, Clyde', island: 'south', exact: false };
  assert.deepEqual((await readOne()).place, { ...place, lat: -45.19, lon: 169.32 });
  assert.deepEqual((await readOne({ Latitude: '' })).place, { ...place, lat: -45.188, lon: 169.317 });
});

test('a seasonal market only has the dates of its season', async () => {
  const { time } = await readOne({ Day: 'Thursday', Seasonal: 'Yes', SeasonMonths: 'Nov-Feb' });
  assert.ok(time.kind === 'dated');
  assert.deepEqual(time.slots[0], { start: '2030-11-07T08:30', end: '2030-11-07T12:00' });
  assert.equal(time.slots.at(-1)?.start, '2031-02-27T08:30');
  assert.equal(time.slots.length, 17);
});

test('months are read in full or cut short', async () => {
  const { time } = await readOne({ Seasonal: 'Yes', SeasonMonths: 'September – Sept' });
  assert.ok(time.kind === 'dated');
  assert.deepEqual(time.slots.map(({ start }) => start.slice(0, 10)), [
    '2030-09-01', '2030-09-08', '2030-09-15', '2030-09-22', '2030-09-29',
  ]);
});

test('a place that the text of the page contradicts is to be checked', async () => {
  assert.match(String((await readOne({ Name: 'Katikati Sunday Farmers Market' })).details.Lieu), /^À vérifier/);
  assert.equal((await readOne()).details.Lieu, undefined);
});

test('a season that cannot be read leaves a doubt', async () => {
  const texts = ['', 'Summer', 'Oct-Apr (closed Jan)', 'Oct-Apr, Jul', 'Nov-Dec-Feb', 'Octopus-Apr'];
  const seasons = texts.map((SeasonMonths) => ({ Seasonal: 'Yes', SeasonMonths }));
  for (const season of [...seasons, { Seasonal: 'Summer only' }]) {
    const { confirmed, details, time } = await readOne(season);
    assert.equal(confirmed, false);
    assert.match(String(details.Saison), /^À vérifier/);
    assert.equal(time.kind, 'recurring');
  }
});

test('several days are read, a rhythm in words is shown to be checked', async () => {
  const hoursOn = async (Day: string) => {
    const { time } = await readOne({ Day });
    return time.kind === 'recurring' ? time.hours : assert.fail('no rhythm');
  };
  assert.equal(await hoursOn('Saturday & Sunday'), 'Sa,Su 08:30-12:00');
  assert.equal(await hoursOn('Tues and Thurs'), 'Tu,Th 08:30-12:00');
  for (const day of ['First Sunday', 'Monthly', '']) assert.equal(await hoursOn(day), null, day);
  assert.equal((await readOne({ Day: 'First Sunday' })).details.Horaires, 'À vérifier : « First Sunday, 8.30am - 12pm »');
  assert.equal((await readOne({ Day: '', Time: '' })).details.Horaires, 'À vérifier : le site ne les donne pas');
});

test('a link that is not a web address is left out', async () => {
  assert.equal((await readOne({ Website: 'ask at the i-SITE' })).officialUrl, null);
});

test('empty rows are skipped', async () => {
  site([HEAD, market(), ',,,,,,,,,,,,', market({ Name: 'Other Market' }), ''].join('\n'));
  assert.equal((await read()).read, 2);
});

test('a page without its list, other columns or an empty list is a failure', async () => {
  site('', '<html></html>');
  await assert.rejects(read(), /ne donne plus/);
  mock.restoreAll();
  site('<html>Sign in</html>');
  await assert.rejects(read(), /Colonnes absentes/);
  mock.restoreAll();
  site(HEAD);
  await assert.rejects(read(), /vide/);
});
