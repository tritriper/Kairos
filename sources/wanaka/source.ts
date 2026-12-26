import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import { simplify } from '../../shared/place-name.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { hoursInText, type Hours } from '../hours.ts';
import { priceInText } from '../price.ts';
import { defineSource, plainText, webAddress } from '../source.ts';
import { findInPage } from './page-data.ts';

/** What we keep of an event. Its page also has fields for names, e-mails and phones: never copy them. */
interface WanakaEvent {
  recId: string;
  title: string;
  description?: string;
  categories?: { catName: string }[];
  /** Last second of each day it happens, already worked out by the site for anything that repeats. */
  dates: { eventDate: string }[];
  /** Free text: « 6pm - 10pm », « Tuesday & Wednesday ». */
  times?: string;
  admission?: string;
  location?: string;
  address1?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  linkUrl?: string;
  udfs?: { name: string; value_string?: string }[];
}

interface EventPage {
  url: string;
  /** Or why the page could not be read. */
  event: WanakaEvent | string;
}

type Slot = { start: string; end: string | null };

const SITE = 'https://wanaka.co.nz';
/** One page every 10 s: more would not fit in the time of a test. */
const TEST_PAGES = 3;
/** One page in error must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 3;
/** Next days kept for something that repeats. The following ones come with the next reads. */
const MAX_SLOTS = 100;
const DAY_MS = 86_400_000;

/** The other villages of the area, when the organiser names one instead of filling in the town. */
const VILLAGE = /\b((?:Lake )?H[āa]wea(?: Flat)?|Cardrona|Luggate|Albert Town|Makarora)\b(?! Valley Road)/i;
const TAGS_BY_CATEGORY = new Map<string, Tag>([
  ['Community', 'community'],
  ['Volunteer', 'community'],
  ['Family Friendly', 'family'],
  ['Food & Drink', 'food-drink'],
  ['Music', 'concert'],
  ['Comedy', 'theatre'],
]);

export default defineSource<EventPage>({
  id: 'wanaka',
  name: 'Lake Wānaka Tourism',
  site: `${SITE}/events/`,
  gives: 'Les événements de Wānaka et de ses environs : courses, concerts, marchés, expos, bénévolat dans la nature.',
  status: 'automatic',
  // The page « Terms & Conditions » of the site only introduces the tourism office.
  terms: [],
  everyHours: 24,
  // Asked by the site's robots.txt.
  pauseMs: 10_000,
  validDays: 7,

  async *read({ fetch, limit }) {
    const siteMap = await (await fetch(`${SITE}/sitemap.xml`)).text();
    const urls = [...siteMap.matchAll(/<loc>([^<]+\/event\/[^<]+\/\d+\/)<\/loc>/g)].map((m) => plainText(m[1])!);
    if (urls.length === 0) throw new Error('Plan du site sans événements.');
    const pages: EventPage[] = [];
    let broken = 0;
    for (const url of limit === null ? urls : urls.slice(0, Math.min(limit, TEST_PAGES))) {
      try {
        pages.push({ url, event: eventIn(await (await fetch(url)).text(), url) });
      } catch (error) {
        const status = (error as Error).cause;
        // Removed since the site map was made.
        if (status === 404 || status === 410) continue;
        broken += 1;
        if (typeof status !== 'number' || status < 500 || broken > MAX_BROKEN_PAGES) throw error;
        pages.push({ url, event: 'la page de l’événement est en erreur' });
      }
    }
    yield* withoutCopies(pages);
  },

  map({ url, event }) {
    if (typeof event === 'string') throw new Error(event);
    const name = plainText(event.title) ?? '';
    const isOff = /^(cancelled|postponed)$/i.test(field(event, 'Event Status') ?? '');
    if (isOff || /\b(cancelled|postponed)\b/i.test(name)) return null;
    const today = toNzLocal(Date.now()).slice(0, 10);
    const days = event.dates.map(({ eventDate }) => toNzLocal(eventDate).slice(0, 10)).filter((day) => day >= today);
    if (days.length === 0) return null;

    const text = plainText(event.description);
    const categories = (event.categories ?? []).map(({ catName }) => catName);
    if (/^volunteer\b/i.test(name)) categories.push('Volunteer');
    const isRace = isRaceIn(name, text ?? '', categories);
    const times = plainText(event.times);
    const hours = hoursInText(times);
    // « 12:00pm - 12:00pm » is a form left as it was.
    const isBlank = !times || (hours !== null && hours.from === hours.to);
    const admission = plainText(event.admission) ?? field(event, 'Price Info');
    const minAge = Number(field(event, 'Min Age'));
    return {
      key: event.recId,
      type: isRace ? 'race' : /\bmarkets?( \d{4})?$/i.test(name) ? 'market' : 'event',
      tags: tagsOf(name, text ?? '', categories, isRace),
      name,
      summary: text,
      place: placeOf(event),
      time: { kind: 'dated', slots: days.slice(0, MAX_SLOTS).map((day) => slotOn(day, isBlank ? null : hours)) },
      price: priceOf(event, admission),
      details: {
        Horaires: isBlank ? 'À vérifier : le site ne les donne pas' : times,
        ...(admission && { Tarif: admission }),
        ...(minAge > 0 && { 'Âge minimum': `${minAge} ans` }),
      },
      url,
      officialUrl: webAddress(event.linkUrl) ?? webAddress(field(event, 'Booking URL')),
    };
  },
});

