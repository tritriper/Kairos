import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { defineSource, plainText, type ReadContext } from '../source.ts';

/** An event of the list, only what we use, with what its own page adds. */
export interface AucklandEvent {
  NodeGUID: string;
  URL: string;
  Title: string;
  Description: string;
  Category: { CategoryName: string } | null;
  SubCategories: { SubCategoryName: string }[] | null;
  /**
   * Days are `DD/MM/YYYY`: each day for `dates`, first and last for `date-range`.
   * For `schedule`, English weekdays until `EndDate`.
   */
  Date: { Type: string; Value: string[]; EndDate: string | null };
  Price: string;
  StickerText: string;
  /** Null when the site cannot show it. */
  page: EventPage | null;
}

interface EventPage {
  position: { lat: number; lon: number } | null;
  venue: string | null;
  website: string | null;
  /** « Sat 13 Mar 7pm - 8:30pm ». The site lists only those to come. */
  sessions: string[];
}

type Slot = { start: string; end: string | null };

const SITE = 'https://www.aucklandnz.com';
const TERMS = `${SITE}/misc/terms-of-use`;
const BATCH_SIZE = 500;
/** One page can stay in error for days: it must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 5;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** « Invented Theatre & Other Centre »: the page has the position of one, and does not say which session is where. */
const SEVERAL_VENUES = /(Centre|Theatre|Hall)\b.*&.*(Centre|Theatre|Hall)\b/;
/** Some weekly events are announced until 2030. */
const WEEKLY_DAYS_AHEAD = 380;

const TAGS_BY_CATEGORY = new Map<string, Tag[]>([
  ['Cultural Events', ['community']],
  ['Dance', ['theatre']],
  ['Education', ['community']],
  ['Exhibitions', ['exhibition']],
  ['Family & Kids', ['family']],
  ['Festival & Lifestyle', ['community']],
  ['Film', ['film']],
  ['Food & Drink', ['food-drink']],
  ['Music', ['concert']],
  ['Performing Arts', ['theatre']],
  ['Sports', ['spectator-sport']],
  ['Visual Arts', ['exhibition']],
]);

export default defineSource<AucklandEvent>({
  id: 'auckland-events',
  // The terms ask to name this organisation as the origin.
  name: 'Tātaki Auckland Unlimited',
  title: 'Auckland',
  site: SITE,
  gives: 'Les concerts, spectacles, matchs, festivals et expos d’Auckland, avec les heures de chaque séance.',
  status: 'automatic',
  terms: [
    {
      quote:
        'You are not permitted to copy and sell or exploit for commercial purposes, any material on this website.',
      url: TERMS,
    },
    {
      quote: 'You may also reproduce material on this website free of charge and without further permission',
      url: TERMS,
    },
    {
      quote:
        'acknowledge that the information is sourced from Tātaki Auckland Unlimited and is subject to copyright.',
      url: TERMS,
    },
  ],
  // One page per event, more than 400 of them.
  everyHours: 48,
  validDays: 30,

  async *read({ fetch, limit }) {
    const size = limit ?? BATCH_SIZE;
    // The whole list before the pages, which take minutes: it could change between two batches.
    const events = [];
    for (let batch = 1, total = 1; events.length < Math.min(total, limit ?? total); batch += 1) {
      const query = new URLSearchParams({ isLiveSite: 'True', batchSize: String(size), batchNumber: String(batch) });
      const answer = await (await fetch(`${SITE}/api/events/get?${query}`)).json();
      if (!Array.isArray(answer)) throw new Error('Réponse sans événements.');
      if (batch === 1 && answer.length === 0) return;
      total = answer[0]?.TotalCount ?? total;
      events.push(...answer);
      if (answer.length < size && events.length < total) {
        throw new Error(`Liste incomplète : ${events.length} événements sur ${total}.`);
      }
    }
    let broken = 0;
    for (const event of events) {
      const page = await fetchPage(event, fetch).catch((error: Error) => {
        const isBroken = [404, 410, 500].includes(error.cause as number);
        if (!isBroken || (broken += 1) > MAX_BROKEN_PAGES) throw error;
        return null;
      });
      const { NodeGUID, URL, Title, Description, Category, SubCategories, Date, Price, StickerText } = event;
      yield { NodeGUID, URL, Title, Description, Category, SubCategories, Date, Price, StickerText, page };
    }
  },

  map(event) {
    const title = plainText(event.Title) ?? '';
    if (/cancelled|postponed/i.test(`${title} ${event.StickerText}`)) return null;

    if (!event.page) throw new Error('la page de l’événement est en erreur sur le site');
    const { position, venue, website } = event.page;
    if (!position) throw new Error('la page de l’événement ne donne pas sa position');
    const category = event.Category?.CategoryName ?? '';
    const genres = (event.SubCategories ?? []).map((sub) => sub.SubCategoryName);
    const tags = new Set(TAGS_BY_CATEGORY.get(category));
    if (genres.includes('Live concert')) tags.add('concert');
    if (/\bfest(ival)?\b/i.test(title)) tags.add('festival');

    const sessions = slotsOf(event.page.sessions);
    const slots = sessions.length > 0 ? sessions : wholeDays(event.Date);
    // A weekly event with no day left.
    if (slots.length === 0) return null;
    const hasHours = slots.every((slot) => slot.start.length > 10);
    const { price, isPlain } = priceOf(event.Price);
    return {
      key: event.NodeGUID,
      type: /\bmarket$/i.test(title) ? 'market' : 'event',
      tags: [...tags],
      name: title,
      summary: plainText(event.Description),
      place: { name: placeName(venue), ...position, exact: !SEVERAL_VENUES.test(venue ?? '') },
      time: { kind: 'dated', slots },
      price,
      details: {
        ...((genres.length > 0 || category) && { Genre: genres.join(', ') || category }),
        ...(!isPlain && { 'Prix annoncé': inFrench(event.Price) }),
        ...(/sold out/i.test(event.StickerText) && { Billets: 'Complet' }),
        ...(!hasHours && { Horaires: 'À vérifier sur la page de l’événement' }),
      },
      url: pageUrl(event),
      officialUrl: website,
    };
  },
});

