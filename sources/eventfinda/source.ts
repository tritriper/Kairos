import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import type { Slot } from '../hours.ts';
import { defineSource, plainText, webAddress, type ReadContext } from '../source.ts';

/** `YYYY-MM-DD HH:MM:SS`, New Zealand wall-clock: the API gives the local time of the event. */
interface Session {
  id: number | string;
  datetime_start: string;
  datetime_end?: string | null;
  is_cancelled?: Flag;
}

/** The JSON is made from XML: a flag may come as a boolean, a number or a text. */
type Flag = boolean | number | string | null;
/** A list in the API: its size in `@attributes`, its items under its own name. */
type List<Name extends string, T> = { '@attributes'?: { count?: number | string } } & { [key in Name]?: T[] };

/** An event as the API gives it. We ask only for what we use: the rest names the person who entered it. */
interface ApiEvent {
  id: number | string;
  url: string;
  name: string;
  /** Cut by the site at 220 characters. */
  description?: string | null;
  datetime_start: string;
  datetime_end?: string | null;
  is_free?: Flag;
  is_cancelled?: Flag;
  restrictions?: string | null;
  address?: string | null;
  /** « Venue, Town ». */
  location_summary?: string | null;
  point?: { lat: number | string; lng: number | string } | null;
  category?: { name?: string } | null;
  sessions?: List<'sessions', Session>;
  ticket_types?: List<'ticket_types', { price?: number | string | null }>;
  web_sites?: List<'web_sites', { url?: string | null }>;
}

export interface EventfindaEvent extends Omit<ApiEvent, 'sessions'> {
  sessions: Session[];
  /** True when the site has more sessions than those. */
  hasMore: boolean;
}

const EVENTS = 'https://api.eventfinda.co.nz/v2/events.json';
const TERMS = 'https://www.eventfinda.co.nz/api/terms';
const FIELDS =
  'event:(id,url,name,description,datetime_start,datetime_end,is_free,is_cancelled,restrictions,address,' +
  'location_summary,point,category,sessions,ticket_types,web_sites),session:(id,datetime_start,datetime_end,is_cancelled)';
/** The most the API gives, for events as for the sessions of each. */
const PAGE_SIZE = 20;
/** One call a second: more would not fit in the time of a test. */
const TEST_EVENTS = 10;
const TEST_SESSION_CALLS = 5;
/** A read that lasts an hour is stopped and lost: after this, no more calls for sessions, only the pages that remain. */
const SESSIONS_MS = 35 * 60_000;
/** An event may fail alone: its first sessions are known. More means the site is down. */
const MAX_BROKEN = 5;
/** One event with sessions all day long must not take them all. */
const EVENT_CALLS = 10;
/** Far enough for the sessions of a daily event. The next fetches bring the later ones. */
const SESSION_DAYS_AHEAD = 120;
const DAY_MS = 86_400_000;

/** By category of the site; the first that matches. Any other keeps its name in the details, without a tag. */
const TAGS_BY_CATEGORY: [RegExp, Tag[]][] = [
  [/\b(class(es)?|arts (and|&) crafts|workshops?)\b/i, ['workshop']],
  [/\bmusic festivals?\b/i, ['concert', 'festival']],
  [/\b(ballet|cabaret|burlesque|circus|comedy|dance|drag|musicals?|opera|theatre)\b/i, ['theatre']],
  [/\b(electronica|drum & bass|techno)\b/i, ['concert', 'electronic']],
  [
    new RegExp(
      String.raw`\b(acoustic|alternative|bar djs|blues|concerts?|(?<!cross )country|covers|dub|folk|funk|hip hop|jazz|latin|metal|open mic|` +
        String.raw`pop(?!-up)|punk|reggae|rock(?! climbing)|singer-songwriter|soul|swing|world(?! cup)|music|choir|choral|classical|indie|r&b)\b`,
      'i',
    ),
    ['concert'],
  ],
  [/\bfilm\b/i, ['film']],
  [
    /\b(contemporary art|visual arts?|exhibitions?|object art|fine art|museums?|natural history|pacific cultures|photography|sculpture|political history)\b/i,
    ['exhibition'],
  ],
  [/\bfestivals?\b/i, ['festival']],
  [/\b(food|wine)\b/i, ['food-drink']],
  [/\b(children|kids)\b/i, ['family']],
  [/a&p|\b(markets?|fairs?|charity|quiz|clubs|multicultural)\b/i, ['community']],
  [/\b(basketball|cricket|football|hockey|motorsport|netball|rugby)\b/i, ['spectator-sport']],
];
/** Nothing for a traveller. */
const OUT_OF_SCOPE = /business/i;

