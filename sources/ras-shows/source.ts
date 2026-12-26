import { toNzLocal } from '../../shared/nz-time.ts';
import { defineSource, plainText } from '../source.ts';

/** An event as the site gives it: only what we use. The full answer also names private people. */
export interface SiteEvent {
  id: number;
  slug: string;
  title: string;
  description: string;
  url: string;
  website: string;
  /** New Zealand wall-clock, `YYYY-MM-DD HH:MM:SS`, whatever the `timezone` beside it says. */
  start_date: string;
  end_date: string;
  /** An empty list when there is none. */
  venue: { venue?: string; address?: string; city?: string } | [];
}

const EVENTS = 'https://www.ras.org.nz/wp-json/tribe/events/v1/events';
const PAGE_SIZE = 50;
const DAY_MS = 86_400_000;
/** A show under way started before today. */
const DAYS_BACK = 10;
/** A little over a year: « third Saturday of January » can move by a week. */
const DAYS_AHEAD = 380;
const SEASON_DAYS = 180;
/** The site numbers the dates of a yearly series from here; an entry of its own has a small number. */
const FIRST_SERIES_ID = 10_000_000;

/** Towns of the calendar that have namesakes, and where their show is. */
const REGIONS = new Map([['Mayfield', 'Canterbury'], ['Richmond', 'Nelson'], ['Waverley', 'Taranaki']]);

const dayFromNow = (days: number) => toNzLocal(Date.now() + days * DAY_MS).slice(0, 10);

export default defineSource<SiteEvent>({
  id: 'ras-shows',
  name: 'Royal Agricultural Society',
  site: 'https://www.ras.org.nz',
  gives: 'Les foires agricoles (A&P shows) et les concours équestres de tout le pays.',
  status: 'automatic',
  // The site publishes no terms of use: this footer is all it says.
  terms: [{ quote: 'Copyright RAS New Zealand 2026.', url: 'https://www.ras.org.nz/' }],
  everyHours: 24,
  validDays: 30,

  async *read({ fetch }) {
    const events: SiteEvent[] = [];
    for (let page = 1, pages = 1; page <= pages; page += 1) {
      const query = new URLSearchParams({
        start_date: dayFromNow(-DAYS_BACK),
        end_date: dayFromNow(DAYS_AHEAD),
        per_page: String(PAGE_SIZE),
        page: String(page),
      });
      const answer = await (await fetch(`${EVENTS}?${query}`)).json();
      if (!Array.isArray(answer.events) || !Number.isInteger(answer.total_pages)) {
        throw new Error('Réponse sans événements.');
      }
      pages = answer.total_pages;
      for (const { id, slug, title, description, url, website, start_date, end_date, venue } of answer.events) {
        events.push({ id, slug, title, description, url, website, start_date, end_date, venue });
      }
    }
    const today = dayFromNow(0);
    const editions = new Map<string, SiteEvent[]>();
    for (const event of events.toSorted((x, y) => x.start_date.localeCompare(y.start_date))) {
      if (event.end_date.slice(0, 10) < today) continue;
      const key = keyOf(event);
      editions.set(key, [...(editions.get(key) ?? []), event]);
    }
    for (const entries of editions.values()) yield nextEdition(entries);
  },

  map(event) {
    const title = plainText(event.title) ?? '';
    if (isCalledOff(event)) return null;

    const isFair = /agricultur|pastoral|A&P/i.test(title) && !isEquestrian(event);
    const isRepeated = isMadeByRule(event);
    const { venue, address, city } = Array.isArray(event.venue) ? {} : event.venue;
    const town = plainText(city);
    const region = REGIONS.get(town ?? '');
    const where = [plainText(venue), plainText(address)].filter((part) => part && part !== town);
    const { slot, hasHours } = datesOf(event);
    return {
      key: keyOf(event),
      type: 'event',
      tags: isFair ? ['community', 'family'] : ['spectator-sport'],
      // Entries are copied from year to year with the old year left in their title.
      name: title.replace(/\s+20\d\d$/, ''),
      summary: summaryOf(event.description),
      place: { name: town ?? where[0] ?? title, near: town ?? '', ...(region && { region }) },
      time: { kind: 'dated', slots: [slot] },
      confirmed: !isRepeated,
      details: {
        Genre: isFair ? 'Foire agricole (A&P show)' : 'Concours équestre',
        ...(where.length > 0 && { Adresse: where.join(', ') }),
        ...(!hasHours && { Horaires: 'À vérifier : le site n’en donne pas de fiables' }),
        ...(isRepeated && { Date: 'À vérifier : calculée par le site d’après une année passée' }),
      },
      url: event.url,
      officialUrl: event.website ? event.website.replace(/^(?!https?:)/i, 'https://') : null,
    };
  },
});

/** The site announces it in the title: « NO SHOW IN 2027 ». */
const isCalledOff = ({ title }: SiteEvent) => /\bno show\b|cancel|postponed|abandoned/i.test(title);

const isEquestrian = ({ title }: SiteEvent) => /equestrian/i.test(title);

/**
 * The slug without the year and the copy number, which change when the staff edit one edition.
 * A society can hold its fair and a separate equestrian show in the same year.
 */
function keyOf(event: SiteEvent): string {
  return event.slug.replace(/(-20\d\d)?(-\d)*$/, '') + (isEquestrian(event) ? '-equestrian' : '');
}

/**
 * One item per show, from its entries in order of date. One season can have several, when a show is moved:
 * the best is not called off, and was entered by someone. Next year's never replaces this year's.
 */
function nextEdition(entries: SiteEvent[]): SiteEvent {
  const first = entries[0]!;
  const seasonEnd = Date.parse(first.start_date) + SEASON_DAYS * DAY_MS;
  const doubt = (event: SiteEvent) => Number(isCalledOff(event)) * 2 + Number(isMadeByRule(event));
  return entries
    .filter((event) => Date.parse(event.start_date) < seasonEnd)
    .reduce((best, event) => (doubt(event) < doubt(best) ? event : best), first);
}

/** True when nobody entered this date: it comes from a series whose slug names an earlier year, or none. */
function isMadeByRule({ id, slug, start_date }: SiteEvent): boolean {
  const year = slug.match(/-(20\d\d)(-\d)*$/)?.[1] ?? '';
  return id >= FIRST_SERIES_ID && year < start_date.slice(0, 4);
}

/** 8:00 to 17:00 is the site's default. Over several days or a night, they are not opening hours either. */
function datesOf({ start_date, end_date }: SiteEvent) {
  const [startDay = '', startTime = ''] = start_date.slice(0, 16).split(' ');
  const [endDay = '', endTime = ''] = end_date.slice(0, 16).split(' ');
  const hasHours = startDay === endDay && !(startTime === '08:00' && endTime === '17:00');
  const slot = hasHours
    ? { start: `${startDay}T${startTime}`, end: `${endDay}T${endTime}` }
    : { start: startDay, end: endDay };
  return { slot, hasHours };
}

/** Real sentences only: most descriptions are just a form number and links to schedules. */
function summaryOf(description: string): string | null {
  const paragraphs = [...description.matchAll(/<p>(.*?)<\/p>/gs)].map(([, html]) => plainText(html));
  return paragraphs.filter((text) => text && /[.!?]$/.test(text)).join(' ') || null;
}
