import type { Opportunity } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { walkLength } from '../../shared/walk-length.ts';
import { readLayer } from '../arcgis.ts';
import { defineSource, plainText, type ReadContext } from '../source.ts';
import { readWalkTime, type Route } from './time.ts';

/** A walk of the layer, with what its own page says: only what we use. */
export interface Walk {
  guid: string;
  /** Middle of the track. */
  position: { lat: number; lon: number } | null;
  /** Null when it could not be read. */
  page: WalkPage | null;
}

interface WalkPage {
  name: string | null;
  introduction: string | null;
  /** « Wānaka area ». */
  area: string | null;
  region: string | null;
  route: Route;
  distance: string | null;
  isForWalking: boolean;
  time: string | null;
  /** « Grade 2: Moderate ». */
  grade: string | null;
  season: string | null;
  dogs: string | null;
  biking: string | null;
}

interface Feature {
  geometry: { coordinates: [number, number] } | null;
  properties: { EPISERVERGUID: string };
}

const SITE = 'https://www.doc.govt.nz';
const COPYRIGHT = `${SITE}/footer-links/copyright/`;
const LAYER =
  'https://services1.arcgis.com/3JjYDyG3oajxU6HO/ArcGIS/rest/services/DOC_WebsiteWalkingandTrampingPts_DTO/FeatureServer/0';
/** Pages taken down before the layer knows, broken for days, or lost by the network. More means the site has moved or is down. */
const MAX_MISSING_PAGES = 30;

const GRADES = new Map([
  ['Easy', 'Facile'], ['Moderate', 'Modéré'], ['Intermediate', 'Intermédiaire'], ['Advanced', 'Avancé'], ['Expert', 'Expert'],
]);
const ROUTES = new Map<string, Exclude<Route, null>>([
  ['Loop', 'loop'], ['One way', 'one-way'], ['Return via same track', 'return'],
]);
const ROUTE_NAMES = { loop: 'Boucle', 'one-way': 'Traversée', return: 'Aller-retour' };

export default defineSource<Walk>({
  id: 'doc-walks',
  name: 'Department of Conservation',
  title: 'DOC, randos',
  site: SITE,
  gives: 'Les randos et balades du DOC dans tout le pays, avec distance, durée, niveau et restrictions de saison.',
  status: 'automatic',
  terms: [
    {
      quote:
        'the material on this website is Crown Copyright and can be reused under the terms of the Creative Commons Attribution 4.0 International Licence (CC BY 4.0).',
      url: COPYRIGHT,
    },
    {
      quote: 'In all cases, the material must be reproduced accurately and not be used in a misleading context.',
      url: COPYRIGHT,
    },
  ],
  // One page per walk, about 1,300 of them: 25 minutes.
  everyHours: 24 * 7,
  validDays: 30,

  async *read(context) {
    // The whole list before the pages: it could change in between.
    const features: Feature[] = [];
    for await (const feature of readLayer<Feature>(LAYER, context)) {
      features.push(feature);
      if (features.length === context.limit) break;
    }
    const failed: Feature[] = [];
    let missing = 0;
    // A page that fails has a second chance once the others are read.
    for (const queue of [features, failed]) {
      for (const feature of queue) {
        const guid = feature.properties.EPISERVERGUID.replaceAll('-', '').toLowerCase();
        const page = await fetchPage(guid, context.fetch).catch((error: Error) => {
          if (context.signal.aborted || !isPassing(error)) throw error;
          if (queue === features && (missing += 1) > MAX_MISSING_PAGES) throw error;
          return null;
        });
        if (!page && queue === features) {
          failed.push(feature);
          continue;
        }
        const [lon, lat] = feature.geometry?.coordinates ?? [];
        yield { guid, position: lat !== undefined && lon !== undefined ? { lat, lon } : null, page };
      }
    }
  },

  map({ guid, position, page }) {
    // Counted as refused, so that *Sources* shows it.
    if (!page) throw new Error('la page ne répond pas');
    // A few tracks of the layer are for bikes or kayaks only.
    if (!page.isForWalking) return null;
    if (!page.name) throw new Error('la page ne donne pas le nom');
    if (!position) throw new Error('la couche ne donne pas la position');

    const km = readLength(page.distance, page.route);
    const time = page.time === null ? null : readWalkTime(page.time, page.route, km);
    const details: Record<string, string | number> = {};
    const add = (label: string, value: string | number | null | undefined) => {
      if (value) details[label] = value;
    };
    add('Distance (km)', km);
    if (km === null) add('Distance annoncée', page.distance);
    add('Parcours', page.route && ROUTE_NAMES[page.route]);
    add('Niveau DOC', page.grade && gradeInFrench(page.grade));
    add('Durée annoncée', page.time);
    add('À savoir sur la durée', page.time === null ? null : time ? time.note : 'À vérifier');
    add('Selon la saison', page.season);
    add('Chiens', page.dogs);
    add('VTT', page.biking);

    // This address never changes, and it is the one that the walks gathered by hand have.
    const url = `${SITE}/link/${guid}.aspx`;
    return {
      key: guid,
      type: 'walk',
      tags: tagsOf(km, time?.minutes ?? null, page.time),
      name: page.name,
      summary: page.introduction,
      // Only the middle of the track is known, not where it starts.
      place: { name: [page.area, page.region].filter(Boolean).join(', ') || page.name, ...position, exact: false },
      time: { kind: 'daylight', alertsUrl: url },
      minutes: time?.minutes ?? null,
      details,
      url,
    };
  },
});

