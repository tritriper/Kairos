import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { slotOn, type Slot } from '../hours.ts';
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
/** A session that ends before this is still the evening of the day before. */
const NIGHT_ENDS = '06:00';
/** The form left as it was: an event of one hour across midnight. As an end, « late » or nothing. */
const BLANK = '23:59';

const OFF = /\b(cancell?ed|postponed)\b/i;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Whole words with their capital: neither « Marlborough » nor « 10 may come » is a month. */
const MONTH =
  '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|' +
  'Nov(?:ember)?|Dec(?:ember)?)';
/** « 7th June », « Friday 21 Jun. 2030 », « June 7th ». */
const DATE = new RegExp(
  String.raw`\b(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,? (?:the )?)?` +
    String.raw`(?:(\d{1,2})(?:st|nd|rd|th)? ${MONTH}\b|${MONTH}\.? (\d{1,2})(?:st|nd|rd|th)?(?!\d))\.?(?:,? \d{4}\b)?`,
  'g',
);
/** What makes a text more than a list of sessions, once its dates are written « @06-07 ». */
const DOUBTS = [
  /\b(cancell?ed|postponed|except|excluding|not on|no (session|event|music|show)s?|closed|rain date)\b/i,
  // A period, or a deadline.
  /@\d\d-\d\d ?(to|until|till|through|[-–—]) ?@/i,
  /\b(from|to|until|till|before|by|after) @/i,
  /\b(sale|tickets?|book\w*|order|register|rsvp|deadline|closes?)\b[^.@]{0,40}@/i,
  // « 7, 14 and 21 June », « June 7, 14 and 21 »: days without their month.
  /(?<![\d@-])\d{1,2}(st|nd|rd|th)? ?(,|&|and|to|[-–—]) ?@/i,
  /@\d\d-\d\d ?(,|&|and|[-–—]) ?(and )?\d{1,2}(st|nd|rd|th)?\b(?!([:.]\d\d)?\s?[ap]m)/i,
];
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
        // Removed since the list was made.
        if (status === 404 || status === 410) continue;
        broken += 1;
        if (typeof status !== 'number' || status < 500 || broken > MAX_BROKEN_PAGES) throw error;
      }
      yield { ...event, text: plainText(text) ? text! : event.text, isComplete: text !== null };
    }
  },

  map(event) {
    if (!event.isComplete) throw new Error('la page de l’événement est en erreur');
    const { name, path, venue, address } = event;
    if (event.end < event.start) throw new Error('fin avant le début');
    if (OFF.test(name)) return null;
    const { slots, details, confirmed } = timeOf(event);
    const today = toNzLocal(Date.now()).slice(0, 10);
    const ahead = slots.filter(({ start, end }) => (end ?? start).slice(0, 10) >= today);
    if (ahead.length === 0) return null;

    const text = plainText(event.text);
    const isRace = /\bmarathon\b/i.test(name) && !FILM.test(name);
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
      // In a text, it may also be about the weather, or another day.
      confirmed: confirmed && !OFF.test(text ?? ''),
      details: {
        ...details,
        ...(street && /\d/.test(street) && { Adresse: street }),
        ...(!address && !venue && { Lieu: 'À vérifier : le site ne le donne pas' }),
        ...(!address && venue && { Adresse: 'À vérifier : le site ne la donne pas' }),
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
  const location = plainText(calendar.get('location'));
  const venue = plainText(/eventlist-meta-address [^>]*>(.*?)<a /s.exec(article)?.[1]);
  const isOffice = OWN_ADDRESS.test(location ?? '');
  return {
    path,
    name,
    // A region alone says nothing. Some repeat the name of the event as its venue.
    venue: isOffice || !venue || isWider(venue) || venue === name ? null : venue,
    address: isOffice || !location || location.split(', ').every(isWider) ? null : location,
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
  const isNight = end.slice(11) < NIGHT_ENDS && end.slice(11) <= start.slice(11);
  return days > 1 && isNight ? days - 1 : days;
}

interface When {
  slots: Slot[];
  confirmed: boolean;
  details: Record<string, string>;
}

const onDays = (list: string[]) => list.map((day) => slotOn(day, null));

/** Only the form gives a sure date. What is worked out from a text is shown, and said to be checked. */
function timeOf(event: WineryEvent): When {
  const [first, from] = event.start.split('T') as [string, string];
  const to = event.end.slice(11);
  const days = daysOf(event);
  const last = dayAfter(first, days - 1);
  const isBlank = from === BLANK || from === to || (from === '00:00' && to === BLANK);
  const noHours = 'À vérifier : le site ne les donne pas';
  if (days === 1) {
    const slot = slotOn(first, isBlank ? null : { from, to: to === BLANK ? null : to });
    return { slots: [slot], confirmed: !isBlank, details: isBlank ? { Horaires: noHours } : {} };
  }
  // The form then only says when the first day starts and when the last one ends.
  const Horaires = isBlank ? noHours : `À vérifier : début à ${from} le premier jour, fin à ${to} le dernier`;
  if (days === 2) return { slots: onDays([first, last]), confirmed: !isBlank, details: { Horaires } };

  const series = seriesIn(plainText(event.text) ?? '', first, last);
  if (series) {
    return { slots: onDays(series), confirmed: false, details: { Dates: 'À vérifier : lues dans le texte du site', Horaires } };
  }
  const weekday = weekdayOf(first);
  if (days > 7 && weekday === weekdayOf(last) && new RegExp(`\\b${WEEKDAYS[weekday]}`, 'i').test(event.name)) {
    const weeks = daysBetween(first, last).filter((day) => weekdayOf(day) === weekday);
    const Dates = 'À vérifier : le site ne donne que le jour de la semaine et la période';
    return { slots: onDays(weeks), confirmed: false, details: { Dates, Horaires } };
  }
  const Dates = 'À vérifier : le site ne donne que la période, pas les jours';
  return { slots: [{ start: first, end: last }], confirmed: false, details: { Dates, Horaires } };
}

const weekdayOf = (day: string) => new Date(day).getUTCDay();

const daysBetween = (first: string, last: string) =>
  Array.from({ length: (Date.parse(last) - Date.parse(first)) / DAY_MS + 1 }, (_, i) => dayAfter(first, i));

/**
 * Days of a series as its text gives them: a list of dates, or « the first Sunday of every month ». Null when the text
 * seems to speak of something else, or when they do not start and end with the series.
 */
function seriesIn(text: string, first: string, last: string): string[] | null {
  const marked = text.replace(DATE, (_, day, month, monthBefore, dayAfterIt) => {
    const number = MONTHS.indexOf((month ?? monthBefore).slice(0, 3)) + 1;
    return `@${String(number).padStart(2, '0')}-${(day ?? dayAfterIt).padStart(2, '0')}`;
  });
  if (DOUBTS.some((doubt) => doubt.test(marked))) return null;
  const written = new Set([...marked.matchAll(/@(\d\d-\d\d)/g)].map(([, day]) => day));
  const [, rank = '', weekday = ''] = MONTHLY.exec(text) ?? [];
  const week = RANKS.indexOf(rank.toLowerCase());
  const isMonthly = (day: string) =>
    weekdayOf(day) === WEEKDAYS.indexOf(weekday.toLowerCase()) && Math.floor((Number(day.slice(8)) - 1) / 7) === week;
  const days = daysBetween(first, last).filter(week >= 0 ? isMonthly : (day) => written.has(day.slice(5)));
  if (days[0] !== first || days.at(-1) !== last) return null;
  // « Opens on 7 June and ends on 30 August » is a period too.
  return week < 0 && days.length < 3 ? null : days;
}

/** Told by the name: a text may only say that a film was made of the place. */
const FILM = /\b(movie|film|screening)\b/i;

function tagsOf(name: string, text: string, isRace: boolean): Tag[] {
  if (isRace) return ['official-race'];
  const all = `${name} ${text}`;
  const isFilm = FILM.test(name);
  const tags: Tag[] = ['food-drink'];
  if (isFilm) tags.push('film');
  if (!isFilm && /\b(live music|music (series|on|at|in)|musicians?|live bands?|DJs?|concert)\b/i.test(all)) tags.push('concert');
  if (/\b(techno|house music|electronic)\b/i.test(all)) tags.push('electronic');
  if (/\bfestival\b/i.test(name)) tags.push('festival');
  if (/\b(yoga|paint\w*|workshop|class)\b/i.test(name)) tags.push('workshop');
  return tags;
}

function placeOf({ venue, address }: WineryEvent): Draft['place'] {
  if (!address) return { name: venue ? `${venue}, ${REGION}` : REGION, near: MAIN_TOWN, region: REGION };
  const town = address.split(', ').findLast((part) => !isWider(part))!;
  const name = !venue ? town : venue.includes(town) ? venue : `${venue}, ${town}`;
  return { name, near: TOWN_BY_AREA.get(town) ?? town, region: REGION };
}

/** Part of an address wider than a town, or its postcode. */
const isWider = (part: string) => /^(new zealand|marlborough( region)?|\d{4})$/i.test(part);
