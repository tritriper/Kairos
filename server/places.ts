import { z } from 'zod';
import type { PlaceName } from '../shared/place-name.ts';
import type { ReadContext } from '../sources/source.ts';
import { PlaceFinder } from './place-finder.ts';
import { messageOf } from './reader.ts';
import type { Store } from './store.ts';

const DAY_MS = 86_400_000;
const REFRESH_DAYS = 30;
const RETRY_DAYS = 1;

const LAYER =
  'https://services.arcgis.com/xdsHIIxuCWByZiCB/ArcGIS/rest/services/LINZ_NZ_Place_Names/FeatureServer/0/query';
const KINDS = ['City', 'Town', 'Village', 'Suburb', 'Locality', 'Place', 'Island'];
const WHERE = `feat_type IN (${KINDS.map((kind) => `'${kind}'`).join(',')})`;
const PAGE_SIZE = 2000;

const countSchema = z.object({ count: z.int().positive() });
const pageSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }).nullable(),
      properties: z.object({
        name: z.string(),
        feat_type: z.string(),
        status: z.string().nullable(),
        territorial_authority: z.string().nullable(),
      }),
    }),
  ),
});

interface Current {
  places: PlaceName[];
  finder: PlaceFinder;
  refreshAt: number;
}

/** The official place names of New Zealand (LINZ), fetched when first needed, then kept in the database. */
export class Places {
  readonly #store: Store;
  #current: Current | null = null;

  constructor(store: Store) {
    this.#store = store;
  }

  /** Finds the position of a town. */
  async finder(fetch: ReadContext['fetch'], now?: number): Promise<PlaceFinder> {
    return (await this.#load(fetch, now)).finder;
  }

  /** The whole list, for the page: nobody waits for a new one when there is an old one. */
  async list(fetch: ReadContext['fetch'], now?: number): Promise<PlaceName[]> {
    const old = this.#kept();
    const loading = this.#load(fetch, now);
    return (old ?? (await loading)).places;
  }

  /** An old list is better than none; without any, throws. */
  async #load(fetch: ReadContext['fetch'], now = Date.now()): Promise<Current> {
    const kept = this.#kept();
    if (kept && now < kept.refreshAt) return kept;
    try {
      const places = await download(fetch);
      this.#store.savePlaceNames(new Date(now).toISOString(), places);
      return this.#use(places, now + REFRESH_DAYS * DAY_MS);
    } catch (error) {
      if (!this.#current) throw new Error(`Liste des lieux indisponible : ${messageOf(error)}`, { cause: error });
      console.error(`place names: kept the old list: ${messageOf(error)}`);
      this.#current.refreshAt = now + RETRY_DAYS * DAY_MS;
      return this.#current;
    }
  }

  #kept(): Current | null {
    const saved = this.#current ? null : this.#store.placeNames();
    return saved ? this.#use(saved.places, Date.parse(saved.readAt) + REFRESH_DAYS * DAY_MS) : this.#current;
  }

  #use(places: PlaceName[], refreshAt: number): Current {
    this.#current = { places, finder: new PlaceFinder(places), refreshAt };
    return this.#current;
  }
}

async function download(fetch: ReadContext['fetch']): Promise<PlaceName[]> {
  const ask = async <T extends z.ZodType>(schema: T, query: Record<string, string>): Promise<z.output<T>> => {
    const response = await fetch(`${LAYER}?${new URLSearchParams({ where: WHERE, ...query })}`);
    const answer = await response.json();
    // ArcGIS answers 200 with an `error` object when the query fails.
    if (answer?.error) throw new Error(answer.error.message ?? 'erreur sans message');
    return schema.parse(answer);
  };
  const { count } = await ask(countSchema, { returnCountOnly: 'true', f: 'json' });
  const places: PlaceName[] = [];
  let received = 0;
  while (received < count) {
    const { features } = await ask(pageSchema, {
      outFields: 'name,feat_type,status,territorial_authority',
      // Not `crd_latitude`: it is rounded to the degree for hundreds of names. The geometry never is.
      outSR: '4326',
      orderByFields: 'name_id',
      resultOffset: String(received),
      resultRecordCount: String(PAGE_SIZE),
      f: 'geojson',
    });
    if (features.length === 0) throw new Error(`${received} lieux reçus sur ${count}`);
    received += features.length;
    for (const { geometry, properties: p } of features) {
      // A few small islands have none.
      if (!geometry) continue;
      const [lon, lat] = geometry.coordinates;
      places.push({
        name: p.name,
        kind: p.feat_type,
        isFormer: /replaced|discontinued/i.test(p.status ?? ''),
        districts: p.territorial_authority?.split(', ') ?? [],
        lat,
        lon,
      });
    }
  }
  return places;
}
