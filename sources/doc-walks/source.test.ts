import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { readSource } from '../../server/reader.ts';
import { noRedaction } from '../../server/vault.ts';
import source from './source.ts';

/** An invented block, as the site writes the facts with an icon. */
const block = (attributes: string, body: string) =>
  `<doc-single-category ${attributes} use-mapper>
     <template #description> ${body} </template>
   </doc-single-category>`;
const distance = (text: string, icon = 'Return via same track', way = 'return via same track') =>
  block(`category-name="DistanceType"\n icon="${icon}"`, `<p><strong>${text} </strong> ${way}</p>`);
const walking = (time: string, grade = 'Grade 2: Moderate') =>
  block('header="Walking and tramping" category-name="Difficulty" icon="Moderate"', `<div><span>${time}</span><br /><a href="/c/">\n${grade} </a></div>`);
const dogs = block('header="Dog access"', '<div>\nNo dogs. <a href="/pets">Other pets on conservation land rules.</a></div>');

/** An invented page, in the format of the real ones. */
const page = (facts: string, introduction = 'A quiet track &amp; a lake.') =>
  `<head><meta property="og:title" content="Invented Lake Track" /></head>
   Located in <a class="where-park" href="/p/">Invented area</a> in the <a class="where-region" href="/r/">Otago</a> region
   <doc-introduction-text> ${introduction} </doc-introduction-text>
   <div class="doc-key-details group">${facts}</div><div class="doc-standard-overview__right-column"></div>`;

const GUID = '0A1B2C3D-0000-4000-8000-00000000000';
const feature = (index: number) => ({
  geometry: { coordinates: [168.5, -44.5] },
  properties: { OBJECTID: index, DIFFICULTY: 'Moderate', EPISERVERGUID: `${GUID}${index}` },
});
const { signal } = new AbortController();

/** Reads the source with a page for each walk; a number is an HTTP error, an error is one of the network. */
async function read(...pages: (string | number | Error)[]) {
  mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('FeatureServer')) return Response.json({ features: pages.map((_, index) => feature(index)) });
    const found = pages[Number(url.at(-6))]!;
    if (found instanceof Error) throw found;
    return typeof found === 'number' ? new Response('gone', { status: found }) : new Response(found);
  });
  return readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal });
}
afterEach(() => mock.restoreAll());

test('a page of the site becomes a walk', async () => {
  const season = block('header="Seasonal restrictions" icon="exclamation-point"', '<ul><li>Closed for lambing in October.</li></ul>');
  const { opportunities: [o] } = await read(page(distance('16 km') + walking('5-6 hr return') + season + dogs));
  assert.equal(o!.id, 'doc-walks:0a1b2c3d000040008000000000000000');
  assert.equal(o!.source.url, 'https://www.doc.govt.nz/link/0a1b2c3d000040008000000000000000.aspx');
  assert.equal(o!.name, 'Invented Lake Track');
  assert.equal(o!.summary, 'A quiet track & a lake.');
  assert.deepEqual([o!.place.name, o!.place.exact], ['Invented area, Otago', false]);
  assert.deepEqual(o!.minutes, { min: 300, max: 360 });
  assert.deepEqual(o!.tags, ['day-walk']);
  assert.deepEqual(o!.details, {
    'Distance (km)': 16, Parcours: 'Aller-retour', 'Niveau DOC': 'Modéré', 'Durée annoncée': '5-6 hr return',
    'Selon la saison': 'Closed for lambing in October.', Chiens: 'No dogs.',
  });
});

test('what the page does not say stays unknown', async () => {
  const { opportunities: [o] } = await read(page(walking(''), ''));
  assert.deepEqual([o!.minutes, o!.summary, o!.tags, o!.price], [null, null, [], { kind: 'unknown' }]);
  assert.deepEqual(o!.details, { 'Niveau DOC': 'Modéré' });
});