/** The area given by the site is often wrong: « Central Auckland » for places 30 km away. */
const placeName = (venue: string | null) => (venue && !/auckland/i.test(venue) ? `${venue}, Auckland` : (venue ?? 'Auckland'));

/** Addresses hold spaces, quotes and even « ♠ »: `URL` encodes them. */
const pageUrl = (event: Pick<AucklandEvent, 'URL'>) => new URL(event.URL, SITE).href;

async function fetchPage(event: Pick<AucklandEvent, 'URL'>, fetch: ReadContext['fetch']): Promise<EventPage> {
  const html = await (await fetch(pageUrl(event))).text();
  if (!html.includes('data-class-name="TAU.Event"')) throw new Error(`Page sans événement : ${event.URL}`);
  return readPage(html);
}

/** The site has two layouts: major festivals have their own. */
function readPage(html: string): EventPage {
  const first = (pattern: RegExp) => html.match(pattern)?.[1] ?? null;
  // The site writes « 0, 0 » when it has none.
  const position = html.match(/data-latitude="(-[\d.]+)" data-longitude="(-?[\d.]+)"/);
  const website = plainText(first(/<a href="([^"]*)"[^>]*>\s*Visit website/i))?.replace(/^www\./i, 'https://www.');
  return {
    position: position && { lat: Number(position[1]), lon: Number(position[2]) },
    venue: plainText(
      first(/event-details__location"[^>]*>(.*?)<\/(?:a|span)>/s) ??
        // Never past the end of its box: a venue without a link has another tag.
        first(/>Location<\/span>(?:(?!<\/li>).)*?__item__value[^>]*>(.*?)<\/(?:a|p|h6)>/s),
    ),
    website: website && /^https?:/i.test(website) && URL.canParse(website) ? website : null,
    sessions: [...html.matchAll(/event-date-time__item">(.*?)<\/li>/gs)].flatMap(([, item]) => plainText(item) ?? []),
  };
}

function slotsOf(sessions: string[]): Slot[] {
  const slots = sessions.map(slotOf);
  // The same session is sometimes entered twice.
  return [...new Map(slots.map((slot) => [`${slot.start} ${slot.end}`, slot])).values()];
}

/** « Sat 13 Mar 7pm - 8:30pm », « Fri 12 Mar 10pm - Sat 13 Mar 2am », « Sat 13 Mar 7pm ». */
function slotOf(session: string): Slot {
  const DAY = String.raw`(\w{3} \d{1,2} \w{3})`;
  const TIME = String.raw`(\d{1,2}(?::\d\d)?[ap]m)`;
  const [, startDay, startTime, endDay, endTime] =
    session.match(new RegExp(`^${DAY}(?: ${TIME}(?: - (?:${DAY} )?${TIME})?)?$`)) ?? [];
  if (!startDay) throw new Error(`séance illisible : ${session}`);

  const firstDay = dayOf(startDay);
  // Midnight is how the site says « all day ».
  const isAllDay = !startTime || startTime === '12am';
  const start = isAllDay ? firstDay : `${firstDay}T${hourOf(startTime)}`;
  if (!endTime) return { start, end: isAllDay ? firstDay : null };

  const lastDay = endDay ? dayOf(endDay) : firstDay;
  // Over several days, the times are those of opening and closing, not one long session.
  if (lastDay > addDays(firstDay, 1)) return { start: firstDay, end: lastDay };
  if (isAllDay && (endTime === '12am' || endTime === '11:59pm')) return { start, end: lastDay };
  const end = `${lastDay}T${hourOf(endTime)}`;
  if (end === start) return { start, end: null };
  return { start, end: end < start ? `${addDays(lastDay, 1)}T${hourOf(endTime)}` : end };
}

/** « Sat 13 Mar » has no year: the weekday tells which one, from last year on. */
function dayOf(text: string): string {
  const [weekday = '', date = '', month = ''] = text.split(' ');
  const thisYear = Number(toNzLocal(Date.now()).slice(0, 4));
  for (let year = thisYear - 1; year < thisYear + 5; year += 1) {
    const day = new Date(Date.UTC(year, MONTHS.indexOf(month), Number(date)));
    if (day.getUTCDate() === Number(date) && WEEKDAYS[day.getUTCDay()]!.startsWith(weekday)) {
      return day.toISOString().slice(0, 10);
    }
  }
  throw new Error(`jour impossible : ${text}`);
}

/** « 7:30pm » → « 19:30 ». */
function hourOf(time: string): string {
  const [hour = '', minute = '00'] = time.slice(0, -2).split(':');
  return `${String((Number(hour) % 12) + (time.endsWith('pm') ? 12 : 0)).padStart(2, '0')}:${minute}`;
}

/** The days of the list, for the few events whose page has no session. */
function wholeDays({ Type, Value, EndDate }: AucklandEvent['Date']): Slot[] {
  if (Type === 'dates') return Value.map((day) => ({ start: isoDay(day), end: isoDay(day) }));
  if (Type === 'date-range') return [{ start: isoDay(Value[0]!), end: isoDay(Value.at(-1)!) }];
  if (Type !== 'schedule') throw new Error(`dates inconnues : ${Type}`);

  const today = toNzLocal(Date.now()).slice(0, 10);
  const lastDay = EndDate ? isoDay(EndDate) : null;
  if (lastDay && lastDay < today) return [];
  if (Value.length === 7) return [{ start: today, end: lastDay }];
  const horizon = addDays(today, WEEKLY_DAYS_AHEAD);
  const last = lastDay && lastDay < horizon ? lastDay : horizon;
  const slots: Slot[] = [];
  for (let day = today; day <= last; day = addDays(day, 1)) {
    if (Value.includes(WEEKDAYS[new Date(day).getUTCDay()]!)) slots.push({ start: day, end: day });
  }
  return slots;
}

const isoDay = (day: string) => day.split('/').toReversed().join('-');

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

/** The site's abbreviations: booking fee, per person. */
const inFrench = (price: string) =>
  price.trim().replace(/\+ BF$/, '+ frais de réservation').replace(/ pp$/, ' par personne');

/** `isPlain` is false when the text says more than the amounts: « + BF », « with entry »… */
function priceOf(text: string): { price: NonNullable<Draft['price']>; isPlain: boolean } {
  const said = text.trim();
  if (/^(tbc)?$/i.test(said)) return { price: { kind: 'unknown' }, isPlain: true };
  if (/^free( (admission|entry|event))?$/i.test(said)) return { price: { kind: 'free' }, isPlain: true };
  if (/^free - tickets required$/i.test(said)) return { price: { kind: 'free' }, isPlain: false };

  const amounts = [...said.matchAll(/(?:\$|^from )\s*(\d[\d,]*(?:\.\d+)?)/gi)].map(([, n]) => Number(n!.replaceAll(',', '')));
  if (amounts.length === 0) return { price: { kind: 'unknown' }, isPlain: false };
  const isFrom = /\bfrom\b/i.test(said);
  return {
    price: { kind: 'paid', min: Math.min(...amounts), max: isFrom ? null : Math.max(...amounts) },
    isPlain: isFrom || /^\$[\d,.]+(\s*-\s*\$[\d,.]+)?$/.test(said),
  };
}
