import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { slotOn, type Hours, type Slot } from '../hours.ts';
import { defineSource, plainText, webAddress } from '../source.ts';

interface WineryEvent {
  path: string;
  name: string;
  venue: string | null;
  /** « 12 Invented Road, Renwick, Marlborough Region, 7271, New Zealand », or null. */
  address: string | null;
  /** New Zealand wall-clock. For a series, from its first session to its last. */
  start: string;
  end: string;
  /** Still in HTML. Of its own page when it lasts several days: only there are the dates of a series. */
  text: string;
  /** False when its own page could not be read. */
  isComplete: boolean;
}

const SITE = 'https://www.marlboroughwinenz.com';
const LIST = `${SITE}/cellar-door-events`;
const REGION = 'Marlborough';
/** Where to look from, when an event does not say where it is: most cellar doors are around it. */
const MAIN_TOWN = 'Blenheim';
/** Rural areas that the official list of names does not have, with the closest town. */
const TOWN_BY_AREA = new Map([['Hawkesbury', 'Renwick']]);
/** Address of the organisation itself, which the form fills in when the winery gives none. */
const OWN_ADDRESS = /^85 Budge St/i;
/** One page in error must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 2;

const DAY_MS = 86_400_000;
/** Over a longer period, an event is a series, not something open every day. */
const EVERY_DAY_UP_TO = 7;
/** A session that ends before this is still the evening of the day before. */
const NIGHT_ENDS = '06:00';
/** The form left as it was: an event of one hour across midnight. */
const BLANK_START = '23:59';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = `(${MONTHS.join('|')})[a-z]*`;
/** « 9th January », « 16 Jan. 2030 », « January 9th ». */
const DATE = new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)? ${MONTH}\b|\b${MONTH}\.? (\d{1,2})(?!\d)`, 'gi');
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const RANKS = ['first', 'second', 'third', 'fourth'];
const MONTHLY = new RegExp(String.raw`\b(${RANKS.join('|')}) (${WEEKDAYS.join('|')}) of (?:every|each) month\b`, 'i');
/** Other agendas: their page is not that of the organiser. */
const AGENDAS = /^https?:\/\/(www\.)?(eventfinda\.co\.nz|marlboroughnz\.com|marlboroughwinenz\.com)\//;

export default defineSource<WineryEvent>({
  id: 'marlborough-wine',
  name: 'Wine Marlborough',
  site: LIST,
  gives: 'Les événements des domaines viticoles du Marlborough : concerts dans les vignes, dégustations, cinéma en plein air.',
  status: 'automatic',
  // The site publishes no terms of use: this footer is all it asks.
  terms: [
    {
      quote:
        'By entering this site, you agree that you are of legal drinking age in your country and agree to our privacy ' +
        'policy.',
      url: LIST,
    },
  ],
  everyHours: 24,
  // One page a second is too fast: the site then answers 429.
  pauseMs: 3000,
  validDays: 7,

  async *read({ fetch }) {
    const html = await (await fetch(LIST)).text();
    // Past events follow, in a second list.
    const upcoming = html.split(/class="eventlist eventlist--(?=upcoming|past)/).find((part) => part.startsWith('upcoming'));
    const events = [...(upcoming ?? '').matchAll(/<article.*?<\/article>/gs)].map(([article]) => eventIn(article));
    if (events.length === 0) throw new Error('Page sans événements à venir.');

    let broken = 0;
    for (const event of events) {
      if (daysOf(event) === 1) {
        yield event;
        continue;
      }
      let text: string | null = null;
      try {
        text = textIn(await (await fetch(SITE + event.path)).text());
      } catch (error) {
        const status = (error as Error).cause;
        broken += 1;
        if (typeof status !== 'number' || status < 500 || broken > MAX_BROKEN_PAGES) throw error;
      }
      yield { ...event, text: plainText(text) ? text! : event.text, isComplete: text !== null };
    }
  },

  map(event) {
    if (!event.isComplete) throw new Error('la page de l’événement est en erreur');
    const { name, path, address } = event;
    if (/\b(cancelled|postponed)\b/i.test(name)) return null;
    const { slots, details, confirmed } = timeOf(event);
    const today = toNzLocal(Date.now()).slice(0, 10);
    const ahead = slots.filter(({ start, end }) => (end ?? start).slice(0, 10) >= today);
    if (ahead.length === 0) return null;

    const text = plainText(event.text);
    const isRace = /\bmarathon\b/i.test(name);
    const street = address?.split(', ')[0];
    const links = [...event.text.matchAll(/href="([^"]+)"/g)].map(([, link]) => webAddress(plainText(link)));
    return {
      key: path.split('/').at(-1)!,
      type: isRace ? 'race' : 'event',
      tags: tagsOf(name, text ?? '', isRace),
      name,
      summary: text,
      place: placeOf(event),
      time: { kind: 'dated', slots: ahead },
      confirmed,
      details: {
        ...details,
        ...(street && /\d/.test(street) && { Adresse: street }),
        ...(!address && { Lieu: 'À vérifier : le site ne le donne pas' }),
      },
      url: SITE + path,
      officialUrl: links.find((link) => link && !AGENDAS.test(link)) ?? null,
    };
  },
});

/** One event of the list. Its hours are read in the link to Google Calendar, the only place with an exact instant. */
function eventIn(article: string): WineryEvent {
  const [, path = '', title] = /<h1[^>]*>\s*<a href="([^"?]+)"[^>]*>(.*?)<\/a>/s.exec(article) ?? [];
  const link = plainText(/href="(https?:\/\/www\.google\.com\/calendar\/event\?[^"]+)"/.exec(article)?.[1]);
  const calendar = new URL(link ?? 'about:blank').searchParams;
  const [start, end] = (calendar.get('dates') ?? '')
    .split('/')
    .map((instant) => instant.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
  const name = plainText(title);
  if (!name || !start || !end) throw new Error('Événement sans nom ou sans date : la page a changé.');
  const address = plainText(calendar.get('location'));
  return {
    path,
    name,
    venue: plainText(/eventlist-meta-address [^>]*>(.*?)<a /s.exec(article)?.[1]),
    // A region alone says nothing.
    address: address && address.includes(',') && !OWN_ADDRESS.test(address) ? address : null,
    start: toNzLocal(start),
    end: toNzLocal(end),
    text: /class="eventlist-excerpt">(.*?)<\/div>/s.exec(article)?.[1] ?? '',
    isComplete: true,
  };
}

/** The words of the event, without the footer, made of the same blocks. */
function textIn(html: string): string {
  const article = /<article.*?<\/article>/s.exec(html)?.[0] ?? '';
  return [...article.matchAll(/<div class="sqs-html-content"[^>]*>(.*?)<\/div>/gs)].map(([, text]) => text).join(' ');
}

const dayAfter = (day: string, count: number) =>
  new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);

/** How many days it covers; a night counts for the day it starts. */
function daysOf({ start, end }: WineryEvent): number {
  const days = (Date.parse(end.slice(0, 10)) - Date.parse(start.slice(0, 10))) / DAY_MS + 1;
  return days > 1 && end.slice(11) < NIGHT_ENDS ? days - 1 : days;
}

interface When {
  slots: Slot[];
  confirmed: boolean;
  details: Record<string, string>;
}

function timeOf(event: WineryEvent): When {
  const [first, from] = event.start.split('T') as [string, string];
  const to = event.end.slice(11);
  const days = daysOf(event);
  const last = dayAfter(first, days - 1);
  if (days === 1) {
    if (from !== BLANK_START) return { slots: [slotOn(first, { from, to })], confirmed: true, details: {} };
    const details = { Horaires: 'À vérifier : le site ne les donne pas' };
    return { slots: [slotOn(first, null)], confirmed: false, details };
  }
  // Over several days, the hours are those of each day.
  const hours: Hours | null = to > from || to < NIGHT_ENDS ? { from, to } : null;
  const details: Record<string, string> = hours ? {} : { Horaires: 'À vérifier : ceux du site se contredisent' };
  if (days <= EVERY_DAY_UP_TO) {
    return { slots: daysBetween(first, last).map((day) => slotOn(day, hours)), confirmed: true, details };
  }
  const known = seriesIn(plainText(event.text) ?? '', first, last);
  if (known) return { slots: known.map((day) => slotOn(day, hours)), confirmed: true, details };
  const weekday = weekdayOf(first);
  if (weekday === weekdayOf(last) && new RegExp(`\\b${WEEKDAYS[weekday]}`, 'i').test(event.name)) {
    details.Date = 'À vérifier : le site ne donne que le jour de la semaine et la période';
    const weeks = daysBetween(first, last).filter((day) => weekdayOf(day) === weekday);
    return { slots: weeks.map((day) => slotOn(day, hours)), confirmed: false, details };
  }
  details.Date = 'À vérifier : le site ne donne que la période, pas les jours';
  if (hours) details.Horaires = `${from} – ${to}`;
  return { slots: [{ start: first, end: last }], confirmed: false, details };
}

const weekdayOf = (day: string) => new Date(day).getUTCDay();

const daysBetween = (first: string, last: string) =>
  Array.from({ length: (Date.parse(last) - Date.parse(first)) / DAY_MS + 1 }, (_, i) => dayAfter(first, i));

/**
 * Days of a series as its text gives them: a list of dates, or « the first Sunday of every month ». Null unless they
 * start and end with the series: the text may speak of something else.
 */
function seriesIn(text: string, first: string, last: string): string[] | null {
  const all = daysBetween(first, last);
  const [, rank = '', weekday = ''] = MONTHLY.exec(text) ?? [];
  const week = RANKS.indexOf(rank.toLowerCase());
  const written = new Set(
    [...text.matchAll(DATE)].map(([, day, month, monthBefore, dayAfterIt]) => {
      const number = MONTHS.indexOf((month ?? monthBefore ?? '').toLowerCase()) + 1;
      return `${String(number).padStart(2, '0')}-${(day ?? dayAfterIt ?? '').padStart(2, '0')}`;
    }),
  );
  const isMonthly = (day: string) =>
    weekdayOf(day) === WEEKDAYS.indexOf(weekday.toLowerCase()) && Math.floor((Number(day.slice(8)) - 1) / 7) === week;
  const days = all.filter(week >= 0 ? isMonthly : (day) => written.has(day.slice(5)));
  return days[0] === first && days.at(-1) === last ? days : null;
}

function tagsOf(name: string, text: string, isRace: boolean): Tag[] {
  if (isRace) return ['official-race'];
  const all = `${name} ${text}`;
  const isFilm = /\b(movie|film|screening)\b/i.test(name);
  const tags: Tag[] = ['food-drink'];
  if (isFilm) tags.push('film');
  if (!isFilm && /\b(live music|music (series|on|at|in)|musicians?|live bands?|DJs?|concert)\b/i.test(all)) tags.push('concert');
  if (/\b(techno|house music|electronic)\b/i.test(all)) tags.push('electronic');
  if (/\bfestival\b/i.test(name)) tags.push('festival');
  if (/\b(yoga|paint\w*|workshop|class)\b/i.test(name)) tags.push('workshop');
  return tags;
}

function placeOf({ name, venue, address }: WineryEvent): Draft['place'] {
  if (!address) return { name: REGION, near: MAIN_TOWN, region: REGION };
  const town = address.split(', ').findLast((part) => !isWider(part)) ?? MAIN_TOWN;
  // Some repeat the name of the event as its venue.
  const shown = venue && venue !== name ? venue : null;
  return { name: !shown || shown.includes(town) ? (shown ?? town) : `${shown}, ${town}`, near: TOWN_BY_AREA.get(town) ?? town, region: REGION };
}

/** Part of an address wider than a town, or its postcode. */
const isWider = (part: string) => /^(new zealand|marlborough( region)?|\d{4})$/i.test(part);