/** « Grade 2: Moderate Grade 4: Advanced », when the page describes several tracks. */
const gradeInFrench = (text: string) =>
  text
    .replace('Wheelchair accessible short walk', 'Accessible en fauteuil roulant')
    .replace(/\s*Grade \d: (\w+)/g, (_, grade: string) => `, ${GRADES.get(grade) ?? grade}`)
    .replace(/^, /, '');

function tagsOf(km: number | null, minutes: Opportunity['minutes'], announced: string | null): Tag[] {
  if (!minutes && /\bdays\b/i.test(announced ?? '')) return ['multi-day-walk'];
  const length = walkLength(km, minutes);
  return length === null ? [] : [length];
}

/** Whether the other pages may still answer: this one is gone or broken, or the network failed. A refusal is for all of them. */
const isPassing = ({ cause, name }: Error) =>
  typeof cause === 'number' ? cause === 404 || cause === 410 || cause >= 500 : name === 'TypeError' || name === 'TimeoutError';

/** « 16 km », « 430 m », « 6 km one way »: length of the whole walk. Null when there are several, or when it says more. */
function readLength(text: string | null, route: Route): number | null {
  const found = /^([\d.]+)\s*(km|m)(?: total)?(?: (one way|return(?: via same track)?|loop))?$/i.exec(text ?? '');
  if (!found) return null;
  const km = Number(found[1]) / (found[2]!.toLowerCase() === 'm' ? 1000 : 1);
  const isOneWay = found[3]?.toLowerCase() === 'one way';
  if (isOneWay && route === null) return null;
  const isHalf = isOneWay && route === 'return';
  return Number.isFinite(km) ? Math.round(km * (isHalf ? 2 : 1) * 100) / 100 : null;
}

async function fetchPage(guid: string, fetch: ReadContext['fetch']): Promise<WalkPage> {
  const html = await (await fetch(`${SITE}/link/${guid}.aspx`)).text();
  const start = html.indexOf('doc-key-details');
  if (start < 0) throw new Error(`Page sans description de sentier : ${guid}`);
  return readPage(html, html.slice(start, html.indexOf('doc-standard-overview__right-column', start)));
}

const first = (text: string, pattern: RegExp) => plainText(pattern.exec(text)?.[1]);

/** `facts` is the part with the icons: distance, time, season, dogs, bikes. */
function readPage(html: string, facts: string): WalkPage {
  const blocks = [...facts.matchAll(/<doc-single-category(.*?)>\s*<template #description>(.*?)<\/template>/gs)].map(
    ([, head = '', body = '']) => ({
      header: first(head, /\bheader="([^"]*)"/),
      category: first(head, /category-name="([^"]*)"/),
      icon: first(head, /\bicon="([^"]*)"/),
      body,
    }),
  );
  const block = (header: string) => blocks.find((one) => one.header === header);
  const length = blocks.find(({ category, icon }) => category === 'DistanceType' || icon === 'distance');
  const walking = block('Walking and tramping');
  const biking = block('Mountain biking');
  return {
    name: first(html, /<meta property="og:title" content="([^"]*)"/),
    introduction: first(html, /<doc-introduction-text>(.*?)<\/doc-introduction-text>/s),
    area: first(html, /class="where-park"[^>]*>(.*?)<\/a>/s),
    region: first(html, /class="where-region"[^>]*>(.*?)<\/a>/s),
    route: ROUTES.get(length?.icon ?? '') ?? null,
    distance: first(length?.body ?? '', /<strong>(.*?)<\/strong>/s),
    isForWalking: walking !== undefined,
    time: first(walking?.body ?? '', /<span>(.*?)<\/span>/s),
    grade: first(walking?.body ?? '', /<a\b[^>]*>(.*?)<\/a>/s),
    season: plainText(block('Seasonal restrictions')?.body),
    // The same link to the general rules is on every page.
    dogs: plainText(block('Dog access')?.body.replace(/<a\b.*?<\/a>/gs, '')),
    biking: plainText(biking?.body),
  };
}
