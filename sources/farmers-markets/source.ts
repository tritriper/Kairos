import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import { hoursInText, type Hours } from '../hours.ts';
import { defineSource, plainText, webAddress } from '../source.ts';

const COLUMNS = [
  'Name', 'Region', 'Day', 'Time', 'Address', 'Latitude', 'Longitude', 'Website', 'Seasonal', 'SeasonMonths', 'Note',
] as const;

/** A row of the list: the text of each cell, empty when the organisation left it so. */
export type Market = Record<(typeof COLUMNS)[number], string>;

const PAGE = 'https://www.farmersmarkets.org.nz/find-a-market/';
/** The page builds its map from a sheet published by the organisation, and names it in its script. */
const SHEET = /https:\/\/docs\.google\.com\/spreadsheets\/[^"'\s]+output=csv/;

const DAY_MS = 86_400_000;
/** A seasonal market gets its dates one year ahead, so that its next season is always there. */
const DAYS_AHEAD = 365;
const WEEKDAY = /^(sun|mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?)(days?)?$/i;
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november',
  'december',
];

/** What the text of the page adds to its sheet, by key. */
const DOUBTS_ON_PLACE = new Map([
  ['katikati-sunday-farmers-market', 'À vérifier : la page dit « Town Centre » en été, cette adresse en hiver'],
]);

export default defineSource<Market>({
  id: 'farmers-markets',
  name: 'Farmers Markets New Zealand',
  site: PAGE,
  gives: 'Les marchés fermiers de tout le pays, avec leur jour et leurs heures.',
  status: 'automatic',
  // The site publishes no terms of use: this footer is all it says.
  terms: [{ quote: 'Copyright Farmers Markets New Zealand © 2026', url: PAGE }],
  everyHours: 24 * 7,
  validDays: 30,

  async *read({ fetch }) {
    const sheet = SHEET.exec(await (await fetch(PAGE)).text())?.[0];
    if (!sheet) throw new Error('La page ne donne plus l’adresse de sa liste de marchés.');
    const [head = [], ...rows] = parseCsv(await (await fetch(sheet)).text());
    const missing = COLUMNS.filter((column) => !head.includes(column));
    if (missing.length > 0) throw new Error(`Colonnes absentes de la liste : ${missing.join(', ')}`);
    const filled = rows.filter((row) => row.some(Boolean));
    if (filled.length === 0) throw new Error('Liste de marchés vide.');
    for (const row of filled) {
      yield Object.fromEntries(COLUMNS.map((column) => [column, row[head.indexOf(column)] ?? ''])) as Market;
    }
  },

  map(market) {
    const { Name: name, Address: address } = market;
    const { details, ...when } = timeOf(market);
    const key = name.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\d]+/gu, '-');
    const doubtOnPlace = DOUBTS_ON_PLACE.get(key);
    return {
      key,
      type: 'market',
      tags: ['food-drink'],
      name,
      summary: plainText(market.Note),
      place: placeOf(market),
      ...when,
      details: {
        ...details,
        ...(address && { Adresse: address }),
        ...(doubtOnPlace && { Lieu: doubtOnPlace }),
        'Jours fériés': 'À vérifier : le site ne dit pas si le marché a lieu',
      },
      url: PAGE,
      officialUrl: webAddress(market.Website),
    };
  },
});

function placeOf({ Address, Region, Latitude, Longitude }: Market): Draft['place'] {
  const parts = Address.split(',').map((part) => part.trim()).filter(Boolean);
  const name = [...new Set([parts[0], parts.at(-1)])].filter(Boolean).join(', ') || Region;
  if (!Latitude || !Longitude) return { name, near: Address, ...(Region && { region: Region }) };
  // The pins are up to 2 km away from the address: Maps must search for the name instead.
  return { name, lat: Number(Latitude), lon: Number(Longitude), exact: false };
}

type When = Pick<Draft, 'time' | 'confirmed'> & { details: Record<string, string> };

/** Every week, or the dates of the season. What cannot be read is shown as it is, to be checked. */
function timeOf({ Day, Time, Seasonal, SeasonMonths }: Market): When {
  const weekdays = weekdaysIn(Day);
  const hours = hoursInText(Time);
  if (!weekdays || !hours) {
    const text = [Day, Time].filter(Boolean).join(', ');
    const details = {
      Horaires: text ? `À vérifier : « ${text} »` : 'À vérifier : le site ne les donne pas',
      ...(SeasonMonths && { Saison: SeasonMonths }),
    };
    return { time: { kind: 'recurring', hours: null }, details };
  }
  const isSeasonal = SeasonMonths !== '' || !/^(no?|false|0)?$/i.test(Seasonal);
  const months = monthsIn(SeasonMonths);
  if (isSeasonal && months) {
    return { time: { kind: 'dated', slots: seasonSlots(weekdays, months, hours) }, details: {} };
  }
  const osm = `${weekdays.map((day) => WEEKDAYS[day]).join(',')} ${hours.from}${hours.to ? `-${hours.to}` : '+'}`;
  return {
    time: { kind: 'recurring', hours: osm },
    confirmed: !isSeasonal,
    details: isSeasonal ? { Saison: `À vérifier : « ${SeasonMonths || Seasonal} »` } : {},
  };
}

/** « Sunday », « Saturday & Sunday »; null when the text says more, such as « First Sunday ». */
function weekdaysIn(text: string): number[] | null {
  const words = text.split(/[\s,&/]+/).filter((word) => word && word.toLowerCase() !== 'and');
  const days = words.map((word) => (WEEKDAY.test(word) ? WEEKDAYS.indexOf(word[0]!.toUpperCase() + word[1]!.toLowerCase()) : -1));
  return days.length > 0 && !days.includes(-1) ? days : null;
}

/** « Oct-Apr » gives 9, 10, 11, 0, 1, 2, 3. Null for anything else. */
function monthsIn(text: string): number[] | null {
  const names = /^([a-z]{3,})\s*[-–]\s*([a-z]{3,})$/.exec(text.toLowerCase())?.slice(1) ?? [];
  const [first = -1, last = -1] = names.map((name) => MONTHS.findIndex((month) => month.startsWith(name)));
  if (first < 0 || last < 0) return null;
  return Array.from({ length: ((last - first + 12) % 12) + 1 }, (_, i) => (first + i) % 12);
}

function seasonSlots(weekdays: number[], months: number[], { from, to }: Hours) {
  const today = Date.parse(toNzLocal(Date.now()).slice(0, 10));
  return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(today + i * DAY_MS))
    .filter((date) => weekdays.includes(date.getUTCDay()) && months.includes(date.getUTCMonth()))
    .map((date) => date.toISOString().slice(0, 10))
    .map((day) => ({ start: `${day}T${from}`, end: to && `${day}T${to}` }));
}

/** Rows and trimmed cells. A quoted cell may hold commas, line breaks and doubled quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain = '', separator] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1)!.push((quoted?.replaceAll('""', '"') ?? plain).trim());
    if (separator !== ',') rows.push([]);
  }
  return rows;
}
