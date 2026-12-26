import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { hoursInText, slotOn, type Slot } from '../hours.ts';
import { priceInText } from '../price.ts';
import { defineSource, plainText, webAddress } from '../source.ts';

/** The page of one event, as the site gives it. */
interface EventPage {
  url: string;
  /** Null when the site cannot show it. */
  html: string | null;
}

const SITE = 'https://www.rotoruanz.com';
const TERMS = `${SITE}/terms-and-conditions`;
/** More would not fit in the time of a test. */
const TEST_PAGES = 10;
/** One page in error must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 3;

const SPORT = 'Sports and Recreation';
const TAGS_BY_CATEGORY = new Map<string, Tag>([
  ['Kaupapa Māori', 'heritage'],
  ['Lifestyle and Community', 'community'],
  ['Music', 'concert'],
  ['Performing Arts', 'theatre'],
]);
const RACE = /\b(marathon|triathlon|trail run|ultra-trail)\b/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** After a day, makes it a period, which the site does not write today. */
const SECOND_DATE = new RegExp(String.raw`\b\d{4}\b|\b\d{1,2}(?:st|nd|rd|th)? (?:${MONTHS.join('|')})`, 'i');

export default defineSource<EventPage>({
  id: 'rotorua',
  name: 'RotoruaNZ',
  site: `${SITE}/visit/events`,
  gives: 'Les événements de Rotorua : concerts, spectacles, courses, VTT, stock-cars, marché du soir et fêtes locales.',
  status: 'automatic',
  terms: [
    {
      quote:
        'The Website is only for your legal personal use. You may not use the Website or any Content for any ' +
        'commercial purposes',
      url: TERMS,
    },
    {
      quote: 'By accessing or using the Website, each user (“you”, “your”) agrees to be bound by […] these Terms',
      url: TERMS,
    },
  ],
  everyHours: 24,
  validDays: 7,

  async *read({ fetch, limit }) {
    const siteMap = await (await fetch(`${SITE}/sitemap.xml`)).text();
    const urls = [...siteMap.matchAll(/<loc>([^<]+\/visit\/events\/[^/<]+)<\/loc>/g)]
      .map(([, url]) => plainText(url)!)
      // The form for organisers.
      .filter((url) => !url.endsWith('/submit-an-event'));
    if (urls.length === 0) throw new Error('Plan du site sans événements.');

    let broken = 0;
    for (const url of limit === null ? urls : urls.slice(0, Math.min(limit, TEST_PAGES))) {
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
    const name = plainText(/<h1[^>]*>(.*?)<\/h1>/s.exec(html)?.[1]);
    const facts = factsOf(html);
    const firstTime = plainText(facts.get('Date & Time'));
    if (!name || !firstTime) throw new Error('page sans événement');
    const venue = linesOf(facts.get('Location'));
    if (/\b(cancelled|postponed)\b/i.test(name) || /^online$/i.test(venue[0] ?? '')) return null;

    const listed = textsOf(/<dialog id="event-times-dialog"(.*?)<\/dialog>/s.exec(html)?.[1]);
    const sessions = (listed.length > 0 ? listed : [firstTime]).map(sessionOf);
    const today = toNzLocal(Date.now()).slice(0, 10);
    const ahead = sessions.filter(({ day }) => day >= today);
    if (ahead.length === 0) return null;

    const text = plainText(/class="event-detail__description"[^>]*>(.*?)<\/div>/s.exec(html)?.[1]);
    const category = plainText(decodeURIComponent(/\/visit\/events\?category=([^"&]+)"/.exec(html)?.[1] ?? ''));
    const isRace =
      !/\bwalking\b/i.test(name) && (RACE.test(name) || (category === SPORT && RACE.test(text ?? '')));
    // Hours alone are already in the slots: only what they leave out is worth showing.
    const isPlain = ahead.every(({ slot, words }) => slot.start.length > 10 && !words.includes('('));
    const words = [...new Set(ahead.map((session) => session.words).filter(Boolean))].join(' · ');
    return {
      key: url.split('/').at(-1)!,
      type: isRace ? 'race' : /\bmarket$/i.test(name) ? 'market' : 'event',
      tags: tagsOf(`${name}. ${text} ${venue[0]}`, category, isRace),
      name,
      summary: text,
      place: placeOf(venue),
      time: { kind: 'dated', slots: ahead.map(({ slot }) => slot) },
      price: priceOf(plainText(facts.get('Ticket Type')), text),
      details: {
        ...(venue.length > 2 && venue[1] !== townOf(venue) && { Adresse: venue[1]! }),
        ...(!isPlain && { Horaires: words || 'À vérifier : le site ne les donne pas' }),
      },
      url,
      officialUrl: webAddress(plainText(/<a href="([^"]+)"[^>]*>View event site</.exec(html)?.[1])),
    };
  },
});

/** What stands under the title: « Date & Time », « Location », « Ticket Type », still in HTML. */
function factsOf(html: string): Map<string, string> {
  const facts = html.matchAll(
    /class="event-detail__meta-label[^>]*>([^<]*)<\/h2>\s*<p class="event-detail__meta-value[^>]*>(.*?)<\/p>/gs,
  );
  return new Map([...facts].map(([, label, value = '']) => [plainText(label) ?? '', value]));
}

const textsOf = (html = '') =>
  [...html.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map(([, text]) => plainText(text)).filter((text) => text !== null);

/** Venue, then street, suburb and town, one per line. */
const linesOf = (html = '') => html.split(/&#xA;|\n/i).map(plainText).filter((line) => line !== null);

/**
 * « 2nd Jun, 2030 - 1:00pm - 3:30pm », « Tuesday 4 June 2030, 1pm–3pm (rain or shine) ». `words` is what
 * follows the day.
 */
function sessionOf(text: string): { day: string; slot: Slot; words: string } {
  const [, date = '', month = '', year = '', rest = ''] =
    /^(?:\w+day,? )?(\d{1,2})(?:st|nd|rd|th)? ([a-z]+),? (\d{4})\b[\s,–-]*(.*)$/i.exec(text) ?? [];
  const number = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
  if (!number || SECOND_DATE.test(rest)) throw new Error(`date illisible : « ${text} »`);
  const day = `${year}-${String(number).padStart(2, '0')}-${date.padStart(2, '0')}`;
  return { day, slot: slotOn(day, hoursInText(rest.replace(/\([^)]*\)/g, '').trim())), words: rest };
}

/** The site only says « Free » or « Paid ». The amount for an adult is sometimes in the text, next to other prices. */
function priceOf(ticket: string | null, text: string | null): Draft['price'] {
  if (ticket === 'Free') return { kind: 'free' };
  const adult = priceInText([...(text ?? '').matchAll(/\badults?:? \$[\d.,]+/gi)].join(' '));
  if (adult.kind === 'paid') return adult;
  return ticket === 'Paid' ? { kind: 'paid', min: null, max: null } : { kind: 'unknown' };
}

/** Some pages have no category: the words then say what it is. */
function tagsOf(words: string, category: string | null, isRace: boolean): Tag[] {
  if (isRace) return ['official-race', ...(/\b(trail run|ultra-trail)/i.test(words) ? ['trail' as const] : [])];
  const tags: (Tag | undefined)[] = [TAGS_BY_CATEGORY.get(category ?? '')];
  if (category === null || category === SPORT) {
    if (/\b(speedway|nationals|championships?|elite competition)\b/i.test(words)) tags.push('spectator-sport');
  }
  if (category !== SPORT && /\bfestival\b/i.test(words)) tags.push('festival');
  if (category === null && /\btheatre\b/i.test(words)) tags.push('theatre');
  if (category === 'Lifestyle and Community' && /\bexhibition\b/i.test(words)) tags.push('exhibition');
  return [...new Set(tags.filter((tag) => tag !== undefined))];
}

/** Last line of an address. A venue alone is in town. */
const townOf = (venue: string[]) => (venue.length > 1 ? venue.at(-1)!.replace(/\s*\d{4}$/, '') : 'Rotorua');

function placeOf(venue: string[]): Draft['place'] {
  const town = townOf(venue);
  const name = venue[0] ?? town;
  return { name: name.includes(town) ? name : `${name}, ${town}`, near: town, region: 'Bay of Plenty' };
}
