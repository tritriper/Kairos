import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { defineSource, plainText } from '../source.ts';

/** The page of one event, as the site gives it. */
export interface EventPage {
  url: string;
  /** Null when the site cannot show it. */
  html: string | null;
}

/** One date of a run or a season, listed under the text. */
interface Session {
  day: string;
  name: string;
  venue: string | null;
}

interface When {
  slots: { start: string; end: string }[];
  /** What is not sure, in French. */
  doubt: string | null;
}

/** What we use of the event that the page describes for search engines. Days are `YYYY-MM-DD`. */
interface EventData {
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  location?: { address?: { streetAddress?: string; addressLocality?: string; postalCode?: string } };
}

const SITE = 'https://www.wellingtonnz.com';
const TERMS = `${SITE}/terms-of-use-and-copyright`;
/** Named by the robots.txt of the site. */
const SITE_MAP = 'https://admin.wellingtonnz.com/sitemap.xml';
/** A page takes two seconds: more would not fit in the time of a test. */
const TEST_PAGES = 10;
/** One page in error must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 5;
const DAY_MS = 86_400_000;
/** Over a longer period, a show is not every day. */
const EVERY_DAY_UP_TO = 7;
/** Venues that the site gives without their town, when it is not Wellington. */
const TOWNS = new Map([['Porirua Park', 'Porirua']]);

const TAGS_BY_CATEGORY = new Map<string, Tag>([
  ['Arts & Theatre', 'theatre'],
  ['Comedy', 'theatre'],
  ['Exhibitions', 'exhibition'],
  ['Festival', 'festival'],
  ['Food & Drink', 'food-drink'],
  ['Kids event', 'family'],
  ['Music', 'concert'],
  ['Sports', 'spectator-sport'],
]);

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November',
  'December',
];

export default defineSource<EventPage>({
  id: 'wellington-events',
  // The terms ask to name it as the source.
  name: 'WellingtonNZ',
  site: `${SITE}/visit/events`,
  gives: 'Les concerts, spectacles, matchs, expos et festivals de Wellington.',
  status: 'automatic',
  terms: [
    {
      quote:
        'The material on this website is copyrighted to WellingtonNZ. You may, however, copy, store or reproduce if ' +
        'you acknowledge the WellingtonNZ web page as the source of that material.',
      url: TERMS,
    },
    { quote: 'By viewing and using the site, we will assume you agree to these Terms of Use.', url: TERMS },
  ],
  everyHours: 24,
  validDays: 7,

  // The list of the site is filled by a script with its own key; the site map gives the same pages.
  async *read({ fetch, limit }) {
    const locations = async (url: string) =>
      [...(await (await fetch(url)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, found]) => plainText(found)!);
    const urls = new Set<string>();
    for (const part of await locations(SITE_MAP)) {
      for (const url of await locations(part)) {
        // One level only: below an event are articles about it.
        if (/\/visit\/events\/[^/]+$/.test(url)) urls.add(url);
      }
    }
    if (urls.size === 0) throw new Error('Plan du site sans événements.');

    let broken = 0;
    for (const url of limit === null ? urls : [...urls].slice(0, Math.min(limit, TEST_PAGES))) {
      let html: string | null = null;
      try {
        html = await (await fetch(url)).text();
      } catch (error) {
        const status = (error as Error).cause;
        // Removed since the site map was made.
        if (status === 404 || status === 410) continue;
        broken += 1;
        if (typeof status !== 'number' || status < 500 || broken > MAX_BROKEN_PAGES) throw error;
      }
      yield { url, html };
    }
  },

  map({ url, html }) {
    if (html === null) throw new Error('la page de l’événement est en erreur');
    const event = embeddedEvent(html);
    const labels = labelsOf(html);
    const categories = textsOf(html, /class="category-tags__tag"[^>]*>([^<]+)</g);
    const badge = textOf(html, 'image-header__badge') ?? '';
    const sessions = sessionsOf(html);
    const days = [...new Set(sessions.map(({ day }) => day))];
    const { slots, doubt }: When = days.length > 0
      ? { slots: days.map((day) => ({ start: day, end: day })), doubt: null }
      : periodOf(event, labels.get('Date') ?? labels.get('Dates') ?? '', categories.includes('Exhibitions'));
    const today = toNzLocal(Date.now()).slice(0, 10);
    const ahead = slots.filter((slot) => slot.end >= today);
    if (ahead.length === 0 || /cancel|postpone/i.test(`${badge} ${event.name}`)) return null;

    const address = plainText(event.location?.address?.streetAddress);
    const name = plainText(event.name) ?? '';
    const audience = labels.get('Age restriction');
    const programme = programmeOf(sessions.filter(({ day }) => day >= today), name);
    return {
      key: url.split('/').at(-1)!,
      type: 'event',
      tags: [...new Set(categories.flatMap((category) => TAGS_BY_CATEGORY.get(category) ?? []))],
      name,
      summary: plainText(event.description),
      place: placeOf(event, venueOf(sessions) ?? labels.get('Venue') ?? labels.get('Location')),
      time: { kind: 'dated', slots: ahead },
      confirmed: doubt === null,
      price: { kind: /\bfree\b/i.test(badge) ? 'free' : 'unknown' },
      details: {
        ...(categories.length > 0 && { Genre: categories.join(', ') }),
        ...(address && { Adresse: address }),
        ...(audience && { Public: audience }),
        ...(doubt && { Date: doubt }),
        ...(programme && { Programme: programme }),
        Horaires: 'À vérifier : le site ne les donne pas',
      },
      url,
      officialUrl: linkOf(html, 'detail__content--link') ?? linkOf(html, 'image-header__cta'),
    };
  },
});

