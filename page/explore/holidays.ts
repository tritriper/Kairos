import { simplify, type PlaceName } from '../../shared/place-name.ts';
import { dayOf, type Range } from './days.ts';
import { distance, type Point } from './select.ts';

/**
 * 2027, as published on employment.govt.nz (see E23 in `.ia/sources/sources.md`), to complete once a year.
 * Two days: on a weekend, those who do not work that day have the second one instead.
 */
const NATIONAL: [name: string, ...days: string[]][] = [
  ['jour de l’an', '2027-01-01'],
  ['lendemain du jour de l’an', '2027-01-02', '2027-01-04'],
  ['Waitangi Day', '2027-02-06', '2027-02-08'],
  ['Vendredi saint', '2027-03-26'],
  ['lundi de Pâques', '2027-03-29'],
  ['ANZAC Day', '2027-04-25', '2027-04-26'],
  ['King’s Birthday', '2027-06-07'],
  ['Matariki', '2027-06-25'],
  ['Labour Day', '2027-10-25'],
  ['Noël', '2027-12-25', '2027-12-27'],
  ['Boxing Day', '2027-12-26', '2027-12-28'],
];

/**
 * The anniversary of each former province, and the councils of today it covers. Ruapehu and Kaikōura are between two,
 * and nobody says which: both are shown there.
 */
const REGIONAL: { name: string; day: string; councils: string[] }[] = [
  { name: 'anniversaire de Wellington', day: '2027-01-25', councils: [
    'Wellington City', 'Porirua City', 'Lower Hutt City', 'Upper Hutt City', 'Kapiti Coast District', 'Masterton District',
    'Carterton District', 'South Wairarapa District', 'Horowhenua District', 'Palmerston North City', 'Manawatu District',
    'Tararua District', 'Rangitikei District', 'Whanganui District', 'Ruapehu District',
  ] },
  { name: 'anniversaire d’Auckland', day: '2027-02-01', councils: [
    'Auckland', 'Far North District', 'Whangarei District', 'Kaipara District', 'Waikato District', 'Hamilton City',
    'Waipa District', 'Matamata-Piako District', 'Hauraki District', 'Thames-Coromandel District', 'South Waikato District',
    'Ōtorohanga District', 'Waitomo District', 'Taupo District', 'Western Bay of Plenty District', 'Tauranga City',
    'Rotorua District', 'Kawerau District', 'Whakatane District', 'Ōpōtiki District', 'Gisborne District', 'Ruapehu District',
  ] },
  { name: 'anniversaire de Nelson', day: '2027-02-01', councils: ['Nelson City', 'Tasman District', 'Buller District'] },
  { name: 'anniversaire de Taranaki', day: '2027-03-08', councils: ['New Plymouth District', 'Stratford District', 'South Taranaki District'] },
  { name: 'anniversaire d’Otago', day: '2027-03-22', councils: [
    'Dunedin City', 'Clutha District', 'Central Otago District', 'Queenstown-Lakes District', 'Waitaki District',
  ] },
  { name: 'anniversaire de Southland', day: '2027-03-30', councils: ['Southland District', 'Gore District', 'Invercargill City'] },
  { name: 'anniversaire de South Canterbury', day: '2027-09-27', councils: ['Timaru District', 'Mackenzie District', 'Waimate District'] },
  { name: 'anniversaire de Hawke’s Bay', day: '2027-10-22', councils: [
    'Napier City', 'Hastings District', 'Central Hawke’s Bay District', 'Wairoa District',
  ] },
  { name: 'anniversaire de Marlborough', day: '2027-11-01', councils: ['Marlborough District', 'Kaikoura District'] },
  { name: 'anniversaire de Canterbury', day: '2027-11-12', councils: [
    'Christchurch City', 'Selwyn District', 'Waimakariri District', 'Hurunui District', 'Ashburton District', 'Kaikoura District',
  ] },
  { name: 'anniversaire de Westland', day: '2027-11-29', councils: ['Westland District', 'Grey District'] },
  { name: 'anniversaire des îles Chatham', day: '2027-11-29', councils: ['Chatham Islands Territory'] },
];

const byCouncil = new Map<string, { name: string; day: string }[]>();
for (const { councils, ...holiday } of REGIONAL) {
  for (const council of councils.map(simplify)) byCouncil.set(council, [...(byCouncil.get(council) ?? []), holiday]);
}

export interface Holiday {
  day: string;
  name: string;
}

/** The public holidays of the range, in order: those of the whole country, and those of the region of the place, if any. */
export function holidaysIn(range: Range, center: Point | null, places: PlaceName[]): Holiday[] {
  const [first, last] = [dayOf(range.start), dayOf(range.end)];
  const national = NATIONAL.flatMap(([name, ...days]) => days.map((day, rank) => ({ day, name: rank === 0 ? name : `${name}, reporté` })));
  return [...national, ...(center ? regional(center, places) : [])]
    .filter(({ day }) => first <= day && day <= last)
    .toSorted((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** Those of the closest place that belongs to one council: « North Island » belongs to all of them. */
function regional(center: Point, places: PlaceName[]): Holiday[] {
  let found: Holiday[] = [];
  let closest = Infinity;
  for (const place of places) {
    const own = place.districts.length === 1 && byCouncil.get(simplify(place.districts[0]!));
    if (!own) continue;
    const km = distance(center, place);
    if (km < closest) [found, closest] = [own, km];
  }
  return found;
}
