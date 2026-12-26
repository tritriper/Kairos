import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import { simplify } from '../../shared/place-name.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { hoursInText, type Hours } from '../hours.ts';
import { priceInText } from '../price.ts';
import { defineSource, plainText, webAddress } from '../source.ts';
import { findInPage } from './page-data.ts';

/** What we keep of an event. Its page also has names, e-mails and phones: never copy them. */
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
  /** Null when the page does not hold its event. */
  event: WanakaEvent | null;
}

type Slot = { start: string; end: string | null };

const SITE = 'https://wanaka.co.nz';
/** One page every 10 s: more would not fit in the time of a test. */
const TEST_PAGES = 3;
/** Next days kept for something that repeats. The following ones come with the next reads. */
const MAX_SLOTS = 100;
const DAY_MS = 86_400_000;

/** The other villages of the area, when the organiser names one instead of filling in the town. */
const VILLAGE = /\b(Lake H[āa]wea|H[āa]wea Flat|Cardrona|Luggate|Albert Town|Makarora)\b(?! Valley Road)/i;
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
    for (const url of limit === null ? urls : urls.slice(0, Math.min(limit, TEST_PAGES))) {
      const html = await fetch(url).then(
        (response) => response.text(),
        (error: Error) => {
          // Removed since the site map was made.
          if (error.cause === 404 || error.cause === 410) return null;
          throw error;
        },
      );
      if (html !== null) pages.push({ url, event: eventIn(html, url) });
    }
    yield* withoutCopies(pages);
  },

  map({ url, event }) {
    if (!event) throw new Error('page sans événement');
    const name = plainText(event.title) ?? '';
    const isOff = /^(cancelled|postponed)$/i.test(field(event, 'Event Status') ?? '');
    if (isOff || /\b(cancelled|postponed)\b/i.test(name)) return null;
    const today = toNzLocal(Date.now()).slice(0, 10);
    const days = event.dates.map(({ eventDate }) => toNzLocal(eventDate).slice(0, 10)).filter((day) => day >= today);
    if (days.length === 0) return null;

    const text = plainText(event.description);
    const categories = (event.categories ?? []).map(({ catName }) => catName);
    if (/^volunteer\b/i.test(name)) categories.push('Volunteer');
    const isRace = !categories.includes('Volunteer') && RACE.test(`${name} ${text}`);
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
      price: priceInText(admission ?? `${field(event, 'Min Price')} ${field(event, 'Max Price')}`),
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

function eventIn(html: string, url: string): WanakaEvent | null {
  const id = /\/(\d+)\/$/.exec(url)?.[1];
  const found = findInPage(html, (item) => item.recId === id && 'dates' in item) as WanakaEvent | null;
  if (!found?.dates) return null;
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
  const copyKey = ({ url, event }: EventPage) => (event ? `${event.title} ${event.dates[0]?.eventDate}` : url);
  const byAge = pages.toSorted((a, b) => Number(a.event?.recId ?? 0) - Number(b.event?.recId ?? 0));
  return [...new Map(byAge.map((page) => [copyKey(page), page])).values()];
}

function slotOn(day: string, hours: Hours | null): Slot {
  if (!hours) return { start: day, end: day };
  const { from, to } = hours;
  const lastDay = to && to < from ? new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10) : day;
  return { start: `${day}T${from}`, end: to && `${lastDay}T${to}` };
}

const RACE = /\b(marathon|triathlon|ultra run|trail running event)\b/i;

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
  const town = plainText(event.city) ?? VILLAGE.exec(venue ?? '')?.[1] ?? 'Wānaka';
  const shown = simplify(town) === 'wanaka' ? 'Wānaka' : town;
  const near = { near: town, region: 'Otago' };
  const { latitude, longitude } = event;
  const position = latitude && longitude ? { lat: latitude, lon: longitude } : {};
  if (!venue) return { name: shown, ...near, ...position };
  return { name: simplify(venue).includes(simplify(town)) ? venue : `${venue}, ${shown}`, ...near, ...position };
}
