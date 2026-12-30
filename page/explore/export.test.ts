import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opportunity } from './example.ts';
import { favouritesCsv } from './export.ts';
import { write } from './notebook.ts';

const NOW = '2030-02-10T09:00';
const lake = opportunity('doc:lake', { name: 'Lake "Rotopounamu", the loop', type: 'walk', time: { kind: 'daylight', alertsUrl: null }, minutes: { min: 120, max: 120 } });
const gig = opportunity('b:gig', {
  name: 'Whānau gig',
  time: { kind: 'dated', slots: [{ start: '2030-02-01', end: '2030-02-01' }, { start: '2030-02-14T19:00', end: '2030-02-14T22:30' }] },
  place: { name: 'Waitangi', lat: -43.95, lon: -176.55, exact: false, island: 'chatham' },
});
const past = opportunity('b:past', { time: { kind: 'dated', slots: [{ start: '2030-02-01', end: '2030-02-01' }] } });
const museum = opportunity('osm:museum', { type: 'museum' });
const all = [lake, gig, past, museum];

/** Reads the lines back as objects. No cell of these tests has « "," » inside. */
const read = (csv: string) => {
  const [titles, ...rows] = csv.split('\r\n').map((line) => line.slice(1, -1).split('","').map((one) => one.replaceAll('""', '"')));
  return rows.map((row) => Object.fromEntries(row.map((value, index) => [titles![index]!, value])));
};

test('each favourite is one line, done or not, with what My Maps needs to place it', () => {
  let notebook = write({}, lake, { favourite: true, done: true, note: 'Bring water\n\nand "snacks"\n' }, all);
  notebook = write(notebook, gig, { favourite: true }, all);
  notebook = write(notebook, museum, { done: true, note: 'Not a favourite' }, all);
  const rows = read(favouritesCsv(notebook, all, NOW));
  assert.equal(rows.length, 2);
  assert.deepEqual(
    [rows[0]!.Nom, rows[0]!.Latitude, rows[0]!.Longitude, rows[0]!.Type, rows[0]!.Durée, rows[0]!.Fait, rows[0]!.Note, rows[0]!.Quand],
    ['Lake "Rotopounamu", the loop', '-38.69', '176.07', 'Rando', '2 h', 'oui', 'Bring water / and "snacks"', ''],
  );
  assert.deepEqual(
    [rows[1]!.Nom, rows[1]!.Longitude, rows[1]!.Quand, rows[1]!['À vérifier'], rows[1]!.Fait],
    ['Whānau gig', '-176.55', 'jeu. 14 févr., 19 h à 22 h 30', 'position approximative', 'non'],
  );
});

test('what is over says so', () => {
  assert.equal(read(favouritesCsv(write({}, past, { favourite: true }, all), all, NOW))[0]!.Quand, 'terminé');
});

test('the identifier stays the same when another source of the same event speaks first', () => {
  const twin = { ...lake, id: 'other:lake' };
  const notebook = write({}, { ...lake, others: [twin] }, { favourite: true }, all);
  const ids = [{ ...lake, others: [twin] }, { ...twin, others: [lake] }].map((idea) => read(favouritesCsv(notebook, [idea], NOW))[0]!.Identifiant);
  assert.deepEqual(ids, ['doc:lake', 'doc:lake']);
});

test('what has to be checked does not depend on the hour of the export', () => {
  const walk = { ...lake, minutes: { min: 180, max: 300 } };
  const notebook = write({}, walk, { favourite: true }, all);
  for (const hour of ['09:00', '15:30', '22:00']) {
    assert.equal(read(favouritesCsv(notebook, [walk], `2030-02-10T${hour}`))[0]!['À vérifier'], '', hour);
  }
});