export default defineSource<EventfindaEvent>({
  id: 'eventfinda',
  name: 'Eventfinda',
  site: 'https://www.eventfinda.co.nz',
  gives: 'Les événements de tout le pays : concerts, spectacles, marchés, expos, avec leurs heures et leur position.',
  status: 'locked',
  unlock: {
    url: 'https://www.eventfinda.co.nz/api/v2/index',
    steps: [
      'Demander un accès à leur API sur la page d’inscription.',
      'Leur demander leur accord : leurs conditions, plus bas, interdisent de réunir leurs événements avec ceux d’autres ' +
        'sites, comme le fait Kairos. S’ils refusent, désactive la source, puis efface ses données.',
      'Coller ici l’identifiant et le mot de passe reçus pour l’API.',
    ],
    fields: [
      { name: 'user', label: 'Identifiant de l’API', kind: 'text' },
      { name: 'password', label: 'Mot de passe de l’API', kind: 'password' },
    ],
  },
  terms: [
    {
      quote:
        'Your website/application will not aggregate Content with event listings from other sources, including listings ' +
        'solicited or acquired from users of your website/application.',
      url: TERMS,
    },
    {
      quote:
        'The Content may be distributed and displayed only within the website/application submitted with your Eventfinda ' +
        'Developer API key request.',
      url: TERMS,
    },
    {
      quote: 'You agree to maintain a “Powered by Eventfinda” link back to the Eventfinda homepage on any page displaying the Content.',
      url: TERMS,
    },
    { quote: 'You will allow search engines to crawl the Content (including links) back to Eventfinda within your website.', url: TERMS },
  ],
  askFirst: 'Attendre leur accord : leurs conditions interdisent de réunir leurs événements avec ceux d’autres sites.',
  everyHours: 24,
  // The API asks for one request per second at most.
  pauseMs: 1100,
  validDays: 7,

  async *read({ fetch, secrets, limit }) {
    const ask = asker(fetch, secrets);
    const size = limit === null ? PAGE_SIZE : Math.min(limit, TEST_EVENTS);
    let sessionCalls = limit === null ? Infinity : TEST_SESSION_CALLS;
    const deadline = Date.now() + SESSIONS_MS;
    let broken = 0;
    // A day early: the API reads dates in UTC, half a day behind New Zealand.
    const from = dayFromNow(-1);
    const seen = new Set<string>();
    for (let offset = 0, total = 1; offset < total; offset += size) {
      const page = await ask({ rows: String(size), offset: String(offset), order: 'date', start_date: from });
      total = limit === null ? page.total : 0;
      if (page.events.length === 0 && offset < total) throw new Error(`Liste incomplète : ${offset} événements sur ${total}.`);
      for (const { sessions, ...event } of page.events) {
        // The list moves while it is read: an event may come back on the next page.
        if (seen.has(String(event.id))) continue;
        seen.add(String(event.id));
        const known = new Map((sessions?.sessions ?? []).map((session) => [String(session.id), session]));
        for (let last = isLeftOut(event) ? undefined : sessions, day = from, calls = 0; isCut(last) && calls < EVENT_CALLS; calls += 1) {
          const lastDay = [...known.values()].map(({ datetime_start: start }) => start.slice(0, 10)).toSorted().at(-1) ?? day;
          if (lastDay >= dayFromNow(SESSION_DAYS_AHEAD) || sessionCalls === 0 || Date.now() > deadline) break;
          // A day early again. When busy days fill the whole answer, one day further than the last time.
          day = [addDays(lastDay, -1), addDays(day, 1)].toSorted().at(-1)!;
          sessionCalls -= 1;
          try {
            last = (await ask({ id: String(event.id), start_date: day })).events[0]?.sessions;
          } catch (error) {
            const status = (error as Error).cause;
            broken += 1;
            if (typeof status !== 'number' || status === 401 || broken > MAX_BROKEN) throw error;
            break;
          }
          for (const session of last?.sessions ?? []) known.set(String(session.id), session);
        }
        yield { ...event, sessions: [...known.values()], hasMore: sizeOf(sessions) > known.size };
      }
    }
  },

  map(event) {
    if (isLeftOut(event)) return null;
    const slots = slotsOf(event);
    if (slots.length === 0) {
      if (event.hasMore) throw new Error('ses prochaines séances n’ont pas pu être lues');
      // Every session is over or called off.
      return null;
    }

    const name = plainText(event.name) ?? '';
    const category = plainText(event.category?.name);
    const tags = TAGS_BY_CATEGORY.find(([pattern]) => pattern.test(category ?? ''))?.[1] ?? [];
    const isFestival = /\bfest(ival)?\b/i.test(name) && !tags.includes('festival');
    const address = plainText(event.address);
    const restrictions = plainText(event.restrictions);
    return {
      key: String(event.id),
      type: /\bmarkets?$/i.test(name) ? 'market' : 'event',
      tags: isFestival ? [...tags, 'festival'] : tags,
      name,
      summary: plainText(event.description),
      place: placeOf(event),
      time: { kind: 'dated', slots },
      price: priceOf(event),
      details: {
        ...(category && { Genre: category }),
        ...(address && { Adresse: address }),
        ...(restrictions && { Public: restrictions }),
        ...(!slots.every(({ start }) => start.length > 10) && { Horaires: 'À vérifier sur la page de l’événement' }),
        ...(event.hasMore && { 'Autres dates': 'Il y en a d’autres, sur la page de l’événement' }),
      },
      url: event.url,
      officialUrl: officialUrlOf(event),
    };
  },
});

