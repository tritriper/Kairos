import type { Tag } from '../../shared/vocabulary.ts';
import { defineSource, plainText, type ReadContext } from '../source.ts';

/** One date of a race, in the data that the page holds for search engines: only what we use. */
interface SiteEvent {
  name: string;
  description?: string;
  url: string;
  /** Days, New Zealand time. */
  startDate: string;
  endDate: string;
  eventStatus: string;
  location: {
    name: string;
    address?: { addressRegion?: string };
    /** Middle of the town. */
    geo?: { latitude: number; longitude: number };
  };
}

/** A race, or a series with all its dates. */
export interface Race {
  slug: string;
  dates: SiteEvent[];
  /** What its card shows: distances, « Trail Run », « Sold out »… */
  labels: { kind: string; text: string }[];
}

const CALENDAR = 'https://running.life/running-calendar/new-zealand';
/** Far above the real number, so that a mistake in the pages cannot make us read for ever. */
const MAX_PAGES = 60;
/** Longer than any race: it is a season, and only its first and last days are sure. */
const LONGEST_DAYS = 7;
const DAY_MS = 86_400_000;

const SPORTS: Record<string, string> = {
  'Trail Run': 'Trail', 'Road Race': 'Route', 'Backyard Ultra': 'Backyard ultra', 'Obstacle Run': 'Course à obstacles', Orienteering: 'Orientation',
  Triathlon: 'Triathlon', 'Cross Triathlon': 'Triathlon nature', Duathlon: 'Duathlon', 'Cross Duathlon': 'Duathlon nature',
  Aquathlon: 'Natation et course', Multisport: 'Multisport',
};
const DISTANCES: Record<string, string> = { 'Half Marathon': 'semi', Marathon: 'marathon' };

export default defineSource<Race>({
  id: 'running-life',
  name: 'Running.life',
  site: 'https://running.life',
  gives: 'Les courses de tout le pays : route, trail, orientation, triathlon. Seulement celles dont la date est sûre.',
  status: 'automatic',
  // The site publishes no terms of use: this footer is all it says. Its robots.txt allows these pages, one every five seconds.
  terms: [{ quote: '© 2026 running.life - All Rights Reserved.', url: CALENDAR }],
  pauseMs: 5000,
  everyHours: 24 * 3,
  validDays: 30,

  async *read(context) {
    const races = new Map<string, Race>();
    const seen = new Set<string>();
    for await (const { events, labels } of readPages(context)) {
      for (const event of events) {
        // An event moves to the next page when another one is added meanwhile.
        if (seen.has(event.url)) continue;
        seen.add(event.url);
        const slug = slugOf(event.url);
        const race = races.get(slug);
        if (race) race.dates.push(event);
        else races.set(slug, { slug, dates: [event], labels: labels.get(event.url) ?? [] });
      }
      if (context.limit !== null && races.size >= context.limit) break;
    }
    yield* races.values();
  },

  map({ slug, dates, labels }) {
    const sure = dates
      .filter(({ eventStatus }) => !/Cancelled|Postponed/.test(eventStatus))
      .toSorted((a, b) => (a.startDate < b.startDate ? -1 : 1));
    const first = sure[0];
    if (!first) return null;
    const { name, location } = first;
    if (!location.geo) throw new Error('la page ne donne pas la position');
    const region = location.address?.addressRegion?.replace(/ Region$/, '');
    const isSeason = sure.some((date) => daysOf(date) > LONGEST_DAYS);
    const textsOf = (kind: string) => labels.filter((label) => label.kind === kind).map(({ text }) => text);
    const sports = [...new Set(labels.flatMap(({ text }) => SPORTS[text] ?? []))];
    const details: Record<string, string> = {};
    const add = (label: string, value: string) => {
      if (value) details[label] = value;
    };
    add('Distances', textsOf('distance').map((text) => DISTANCES[text] ?? text).join(', '));
    add('Discipline', sports.join(', '));
    if (textsOf('status').includes('Sold out')) add('Inscription', 'Complet');
    if (isSeason) add('À savoir', 'Plusieurs dates entre la première et la dernière : à vérifier');
    const tags: Tag[] = sports.includes('Trail') ? ['official-race', 'trail'] : ['official-race'];
    return {
      key: slug,
      type: 'race',
      tags,
      name: plainText(name) ?? name,
      // For a series, it speaks of one date only.
      summary: dates.length === 1 ? plainText(first.description) : null,
      place: {
        name: region && region !== location.name ? `${location.name}, ${region}` : location.name,
        lat: location.geo.latitude,
        lon: location.geo.longitude,
        exact: false,
      },
      time: {
        kind: 'dated',
        slots: sure.flatMap((date) =>
          daysOf(date) > LONGEST_DAYS
            ? [date.startDate, date.endDate].map((day) => ({ start: day, end: day }))
            : [{ start: date.startDate, end: date.endDate }]),
      },
      confirmed: !isSeason,
      details,
      url: first.url,
    };
  },
});

const daysOf = ({ startDate, endDate }: SiteEvent) => (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;

/** « …/event/harbour-series/2030-02-11 »: each date of a series has its page. */
const slugOf = (url: string) => new URL(url).pathname.replace(/^.*\/event\//, '').replace(/\/\d{4}-\d\d-\d\d$/, '');

async function* readPages({ fetch }: Pick<ReadContext, 'fetch'>) {
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const html = await (await fetch(page === 1 ? CALENDAR : `${CALENDAR}?page=${page}`)).text();
    const cards = html.split(/(?=<div[^>]* data-race=")/).slice(1);
    const events = readEvents(html);
    // A page may hold only dates to be confirmed, which are left out of the data. Never no card at all.
    if (cards.length === 0 || (page === 1 && events.length === 0)) throw new Error('Page sans courses : le site a peut-être changé.');
    yield { events, labels: new Map(cards.map(readCard)) };
    if (!html.includes(`?page=${page + 1}"`)) return;
  }
  throw new Error(`Plus de ${MAX_PAGES} pages : le site a peut-être changé.`);
}

function readEvents(html: string): SiteEvent[] {
  for (const [, json] of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)) {
    const data = JSON.parse(json!);
    if (data['@type'] === 'ItemList') return data.itemListElement.map(({ item }: { item: SiteEvent }) => item);
  }
  return [];
}

function readCard(card: string): [string, Race['labels']] {
  const url = /data-race-url="([^"]+)"/.exec(card)?.[1] ?? '';
  const labels = [...card.matchAll(/class="label-([\w-]+)[^"]*"[^>]*>(.*?)<\/a>/gs)].flatMap(([, kind, body]) => {
    const text = plainText(body);
    return text ? [{ kind: kind!, text }] : [];
  });
  return [url, labels];
}