function embeddedEvent(html: string): EventData {
  const json = /<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(html)?.[1];
  const graph: Partial<EventData>[] = json ? (JSON.parse(json)['@graph'] ?? []) : [];
  const event = graph.find((entry) => entry.startDate && entry.endDate);
  if (!event) throw new Error('page sans événement');
  return event as EventData;
}

/** The facts under the title: « Date », « Venue », « Age restriction »… */
function labelsOf(html: string): Map<string, string> {
  const facts = html.matchAll(/class="detail__title"[^>]*>([^<]*)<\/div><p class="detail__content"[^>]*>(.*?)<\/p>/gs);
  return new Map([...facts].map(([, label, value]) => [plainText(label) ?? '', plainText(value) ?? '']));
}

const textsOf = (html: string, pattern: RegExp) =>
  [...html.matchAll(pattern)].map(([, text]) => plainText(text)).filter((text) => text !== null);

/** Text of the first element with this class. */
function textOf(html: string, className: string): string | null {
  const element = new RegExp(`<(\\w+) class="(?:[^"]* )?${className}(?: [^"]*)?"[^>]*>(.*?)</\\1>`, 's').exec(html);
  return plainText(element?.[2]);
}

/** The dates of a run or a season, in order. Empty when the page lists none. */
function sessionsOf(html: string): Session[] {
  const entries = [...html.matchAll(/<article class="entry"[^>]*>(.*?)<\/article>/gs)].map(([, entry = '']) => {
    const infos = /class="entry__infos"[^>]*>(.*?)<\/div>/s.exec(entry)?.[1] ?? '';
    const [when = '', venue] = textsOf(infos, /<span[^>]*>(.*?)<\/span>/gs);
    return { day: dayOf(when), name: textOf(entry, 'entry__title') ?? '', venue: venue || null };
  });
  // The same block can also show things without a date.
  if (entries.every(({ day }) => day === null)) return [];
  const sessions = entries.map(({ day, ...entry }) => {
    if (day === null) throw new Error(`séance sans date : « ${entry.name} »`);
    return { day, ...entry };
  });
  return sessions.toSorted((a, b) => a.day.localeCompare(b.day));
}

/** « 9 January 2027 » as `2027-01-09`, null for anything else. */
function dayOf(text: string): string | null {
  const [, day = '', month = '', year = ''] = /^(\d{1,2}) (\w+) (\d{4})$/.exec(text) ?? [];
  const number = MONTHS.indexOf(month) + 1;
  return number > 0 ? `${year}-${twoDigits(number)}-${day.padStart(2, '0')}` : null;
}

const twoDigits = (number: number) => String(number).padStart(2, '0');

/** The venue of the sessions, when they all have the same. */
function venueOf(sessions: Session[]): string | null {
  const venues = new Set(sessions.map(({ venue }) => venue));
  return venues.size === 1 ? [...venues][0]! : null;
}

/** Who plays when, for a season; where, when it changes. Null when the dates say it all. */
function programmeOf(sessions: Session[], title: string): string | null {
  const isOneVenue = new Set(sessions.map(({ venue }) => venue)).size <= 1;
  if (isOneVenue && sessions.every(({ name }) => name === title)) return null;
  return sessions
    .map(({ day, name, venue }) => {
      const date = day.split('-').toReversed().slice(0, 2).join('/');
      return `${date} ${name}${isOneVenue || !venue ? '' : ` (${venue})`}`;
    })
    .join(' · ');
}

/**
 * For a page without sessions. When the site only knows the month (« February to March 2027 »), its data hold a
 * made-up day: the text shown to visitors is the one to trust.
 */
function periodOf({ startDate, endDate }: EventData, text: string, isExhibition: boolean): When {
  if (/^\d{1,2} /.test(text)) {
    const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
    const isEveryDay = isExhibition || days <= EVERY_DAY_UP_TO;
    const doubt = isEveryDay ? null : 'À vérifier : le site ne donne que la période, pas les jours';
    return { slots: [{ start: startDate, end: endDate }], doubt };
  }
  const [, first, firstYear, last = '', year = ''] =
    /^(?:(\w+)(?: (\d{4}))? (?:to|–|-) )?(\w+) (\d{4})$/.exec(text) ?? [];
  const [from, to] = [first ?? last, last].map((month) => MONTHS.indexOf(month) + 1) as [number, number];
  if (!from || !to) throw new Error(`date illisible : « ${text} »`);
  const lastDay = new Date(Date.UTC(Number(year), to, 0)).toISOString().slice(0, 10);
  return {
    slots: [{ start: `${firstYear ?? year}-${twoDigits(from)}-01`, end: lastDay }],
    doubt: 'À vérifier : le site ne donne que le mois',
  };
}

function placeOf(event: EventData, venue: string | undefined): Draft['place'] {
  const { addressLocality, postalCode } = event.location?.address ?? {};
  // The town and the postcode are swapped for some venues.
  const town =
    TOWNS.get(venue ?? '') ?? [addressLocality, postalCode].find((part) => part && !/^\d+$/.test(part)) ?? 'Wellington';
  // Somewhere in the region is not in the city: the server refuses it.
  if (!venue || /\bregion$/i.test(venue)) return { name: venue ?? town, near: venue ?? town, region: 'Wellington' };
  const name = venue.includes(town) ? venue : `${venue}, ${town}`;
  return { name, near: `${venue}, ${town}`, region: 'Wellington' };
}

function linkOf(html: string, className: string): string | null {
  const link = [...html.matchAll(/<a href="([^"]+)"[^>]*class="([^"]*)"/g)].find(([, , names]) =>
    names!.split(' ').includes(className));
  const url = URL.parse(plainText(link?.[1]) ?? '');
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}