test('the distance is that of the whole walk, and only when there is one', async () => {
  const { opportunities } = await read(
    page(distance('6 km one way') + walking('4 hr return')),
    page(distance('430 m', 'Loop', 'loop') + walking('10 min')),
    page(distance('3 km | 9 km') + walking('1 hr')),
    page(block('header=""\n icon="distance"', '<span><p><strong>7.5 km</strong></p></span>') + walking('')),
  );
  assert.deepEqual(opportunities.map(({ details }) => details['Distance (km)']), [12, 0.43, undefined, 7.5]);
  assert.equal(opportunities[2]!.details['Distance annoncée'], '3 km | 9 km');
  assert.deepEqual(opportunities.map(({ tags }) => tags[0]), ['day-walk', 'short-walk', 'short-walk', 'day-walk']);
});

test('a few hard kilometres are no stroll', async () => {
  const { opportunities } = await read(page(distance('4 km', 'Loop', 'loop') + walking('8 - 10 hr')), page(walking('45 min return')));
  assert.deepEqual(opportunities.map(({ tags }) => tags), [['day-walk'], ['short-walk']]);
});

test('a failing page is asked again at the end', async () => {
  let calls = 0;
  mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('FeatureServer')) return Response.json({ features: [feature(0), feature(1)] });
    if ((calls += 1) === 1) throw new TypeError('fetch failed');
    return new Response(page(walking('1 hr')));
  });
  const { opportunities, rejected } = await readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal });
  assert.deepEqual([opportunities.length, rejected.length], [2, 0]);
});

test('a length that cannot be told has no tag', async () => {
  const { opportunities } = await read(
    page(distance('4 km') + walking('2 hr up, 3 hr down')),
    page(distance('4 km') + walking('')),
    page(distance('88 km') + walking('')),
    page(distance('18 km one way', '', '') + walking('1 day')),
  );
  assert.deepEqual(opportunities.map(({ tags }) => tags), [[], [], [], ['day-walk']]);
  assert.equal(opportunities[3]!.details['Distance annoncée'], '18 km one way');
});

test('several days on foot are told apart, even when the time is unclear', async () => {
  const { opportunities } = await read(page(walking('2-3 days')), page(walking('4-5 days, see each track')));
  assert.deepEqual(opportunities.map(({ tags }) => tags), [['multi-day-walk'], ['multi-day-walk']]);
  assert.equal(opportunities[1]!.details['À savoir sur la durée'], 'À vérifier');
});

test('every grade of a page is kept, in French', async () => {
  const { opportunities } = await read(
    page(walking('1 hr', 'Grade 2: Moderate\n Grade 4: Advanced')),
    page(walking('1 hr', 'Wheelchair accessible short walk')),
  );
  assert.deepEqual(opportunities.map(({ details }) => details['Niveau DOC']), ['Modéré, Avancé', 'Accessible en fauteuil roulant']);
});

test('a track for bikes only is left out', async () => {
  const { read: count, opportunities, rejected } = await read(page(block('header="Mountain biking"', '<span>1 hr</span>')));
  assert.deepEqual([count, opportunities.length, rejected.length], [1, 0, 0]);
});

test('a page taken down does not stop the others; an unknown page does', async () => {
  const good = page(walking('1 hr'));
  const { opportunities, rejected } = await read(404, 500, new TypeError('fetch failed'), good);
  assert.deepEqual([opportunities.length, rejected.map(({ count }) => count)], [1, [3]]);
  await assert.rejects(read(good, '<html>New site</html>'), /Page sans description/);
  await assert.rejects(read(403, good), /HTTP 403/);
});

test('« Tester » does not read the whole layer first', async () => {
  const calls = mock.method(globalThis, 'fetch', async (url: string) =>
    url.includes('FeatureServer') ? Response.json({ features: [feature(0), feature(1)] }) : new Response(page(walking('1 hr'))));
  const { read: count } = await readSource({ ...source, pauseMs: 0 }, { secrets: {}, redact: noRedaction, signal, limit: 2 });
  assert.deepEqual([count, calls.mock.callCount()], [2, 3]);
});