/** Asks the API for events, and checks that it answers with a list. */
function asker(fetch: ReadContext['fetch'], { user, password }: Record<string, string>) {
  if (!user || !password) throw new Error('Il manque l’identifiant ou le mot de passe de l’API.');
  const headers = { authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` };
  return async (query: Record<string, string>): Promise<{ events: ApiEvent[]; total: number }> => {
    const response = await fetch(`${EVENTS}?${new URLSearchParams({ ...query, fields: FIELDS })}`, { headers }).catch((error: Error) => {
      if (error.cause !== 401) throw error;
      throw new Error('Eventfinda refuse l’identifiant ou le mot de passe. Colle-les de nouveau.', { cause: 401 });
    });
    const answer: List<'events', ApiEvent> = await response.json();
    const total = Number(answer['@attributes']?.count ?? NaN);
    // An empty list may lack its items, never its size.
    if (!Number.isInteger(total) || (total > 0 && !Array.isArray(answer.events))) throw new Error('Réponse sans événements.');
    return { events: answer.events ?? [], total };
  };
}

const dayFromNow = (days: number) => toNzLocal(Date.now() + days * DAY_MS).slice(0, 10);

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

const isYes = (flag: Flag | undefined) => flag === true || flag === 1 || flag === '1' || flag === 'true';

const sizeOf = (list: ApiEvent['sessions']) => Number(list?.['@attributes']?.count ?? 0);

const isCut = (list: ApiEvent['sessions']) => sizeOf(list) > (list?.sessions?.length ?? 0);

const isLeftOut = (event: Omit<ApiEvent, 'sessions'>) =>
  isYes(event.is_cancelled) || /\b(cancell?ed|postponed)\b/i.test(event.name) ||
  OUT_OF_SCOPE.test(event.category?.name ?? '') || /^online\b/i.test(event.location_summary ?? '');

/** The sessions still to come, each once. */
function slotsOf(event: EventfindaEvent): Slot[] {
  const today = dayFromNow(0);
  const dates = event.sessions.length > 0 ? event.sessions : [event];
  const slots = dates
    .filter((session) => !isYes(session.is_cancelled))
    .map(slotOf)
    .filter(({ start, end }) => (end ?? start).slice(0, 10) >= today);
  return [...new Map(slots.map((slot) => [`${slot.start} ${slot.end}`, slot])).values()];
}

function slotOf({ datetime_start, datetime_end }: Pick<Session, 'datetime_start' | 'datetime_end'>): Slot {
  const start = datetime_start.slice(0, 16).replace(' ', 'T');
  const given = datetime_end?.slice(0, 16).replace(' ', 'T') || null;
  // « 00:00 » of the same day, for a session that ends at midnight or has no end.
  const end = given && given < start ? null : given;
  const firstDay = start.slice(0, 10);
  const endDay = (end ?? start).slice(0, 10);
  // « Sunday 00:00 » is the end of Saturday.
  const lastDay = end?.endsWith('T00:00') && endDay > firstDay ? addDays(endDay, -1) : endDay;
  // Over a day or more, the hours are those of opening and closing, not of one long session.
  const isLong = Date.parse(`${end ?? start}Z`) - Date.parse(`${start}Z`) >= DAY_MS;
  // Midnight to nothing, or to the last minute: no hour was given.
  const isWholeDay = start.endsWith('T00:00') && (end === null || end === start || end.endsWith('T23:59'));
  if (isLong || isWholeDay) return { start: firstDay, end: lastDay };
  return { start, end: end === start ? null : end };
}

function placeOf({ location_summary, address, point }: ApiEvent | EventfindaEvent): Draft['place'] {
  const where = plainText(address);
  const name = plainText(location_summary) ?? where ?? '';
  const [lat, lon] = [Number(point?.lat ?? 0), Number(point?.lng ?? 0)];
  return lat && lon ? { name, lat, lon, exact: true } : { name, near: where ?? name };
}

function priceOf({ is_free, ticket_types }: EventfindaEvent): NonNullable<Draft['price']> {
  const amounts = (ticket_types?.ticket_types ?? []).map(({ price }) => Number(price ?? 0)).filter((price) => price > 0);
  // As in `priceInText`: some tick « free » for a paid event.
  if (amounts.length > 0) return { kind: 'paid', min: Math.min(...amounts), max: Math.max(...amounts) };
  return { kind: isYes(is_free) ? 'free' : 'unknown' };
}

/** The first site that is not Eventfinda itself. */
function officialUrlOf({ web_sites }: EventfindaEvent): string | null {
  const links = (web_sites?.web_sites ?? []).flatMap(({ url }) => webAddress(url) ?? []);
  return links.find((link) => !/(^|\.)eventfinda\./.test(new URL(link).hostname)) ?? null;
}
