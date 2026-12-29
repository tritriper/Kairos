import { toNzLocal } from '../../shared/nz-time.ts';
import type { Draft } from '../../shared/opportunity.ts';
import { defineSource, plainText, type ReadContext } from '../source.ts';

/** A club, from the data its page holds for search engines. Its e-mail address is there too: never keep it. */
export interface Club {
  slug: string;
  name: string;
  description: string;
  address: { addressLocality?: string; addressRegion?: string };
  geo: { latitude: number; longitude: number } | null;
  /** The runs of the next weeks, 25 at most. None for a club that only describes its habits. */
  runs: Run[];
}

interface Run {
  /** With its offset. The site never gives an end. */
  startDate: string;
  eventStatus: string;
  description: string;
  venue: string | null;
}

/** Something in the data of a page: a club, a run, the site itself… */
interface Thing {
  '@id'?: string;
  '@type': string;
  [field: string]: unknown;
}

const SITE = 'https://nzclubs.co.nz';
/** One page can stay in error for days: it must not hold back the others. More means the site is down. */
const MAX_BROKEN_PAGES = 5;

export default defineSource<Club>({
  id: 'nz-clubs',
  name: 'NZ Clubs',
  site: SITE,
  gives: 'Les courses sociales de chaque semaine : parkruns du samedi matin et clubs de course à pied, avec leurs prochains rendez-vous.',
  status: 'automatic',
  terms: [
    {
      quote: 'The site’s branding, layout, and original text belong to us or our licensors. Clubs and partners retain rights in their own listings and media',
      url: `${SITE}/terms`,
    },
    // The runs shown by NZ Clubs come from there. Its terms do not cover this site, but the maintainer must know.
    {
      quote: 'You may not scrape, spider, or otherwise harvest data from our website.',
      url: 'https://thecommunity.co.nz/terms/',
    },
  ],
  askFirst: 'Leur demander d’abord : le site d’où viennent les dates interdit la lecture par un programme.',
  // About a hundred pages.
  everyHours: 24 * 7,
  validDays: 30,

  async *read({ fetch, limit }) {
    const list = await (await fetch(`${SITE}/running`)).text();
    const slugs = [...new Set([...list.matchAll(/href="\/clubs\/([\w-]+)"/g)].map(([, slug]) => slug!))];
    const announced = Number(/>Clubs \((\d+)\)</.exec(list.replaceAll('<!-- -->', ''))?.[1]);
    if (!(announced > 0) || slugs.length < announced) {
      throw new Error(`Liste incomplète : ${slugs.length} clubs lus, ${announced || 'aucun'} annoncés.`);
    }
    let broken = 0;
    for (const slug of slugs.slice(0, limit ?? slugs.length)) {
      try {
        yield await fetchClub(slug, fetch);
      } catch (error) {
        const isBroken = [404, 410, 500].includes((error as Error).cause as number);
        if (!isBroken || (broken += 1) > MAX_BROKEN_PAGES) throw error;
      }
    }
  },

  map({ slug, name, description, address, geo, runs }) {
    const planned = runs.filter(({ eventStatus }) => !/Cancelled|Postponed/.test(eventStatus));
    const venues = [...new Set(planned.flatMap(({ venue }) => venue ?? []))];
    // The sheet that gathers all the parkruns, under one false address: a club is never in two places at once.
    const starts = [...new Set(planned.map(({ startDate }) => toNzLocal(startDate)))].toSorted();
    const meetings = new Set(planned.flatMap(({ startDate, venue }) => (venue ? `${startDate} ${venue}` : [])));
    if (meetings.size > starts.length) return null;

    const region = address.addressRegion ?? null;
    // Some addresses begin at the number of the street.
    const town = /[a-z]/i.test(address.addressLocality ?? '') ? address.addressLocality! : null;
    const placeName = [...new Set([town, region])].filter((part) => part !== null).join(', ');
    if (!placeName) throw new Error('la page ne donne pas la ville');
    const isParkrun = /\bparkrun\b/i.test(name);
    return {
      key: slug,
      type: 'race',
      tags: ['social-run'],
      name,
      summary: plainText(description),
      // The position of the club, not always the place where it runs.
      place: geo
        ? { name: placeName, lat: geo.latitude, lon: geo.longitude, exact: false }
        : { name: placeName, near: placeName, ...(region && { region }) },
      time: starts.length > 0
        ? { kind: 'dated', slots: starts.map((start) => ({ start, end: null })) }
        : { kind: 'recurring', hours: null },
      price: isParkrun && [description, ...planned.map((run) => run.description)].some((text) => /\bfree\b/i.test(text)) ? { kind: 'free' } : { kind: 'unknown' },
      details: {
        ...(venues.length > 0 && { 'Rendez-vous': venues.join(' ; ') }),
        ...(isParkrun && { Distances: '5 km' }),
      },
      url: `${SITE}/clubs/${slug}`,
    } satisfies Draft;
  },
});

async function fetchClub(slug: string, fetch: ReadContext['fetch']): Promise<Club> {
  const things = readThings(await (await fetch(`${SITE}/clubs/${slug}`)).text());
  const club = things.find((thing) => thing['@id']?.endsWith('#club')) as Partial<Club> | undefined;
  if (!club?.name) throw new Error(`Page de club pas comprise : ${slug}. Le site a peut-être changé.`);
  const runs = things.filter((thing) => thing['@type'] === 'Event').map((thing) => {
    const { startDate, eventStatus, description, location } = thing as Thing & Run & { location?: { name?: string } };
    return { startDate, eventStatus: eventStatus ?? '', description: description ?? '', venue: plainText(location?.name) };
  });
  return { slug, name: club.name, description: club.description ?? '', address: club.address ?? {}, geo: club.geo ?? null, runs };
}

function readThings(html: string): Thing[] {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(([, json]) => {
    const data = JSON.parse(json!);
    return data['@graph'] ?? [data];
  });
}