function eventIn(html: string, url: string): WanakaEvent | string {
  const id = /\/(\d+)\/$/.exec(url)?.[1];
  let found: WanakaEvent | null = null;
  try {
    found = findInPage(html, (item) => item.recId === id && 'dates' in item) as WanakaEvent | null;
  } catch {
    // Data cut short or in another format: this page only is refused.
  }
  if (!found?.dates) return 'page sans événement';
  const {
    recId, title, description, categories, dates, times, admission, location, address1, city, latitude, longitude,
    linkUrl, udfs,
  } = found;
  return {
    recId, title, description, categories, dates, times, admission, location, address1, city, latitude, longitude,
    linkUrl, udfs: udfs?.filter(({ name }) => FIELDS.has(name)),
  };
}

/** Fields that an organiser may fill in. The others hold images and contacts. */
const FIELDS = new Set(['Event Status', 'Price Info', 'Min Price', 'Max Price', 'Min Age', 'Booking URL']);
const field = (event: WanakaEvent, name: string) =>
  plainText(event.udfs?.find((udf) => udf.name === name)?.value_string);

/** An event is sometimes entered twice, some months apart: the last one says more. */
function withoutCopies(pages: EventPage[]): EventPage[] {
  const copyKey = ({ url, event }: EventPage) => 
    typeof event === 'string' ? url : `${event.title} ${event.dates[0]?.eventDate}`;
  const age = ({ event }: EventPage) => (typeof event === 'string' ? 0 : Number(event.recId));
  const byAge = pages.toSorted((a, b) => age(a) - age(b));
  return [...new Map(byAge.map((page) => [copyKey(page), page])).values()];
}

function slotOn(day: string, hours: Hours | null): Slot {
  if (!hours) return { start: day, end: day };
  const { from, to } = hours;
  const lastDay = to && to < from ? new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10) : day;
  return { start: `${day}T${from}`, end: to && `${lastDay}T${to}` };
}

function priceOf(event: WanakaEvent, admission: string | null): Draft['price'] {
  const price = priceInText(admission);
  // The text may only say what is included.
  if (price.kind !== 'unknown') return price;
  return priceInText(`${field(event, 'Min Price')} ${field(event, 'Max Price')}`);
}

/** Few races have the category « Sporting »: the others must give a distance or call themselves a running event. */
function isRaceIn(name: string, text: string, categories: string[]): boolean {
  if (categories.includes('Volunteer')) return false;
  const isNamed = /\b(marathon|triathlon|ultra run|trail running event)\b/i.test(`${name} ${text}`);
  return isNamed && (categories.includes('Sporting') || /\b\d+\s?km\b/i.test(text));
}

function tagsOf(name: string, text: string, categories: string[], isRace: boolean): Tag[] {
  const tags = categories.flatMap((category) => TAGS_BY_CATEGORY.get(category) ?? []);
  if (/\bmusic festivals?\b/i.test(text)) tags.push('festival', 'concert');
  if (/\bfestival\b/i.test(name)) tags.push('festival');
  if (/\bexhibition\b/i.test(name)) tags.push('exhibition');
  if (/\brodeo\b/i.test(name)) tags.push('spectator-sport');
  if (isRace) tags.push('official-race', ...(/\btrail (marathon|run)/i.test(text) ? ['trail' as const] : []));
  return [...new Set(tags)];
}

function placeOf(event: WanakaEvent): Draft['place'] {
  const venue = plainText(event.location) ?? plainText(event.address1);
  const named = plainText(event.city) ?? VILLAGE.exec(venue ?? '')?.[1] ?? 'Wānaka';
  const town = simplify(named) === 'hawea' ? 'Lake Hāwea' : named;
  const shown = simplify(town) === 'wanaka' ? 'Wānaka' : town;
  const near = { near: town, region: 'Otago' };
  const { latitude, longitude } = event;
  const position = latitude && longitude ? { lat: latitude, lon: longitude } : {};
  if (!venue) return { name: shown, ...near, ...position };
  return { name: simplify(venue).includes(simplify(town)) ? venue : `${venue}, ${shown}`, ...near, ...position };
}
