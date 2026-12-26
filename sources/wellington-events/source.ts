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
/** Over a longer period, shows and matches are not every day, and the site does not say which days. */
const EVERY_DAY_UP_TO = 7;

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
    const categories = [...html.matchAll(/class="category-tags__tag"[^>]*>([^<]+)</g)].map(([, name]) => plainText(name)!);
    const when = datesOf(event, labels.get('Date') ?? labels.get('Dates') ?? '', categories.includes('Exhibitions'));
    if (when.slot.end < toNzLocal(Date.now()).slice(0, 10)) return null;

    const address = plainText(event.location?.address?.streetAddress);
    const audience = labels.get('Age restriction');
    return {
      key: url.split('/').at(-1)!,
      type: 'event',
      tags: [...new Set(categories.flatMap((category) => TAGS_BY_CATEGORY.get(category) ?? []))],
      name: plainText(event.name) ?? '',
      summary: plainText(event.description),
      place: placeOf(event, labels.get('Venue') ?? labels.get('Location')),
      time: { kind: 'dated', slots: [when.slot] },
      confirmed: when.doubt === null,
      details: {
        ...(categories.length > 0 && { Genre: categories.join(', ') }),
        ...(address && { Adresse: address }),
        ...(audience && { Public: audience }),
        ...(when.doubt && { Date: when.doubt }),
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

/**
 * When the site only knows the month (« February to March 2027 »), its data hold a made-up day: the text shown to
 * visitors is the one to trust.
 */
function datesOf({ startDate, endDate }: EventData, text: string, isExhibition: boolean) {
  if (/^\d/.test(text)) {
    const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
    const isEveryDay = isExhibition || days <= EVERY_DAY_UP_TO;
    const doubt = isEveryDay ? null : 'À vérifier : le site ne donne que la période, pas les jours';
    return { slot: { start: startDate, end: endDate }, doubt };
  }
  const [, first = '', last = first, year = ''] = /^(\w+)(?: (?:to|–|-) (\w+))? (\d{4})$/.exec(text) ?? [];
  const [from, to] = [first, last].map((month) => MONTHS.indexOf(month) + 1) as [number, number];
  if (!from || !to) throw new Error(`date illisible : « ${text} »`);
  const lastDay = new Date(Date.UTC(Number(year), to, 0)).toISOString().slice(0, 10);
  return {
    slot: { start: `${year}-${String(from).padStart(2, '0')}-01`, end: lastDay },
    doubt: 'À vérifier : le site ne donne que le mois',
  };
}

function placeOf(event: EventData, venue: string | undefined): Draft['place'] {
  const { addressLocality, postalCode } = event.location?.address ?? {};
  // The town and the postcode are swapped for some venues.
  const town = [addressLocality, postalCode].find((part) => part && !/^\d+$/.test(part)) ?? 'Wellington';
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
