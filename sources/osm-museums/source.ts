import { simplify } from '../../shared/place-name.ts';
import { defineSource, webAddress } from '../source.ts';

/** An object of the OpenStreetMap database: only what we use. */
export interface MapObject {
  /** A point: the middle of a building. */
  geometry: { coordinates: [number, number] };
  properties: { osm_type: 'N' | 'W' | 'R'; osm_id: number; tags: Record<string, string> };
}

const SERVICE = 'https://postpass.geofabrik.de/api/interpreter';
/** Around New Zealand without the Chathams, on the other side of the date line. */
const QUERY = `SELECT osm_type, osm_id, tags, ST_PointOnSurface(geom) AS geom FROM postpass_pointpolygon
WHERE (tags @> '{"tourism":"museum"}' OR tags @> '{"tourism":"gallery"}') AND geom && ST_MakeEnvelope(166,-48,179,-34,4326)`;

const OBJECTS = { N: 'node', W: 'way', R: 'relation' };
/** Drawn twice: the building and a point in it. */
const SAME_PLACE_DEGREES = 0.003;

const KINDS: Record<string, string> = {
  aerospace: 'Aviation', agriculture: 'Agriculture', archaeological: 'Archéologie', art: 'Art', astronomy: 'Astronomie', car: 'Voitures',
  history: 'Histoire', local: 'Histoire locale', local_history: 'Histoire locale', maritime: 'Mer', military: 'Histoire militaire', nature: 'Nature',
  open_air: 'Plein air', railway: 'Trains', technology: 'Techniques', transport: 'Transports',
};
const WHEELCHAIR: Record<string, string> = { yes: 'Accessible', limited: 'En partie accessible', no: 'Pas accessible' };

export default defineSource<MapObject>({
  id: 'osm-museums',
  name: 'OpenStreetMap',
  title: 'OpenStreetMap, musées',
  site: 'https://www.openstreetmap.org',
  gives: 'Les musées et les galeries d’art connues de tout le pays, avec leurs horaires quand quelqu’un les a notés.',
  status: 'automatic',
  terms: [
    {
      quote: 'You are free to copy, distribute, transmit and adapt our data, as long as you credit OpenStreetMap and its contributors.',
      url: 'https://www.openstreetmap.org/copyright',
    },
  ],
  // One call for the whole country, to a service that asks for few of them.
  everyHours: 24 * 7,
  validDays: 30,

  async *read({ fetch }) {
    const answer = await (await fetch(SERVICE, { method: 'POST', body: new URLSearchParams({ data: QUERY }) })).json();
    if (!Array.isArray(answer?.features) || answer.features.length === 0) throw new Error('Réponse sans musées.');
    yield* onePerPlace((answer.features as MapObject[]).filter(isWanted));
  },

  map({ geometry, properties: { osm_type: type, osm_id: number, tags } }) {
    const url = `https://www.openstreetmap.org/${OBJECTS[type]}/${number}`;
    const [lon, lat] = geometry.coordinates;
    const town = tags['addr:city'] ?? tags['addr:hamlet'];
    const details: Record<string, string> = {};
    const add = (label: string, value: string | undefined) => {
      if (value) details[label] = value;
    };
    add('Genre', kindsOf(tags.museum));
    add('Entrée', tags.fee === 'donation' ? 'Don' : tags.charge);
    add('Fauteuil roulant', WHEELCHAIR[tags.wheelchair ?? '']);
    add('Horaires vérifiés le', tags['check_date:opening_hours']);
    return {
      key: `${OBJECTS[type]}-${number}`,
      type: 'museum',
      tags: ['exhibition'],
      name: tags.name!,
      place: town ? { name: town, lat, lon, exact: true } : { lat, lon },
      time: { kind: 'recurring', hours: tags.opening_hours?.trim() || null },
      price: tags.fee === 'no' ? { kind: 'free' } : tags.fee === 'yes' ? { kind: 'paid', min: null, max: null } : { kind: 'unknown' },
      details,
      url,
      officialUrl: webAddress((tags.website ?? tags['contact:website'])?.split(';')[0]),
    };
  },
});

/** Most galleries are shops: those that Wikidata knows are places to visit. */
const isWanted = ({ properties: { tags } }: MapObject) => Boolean(tags.name?.trim()) && (tags.tourism === 'museum' || 'wikidata' in tags);

const kindsOf = (text = '') => [...new Set(text.split(/[;,]/).flatMap((kind) => KINDS[kind.trim()] ?? []))].join(', ');

/** The one that says the most, when the same name is there twice. */
function onePerPlace(all: MapObject[]): MapObject[] {
  const byName = Map.groupBy(all, ({ properties }) => simplify(properties.tags.name!).replace(/^the /, ''));
  return [...byName.values()].flatMap((namesakes) =>
    namesakes
      .toSorted((a, b) => weightOf(b) - weightOf(a) || a.properties.osm_id - b.properties.osm_id)
      .reduce<MapObject[]>((kept, one) => (kept.some((other) => areClose(one, other)) ? kept : [...kept, one]), []));
}

const weightOf = ({ properties: { tags } }: MapObject) => Number('opening_hours' in tags) * 100 + Object.keys(tags).length;

const areClose = (a: MapObject, b: MapObject) =>
  a.geometry.coordinates.every((value, axis) => Math.abs(value - b.geometry.coordinates[axis]!) < SAME_PLACE_DEGREES);
