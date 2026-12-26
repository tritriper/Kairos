import { toNzLocal } from '../../shared/nz-time.ts';
import { defineSource, plainText } from '../source.ts';

/** An event as the site gives it: only what we use. The full answer also names private people. */
export interface SiteEvent {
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

export interface Show {
  event: SiteEvent;
  /** The site repeated last year's entry by a rule: nobody has entered this date yet. */
  isRepeated: boolean;
}

const EVENTS = 'https://www.ras.org.nz/wp-json/tribe/events/v1/events';
const PAGE_SIZE = 50;
const DAY_MS = 86_400_000;
/** Enough to see last year's edition of any show still to come. */
const DAYS_BACK = 380;
const DAYS_AHEAD = 365;

/** Towns of the calendar that have namesakes, and where their show is. */
const REGIONS = new Map([['Mayfield', 'Canterbury'], ['Richmond', 'Nelson'], ['Waverley', 'Taranaki']]);

const dayFromNow = (days: number) => toNzLocal(Date.now() + days * DAY_MS).slice(0, 10);

export default defineSource<Show>({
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
    const editions = new Map<string, SiteEvent[]>();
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
      for (const { slug, title, description, url, website, start_date, end_date, venue } of answer.events) {
        const event = { slug, title, description, url, website, start_date, end_date, venue };
        editions.set(slug, [...(editions.get(slug) ?? []), event]);
      }
    }
    // One item per show: its next edition. The following one is a year away and only a rule of the calendar.
    const today = dayFromNow(0);
    for (const events of editions.values()) {
      events.sort((a, b) => a.start_date.localeCompare(b.start_date));
      const next = events.findIndex((event) => event.end_date.slice(0, 10) >= today);
      if (next >= 0) yield { event: events[next]!, isRepeated: next > 0 };
    }
  },

  map({ event, isRepeated }) {
    const title = plainText(event.title) ?? '';
    // The site announces it in the title: « NO SHOW IN 2027 ».
    if (/\bno show\b|cancel|postponed|abandoned/i.test(title)) return null;

    const isFair = /agricultur|pastoral|A&P/i.test(title) && !/equestrian/i.test(title);
    const { venue, address, city } = Array.isArray(event.venue) ? {} : event.venue;
    const town = plainText(city);
    const region = REGIONS.get(town ?? '');
    const where = [plainText(venue), plainText(address)].filter((part) => part && part !== town);
    const { slot, hasHours } = datesOf(event);
    return {
      key: event.slug,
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
        ...(isRepeated && { Date: 'À vérifier : reportée automatiquement de l’an dernier par le site' }),
      },
      url: event.url,
      officialUrl: event.website ? event.website.replace(/^(?!https?:)/i, 'https://') : null,
    };
  },
});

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
