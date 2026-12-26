import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { priceInText } from '../price.ts';
import { defineSource, plainText } from '../source.ts';

/** Days are `YYYY-MM-DD`, times `HH:MM:SS`, in New Zealand. */
interface Occurrence {
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
}

/** What we ask about an event. The site also has names, e-mails and phones: never ask for them. */
interface CentralOtagoEvent {
  id: string;
  name: string;
  urlSlug: string;
  venue: string | null;
  /** Address, or a venue, or the town again. */
  street: string | null;
  cityName: string | null;
  latitude: number | null;
  longitude: number | null;
  /** 0 when the organiser left it empty. */
  minPrice: number | null;
  maxPrice: number | null;
  priceInfo: string | null;
  website: string | null;
  bookingURL: string | null;
  summary: string | null;
  description: string | null;
  categories: { title: string }[];
  occurrenceDates: Occurrence[];
}

type Slot = { start: string; end: string | null };

const SITE = 'https://www.centralotagonz.com';
/** Where the pages of the site get their events. */
const API = 'https://dottie.centralotagonz.com/graphql';
const TERMS = `${SITE}/terms-and-conditions/`;
const PAGE_SIZE = 100;
const FIELDS = `id name urlSlug street cityName latitude longitude minPrice maxPrice priceInfo website bookingURL
  summary description categories { title }
  ... on Event { venue occurrenceDates { startDate endDate startTime endTime } }`;

const DAY_MS = 86_400_000;
/** Over a longer period, only an exhibition is open every day. */
const EVERY_DAY_UP_TO = 7;

const SPORTS = 'Sports & Outdoor Events';
/** The events centre of Cromwell, which the site files as a category. */
const EVENTS_CENTRE = 'Te Puna Mahara';
const TAGS_BY_CATEGORY = new Map<string, Tag>([
  ['Community Events', 'community'],
  ['Food & Wine', 'food-drink'],
  ['Music & Concerts', 'concert'],
]);

export default defineSource<CentralOtagoEvent>({
  id: 'central-otago',
  // The terms ask to name the source and who holds the copyright.
  name: '© Central Otago District Council',
  site: `${SITE}/experience/events/`,
  gives: 'Les marchés, fêtes, courses, concerts et expos du Central Otago : Cromwell, Alexandra, Clyde, le Maniototo.',
  status: 'automatic',
  terms: [
    {
      quote:
        'Website visitors may reproduce, store, and use the content of this website for personal, informational, and ' +
        'non-commercial purposes only.',
      url: TERMS,
    },
    {
      quote:
        'Any material used from this website must have the source and copyright status of the material acknowledged.',
      url: TERMS,
    },
  ],
  everyHours: 24,
  validDays: 7,

  async *read({ fetch, limit }) {
    const size = Math.min(limit ?? PAGE_SIZE, PAGE_SIZE);
    for (let offset = 0, hasMore = true; hasMore; ) {
      const url = new URL(API);
      url.searchParams.set(
        'query',
        `{ paginatedListings(listingType: "Event", limit: ${size}, offset: ${offset}) {
          pageInfo { hasNextPage } nodes { ${FIELDS} } } }`,
      );
      const { data, errors } = await (await fetch(url)).json();
      // GraphQL answers 200 even when it fails.
      const list = data?.paginatedListings;
      if (errors?.length || !list) throw new Error(`Réponse sans événements : ${errors?.[0]?.message ?? 'vide'}`);
      if (list.nodes.length === 0) throw new Error('Liste d’événements vide.');
      yield* list.nodes;
      offset += list.nodes.length;
      hasMore = limit === null && list.pageInfo.hasNextPage;
    }
  },

  map(event) {
    const name = plainText(event.name) ?? '';
    // Training is for businesses, not for a visitor.
    if (/\b(cancelled|postponed|(business|marketing)\b.*\btraining)\b/i.test(name)) return null;
    const today = toNzLocal(Date.now()).slice(0, 10);
    const ahead = event.occurrenceDates.filter((date) => lastDayOf(date) >= today);
    if (ahead.length === 0) return null;

    const text = plainText(`${event.summary ?? ''} ${event.description ?? ''}`);
    const categories = event.categories.map(({ title }) => title);
    const isExhibition = /\bexhibition\b/i.test(`${name} ${plainText(event.summary)}`);
    const isFilm = /\bfilms?\b/i.test(name);
    const isRace =
      !isFilm && categories.includes(SPORTS) && /\b(marathon|ultra|fun run|run or ride)\b/i.test(`${name} ${text}`);
    const isVague = !isExhibition && ahead.some((date) => daysOf(date) > EVERY_DAY_UP_TO);
    const venue = venueOf(event, categories);
    const street = plainText(event.street);
    const priceInfo = plainText(event.priceInfo);
    return {
      key: event.id,
      type: isRace ? 'race' : /\bmarkets?( \d{4})?$/i.test(name) ? 'market' : 'event',
      tags: tagsOf(name, text ?? '', categories, { isExhibition, isFilm, isRace }),
      name,
      summary: text,
      place: placeOf(event, venue),
      // The same date is sometimes entered several times.
      time: { kind: 'dated', slots: [...new Map(ahead.map(slotOf).map((s) => [`${s.start} ${s.end}`, s])).values()] },
      confirmed: !isVague,
      price: priceOf(event, priceInfo),
      details: {
        ...(isVague && { Date: 'À vérifier : le site ne donne que la période, pas les jours' }),
        ...hoursOf(ahead),
        ...(priceInfo && { Tarif: priceInfo }),
        ...(street && street !== venue && /\d/.test(street) && { Adresse: street }),
      },
      url: `${SITE}/explore/listing/${event.urlSlug}/`,
      officialUrl: webAddress(event.website) ?? webAddress(event.bookingURL),
    };
  },
});

