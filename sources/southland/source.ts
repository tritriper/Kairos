import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { defineSource, plainText } from '../source.ts';
import { readTime } from './time.ts';

/** The page of one event, as the site gives it. */
export interface EventPage {
  url: string;
  html: string;
  /** The same position is given to an event without a venue: it is a default of the site. */
  isDefaultPosition: boolean;
}

/** What we use of the event embedded in its page. The rest holds names, e-mails and phones: leave it there. */
interface EventData {
  recid: string;
  title: string;
  description?: string;
  categories: { catName: string }[];
  latitude?: number;
  longitude?: number;
  city?: string;
  /** Venue, or the town again when the organiser did not choose one. */
  location?: string;
  times?: string;
  recurrence?: string;
  /** 0 for a single event, 99 for days picked one by one. */
  recurType: number;
  admission?: string;
  linkUrl?: string;
  past?: boolean;
  expired?: boolean;
  udfs?: { name: string; value_string: string }[];
}

const SITE = 'https://southlandnz.com';
const TERMS = `${SITE}/privacy-policy/listing-terms-and-conditions/`;
/** One page every 2 s: more would not fit in the time of a test. */
const TEST_PAGES = 10;

const TRAINING = 'Business Development, Networking & Training';
const TAGS_BY_CATEGORY: Record<string, Tag> = {
  'Family Friendly': 'family',
  'Food & Drink': 'food-drink',
  'Community Meet-ups, Workshops & Classes': 'community',
  Heritage: 'heritage',
};
const MARKET_CATEGORIES = new Set([
  'Markets', 'Family Friendly', 'Food & Drink', 'Community Meet-ups, Workshops & Classes',
]);

export default defineSource<EventPage>({
  id: 'southland',
  name: 'Southland NZ',
  site: `${SITE}/events/`,
  gives: 'Les événements du Southland : Invercargill, Gore, Te Anau, les Catlins, Stewart Island.',
  status: 'automatic',
  terms: [
    {
      quote:
        'By providing Listing information to Great South, the operator agrees to any such information being shared ' +
        'with third party websites and any other digital media or applications for publication.',
      url: TERMS,
    },
    {
      quote:
        'Great South takes no responsibility for the accuracy of information that is provided by operators including ' +
        'as to the timing of events.',
      url: TERMS,
    },
  ],
  everyHours: 24,
  // Asked by the site's robots.txt.
  pauseMs: 2000,
  validDays: 7,

  // The RSS feed stops at 30 events and has no position; the site map lists them all.
  async *read({ fetch, limit }) {
    const siteMap = await (await fetch(`${SITE}/sitemap.xml`)).text();
    const urls = [...siteMap.matchAll(/<loc>([^<]+\/event\/[^<]+\/\d+\/)<\/loc>/g)].map((m) => plainText(m[1])!);
    if (urls.length === 0) throw new Error('Plan du site sans événements.');
    const pages: { url: string; html: string }[] = [];
    for (const url of limit === null ? urls : urls.slice(0, Math.min(limit, TEST_PAGES))) {
      const html = await fetch(url).then(
        (response) => response.text(),
        (error: Error) => {
          // Removed since the site map was made.
          if (error.cause === 404 || error.cause === 410) return null;
          throw error;
        },
      );
      if (html !== null) pages.push({ url, html });
    }
    const defaults = new Set(pages.map(({ html }) => positionWithoutVenue(html)));
    for (const page of pages) yield { ...page, isDefaultPosition: defaults.has(positionOf(page.html)) };
  },

  map({ url, html, isDefaultPosition }) {
    const event = embeddedEvent(html);
    const categories = event.categories.map((c) => c.catName);
    const isTraining = categories.length > 0 && categories.every((name) => name === TRAINING);
    if (event.past || event.expired || isTraining) return null;

    const name = plainText(event.title) ?? '';
    const times = plainText(event.times);
    const admission = plainText(event.admission);
    const frequency = plainText(event.recurrence);
    const custom = (label: string) => event.udfs?.find((field) => field.name === label)?.value_string;

    const details: Record<string, string> = {};
    const add = (label: string, value: string | null | undefined) => {
      if (value) details[label] = value;
    };
    add('Horaires', times);
    add('Fréquence', frequency);
    add('Tarif', admission);
    add('Public', custom('Audience'));

    const isMarket = categories.includes('Markets') && categories.every((c) => MARKET_CATEGORIES.has(c));
    return {
      key: event.recid,
      type: isMarket ? 'market' : 'event',
      tags: tagsOf(categories, name),
      name,
      summary: plainText(event.description),
      place: placeOf(event, isDefaultPosition),
      ...readTime({ ...datesOf(html), times, frequency, isSingle: event.recurType === 0 }),
      price: priceOf(admission, custom('Ticketing') === 'Free'),
      details,
      url,
      officialUrl: webAddress(event.linkUrl),
    };
  },
});