const lastDayOf = ({ startDate, endDate }: Occurrence) => endDate ?? startDate;

const daysOf = (date: Occurrence) => (Date.parse(lastDayOf(date)) - Date.parse(date.startDate)) / DAY_MS + 1;

/** From one evening to the next morning. */
const isOneNight = (date: Occurrence) =>
  daysOf(date) === 2 && !!date.startTime && !!date.endTime && date.endTime < date.startTime;

function slotOf(date: Occurrence): Slot {
  const { startDate, startTime, endTime } = date;
  const last = lastDayOf(date);
  // Over several days, the times are those of opening and closing, not one long session.
  if (!startTime || (last !== startDate && !isOneNight(date))) return { start: startDate, end: last };
  const start = `${startDate}T${startTime.slice(0, 5)}`;
  const end = endTime && `${last}T${endTime.slice(0, 5)}`;
  return { start, end: end && end > start ? end : null };
}

/** What the slots do not say: the times of an event over several days, or that there are none. */
function hoursOf(dates: Occurrence[]): Record<string, string> {
  if (dates.every(({ startTime }) => !startTime)) return { Horaires: 'À vérifier : le site ne les donne pas' };
  const hours = dates
    .filter((date) => date.startTime && slotOf(date).start === date.startDate)
    .map(({ startTime, endTime }) => [startTime, endTime].map((time) => time?.slice(0, 5)).filter(Boolean).join(' – '));
  return hours.length > 0 ? { Horaires: [...new Set(hours)].join(', ') } : {};
}

interface Nature {
  isExhibition: boolean;
  isFilm: boolean;
  isRace: boolean;
}

function tagsOf(name: string, text: string, categories: string[], { isExhibition, isFilm, isRace }: Nature): Tag[] {
  const tags = categories.flatMap((category) => TAGS_BY_CATEGORY.get(category) ?? []);
  if (isExhibition) tags.push('exhibition');
  if (/\b(comedy|theatre)\b/i.test(text)) tags.push('theatre');
  if (/\bfestival\b/i.test(name)) tags.push('festival');
  if (isFilm) tags.push('film');
  if (isRace) tags.push('official-race', ...(/\b(trail|mountain)\b/i.test(text) ? ['trail' as const] : []));
  else if (categories.includes(SPORTS) && !isFilm) tags.push('spectator-sport');
  return [...new Set(tags)].filter((tag) => !(isFilm && tag === 'concert'));
}

/** Part of an address wider than a town: « Otago 9310 ». */
const isWider = (part: string) => /^(new zealand|nz|(central )?otago)?( \d{4})?$/i.test(part);

/** The end of the address when the town has no field of its own: « 36 Invented Terrace, Cromwell, New Zealand ». */
function townOf({ cityName, street }: CentralOtagoEvent): string | null {
  const [, ...afterVenue] = (street ?? '').split(',').map((part) => part.trim());
  return plainText(cityName) ?? afterVenue.findLast((part) => !isWider(part)) ?? null;
}

/** Null when the organiser only gave the town. */
function venueOf(event: CentralOtagoEvent, categories: string[]): string | null {
  const centre = categories.includes(EVENTS_CENTRE) ? EVENTS_CENTRE : null;
  const isVenue = (name: string | null) => !!name && name !== townOf(event) && !/^in and around$/i.test(name);
  return [plainText(event.venue), centre, plainText(event.street)].find(isVenue) ?? null;
}

function placeOf(event: CentralOtagoEvent, venue: string | null): Draft['place'] {
  const town = townOf(event);
  const position = event.latitude && event.longitude ? { lat: event.latitude, lon: event.longitude } : null;
  if (!town) {
    if (!venue || !position) throw new Error('ni ville, ni position');
    return { name: venue, ...position, exact: true };
  }
  const near = { near: town, region: 'Otago' };
  if (!venue) return { name: town, ...near };
  // Some positions are those of another town: the server checks them.
  return { name: venue.includes(town) ? venue : `${venue}, ${town}`, ...near, ...position };
}

function priceOf({ minPrice, maxPrice }: CentralOtagoEvent, priceInfo: string | null): Draft['price'] {
  const price = priceInText(priceInfo);
  // 0 also means « not filled in »: it never says that an event is free.
  if (price.kind !== 'unknown' || (!minPrice && !maxPrice)) return price;
  return { kind: 'paid', min: minPrice || null, max: maxPrice || null };
}

function webAddress(link: string | null): string | null {
  const url = URL.parse(link?.trim() ?? '');
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}