/** The page carries its event as a JSON object in a script. */
function embeddedEvent(html: string): EventData {
  // Not `.`: the texts may hold line separators that it does not match.
  const json = /var data = (\{[^\r\n]*\});[\r\n]/.exec(html)?.[1];
  if (!json) throw new Error('page sans événement');
  return JSON.parse(json);
}

/** First and last day, from the data meant for search engines, and the next day from the page itself. */
function datesOf(html: string) {
  const day = (label: string) => new RegExp(`"${label}"\\s*:\\s*"(\\d{4}-\\d\\d-\\d\\d)`).exec(html)?.[1] ?? null;
  const start = day('startDate');
  if (!start) throw new Error('page sans date');
  const next = /var startDate = "(\d{1,2} \w{3} \d{4})"/.exec(html)?.[1];
  return {
    start,
    end: day('endDate'),
    next: next ? new Date(`${next} UTC`).toISOString().slice(0, 10) : start,
  };
}

/** The venue, or null when the organiser did not choose one. */
function venueOf({ location, city }: EventData): string | null {
  const venue = plainText(location);
  // Often « Invercargill » for an event elsewhere: the address of the organiser.
  const isTown = [townOf(city), 'Invercargill'].some((name) => withoutMacrons(name) === withoutMacrons(venue ?? ''));
  return isTown ? null : venue;
}

// « Aparima/Riverton »: either name will do.
const townOf = (city: string | undefined) => plainText(city)?.split('/')[0]?.trim() ?? '';

/** Null for a page that `map` will refuse. */
function positionOf(html: string): string | null {
  const [, lat, lon] = /"latitude":(-?[\d.]+),"longitude":(-?[\d.]+)/.exec(html) ?? [];
  // To 10 m: the site rounds the same position in several ways.
  return lat && lon ? `${Number(lat).toFixed(4)} ${Number(lon).toFixed(4)}` : null;
}

function positionWithoutVenue(html: string): string | null {
  try {
    return venueOf(embeddedEvent(html)) ? null : positionOf(html);
  } catch {
    return null;
  }
}

/**
 * The position is often wrong: centre of the country or of the town, address of another event. It is kept only with a
 * real venue, and the server checks that it is near the town.
 */
function placeOf(event: EventData, isDefaultPosition: boolean): Draft['place'] {
  const { city, latitude, longitude } = event;
  const town = townOf(city);
  const venue = venueOf(event);
  const near = { near: town, region: 'Southland' };
  if (!venue) return { name: town, ...near };
  const name = venue.includes(town) ? venue : `${venue}, ${town}`;
  const isKept = latitude && longitude && !isDefaultPosition;
  return isKept ? { name, ...near, lat: latitude, lon: longitude } : { name, ...near };
}

const withoutMacrons = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '');

function tagsOf(categories: string[], name: string): Tag[] {
  const tags = categories.flatMap((category) => TAGS_BY_CATEGORY[category] ?? []);
  if (/\bfestival\b/i.test(name)) tags.push('festival');
  else if (categories.includes('Music, Festivals & Gigs')) tags.push('concert');
  return tags;
}

/**
 * The amounts win over the « Free » box, which some organisers tick for a paid event. In a sentence, « free » may be
 * for children only: it counts when it is alone.
 */
function priceOf(admission: string | null, isMarkedFree: boolean): Draft['price'] {
  const amounts = [...(admission ?? '').matchAll(/\$\s?([\d,]+(?:\.\d+)?)(?:[-–]([\d,]+(?:\.\d+)?))?/g)]
    .map(([, from, to]) => [from, to].map((amount) => Number(amount?.replaceAll(',', '') ?? 0)))
    // « $50-2 adults » is no range.
    .flatMap(([from = 0, to = 0]) => (to > from ? [from, to] : [from]))
    .filter((amount) => amount > 0);
  if (amounts.length > 0) return { kind: 'paid', min: Math.min(...amounts), max: Math.max(...amounts) };
  const isFree = isMarkedFree || /^(free|complimentary)( entry| admission)?$/i.test(admission ?? '');
  return { kind: isFree ? 'free' : 'unknown' };
}

function webAddress(link: string | undefined): string | null {
  const url = URL.parse(link ?? '');
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}
