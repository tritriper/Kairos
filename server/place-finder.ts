/** A town, suburb, locality or island of the official list. */
export interface PlaceName {
  name: string;
  /** LINZ feature type: City, Town, Suburb… */
  kind: string;
  /** No longer in use. Good for a search, never to win over a current name. */
  isFormer: boolean;
  /** Councils it belongs to, such as « Tasman District ». */
  districts: string[];
  lat: number;
  lon: number;
}

/** Areas used by event sites, with the councils they cover. A council's own name works without being here. */
const AREAS: Record<string, string[]> = {
  northland: ['far north', 'whangarei', 'kaipara'],
  'bay of islands': ['far north'],
  waikato: [
    'waikato', 'hamilton', 'waipa', 'matamata piako', 'hauraki', 'thames coromandel', 'south waikato', 'otorohanga',
    'waitomo', 'taupo',
  ],
  coromandel: ['thames coromandel', 'hauraki'],
  'bay of plenty': ['western bay of plenty', 'tauranga', 'rotorua', 'whakatane', 'kawerau', 'opotiki', 'taupo'],
  tairawhiti: ['gisborne'],
  eastland: ['gisborne', 'wairoa', 'opotiki'],
  'hawkes bay': ['napier', 'hastings', 'central hawkes bay', 'wairoa'],
  taranaki: ['new plymouth', 'stratford', 'south taranaki'],
  manawatu: ['manawatu', 'palmerston north', 'horowhenua', 'tararua', 'rangitikei'],
  'manawatu whanganui': [
    'manawatu', 'palmerston north', 'horowhenua', 'tararua', 'rangitikei', 'whanganui', 'ruapehu',
  ],
  wellington: [
    'wellington', 'porirua', 'lower hutt', 'upper hutt', 'kapiti coast', 'masterton', 'carterton', 'south wairarapa',
  ],
  kapiti: ['kapiti coast'],
  'hutt valley': ['lower hutt', 'upper hutt'],
  wairarapa: ['masterton', 'carterton', 'south wairarapa'],
  nelson: ['nelson', 'tasman'],
  'nelson tasman': ['nelson', 'tasman'],
  'west coast': ['buller', 'grey', 'westland'],
  canterbury: [
    'christchurch', 'selwyn', 'waimakariri', 'hurunui', 'kaikoura', 'ashburton', 'timaru', 'mackenzie', 'waimate',
    'waitaki',
  ],
  'north canterbury': ['hurunui', 'waimakariri'],
  'mid canterbury': ['ashburton'],
  'south canterbury': ['timaru', 'mackenzie', 'waimate'],
  otago: ['dunedin', 'clutha', 'central otago', 'queenstown lakes', 'waitaki'],
  'central otago': ['central otago', 'queenstown lakes'],
  queenstown: ['queenstown lakes'],
  wanaka: ['queenstown lakes'],
  southland: ['southland', 'gore', 'invercargill'],
  fiordland: ['southland'],
};

/** Everyday names that the official list spells differently. */
const ALIASES: Record<string, string> = {
  chch: 'christchurch',
  tekapo: 'lake tekapo',
  'stewart island': 'stewart island rakiura',
  waiheke: 'waiheke island',
  wanganui: 'whanganui',
  'manawatu wanganui': 'manawatu whanganui',
};

/** Towns that the list calls « Locality », like the few houses elsewhere that share their name. */
const WELL_KNOWN: Record<string, string> = {
  karamea: 'buller',
  oxford: 'waimakariri',
  shannon: 'horowhenua',
  waitangi: 'far north',
  whitianga: 'thames coromandel',
};

/** Same name less than this far apart: the same place listed twice. */
const SAME_PLACE_KM = 10;
/** « Kumeū, Auckland »: how far the first may be from the second. */
const NEARBY_KM = 50;

/** Finds a town by its exact name. Two possible answers count as none: a wrong position is worse than a refusal. */
export class PlaceFinder {
  readonly #byName = new Map<string, PlaceName[]>();
  readonly #areas = new Map(Object.entries(AREAS).map(([name, districts]) => [name, new Set(districts)]));

  constructor(places: PlaceName[]) {
    for (const place of places) {
      // « Franz Josef/Waiau », « Great Barrier Island (Aotea Island) »: each half is a name.
      for (const key of new Set([place.name, ...place.name.split(/[/()]/)].map(simplify))) {
        if (key) this.#byName.set(key, [...(this.#byName.get(key) ?? []), place]);
      }
      for (const district of place.districts.map(councilName)) {
        if (!this.#areas.has(district)) this.#areas.set(district, new Set([district]));
      }
    }
  }

  /**
   * Place named by a town, or by an address from the most to the least precise: « Town Hall, Riccarton, Christchurch ».
   * Returns the reason, in French, when it cannot tell.
   */
  find(address: string, region?: string): PlaceName | string {
    let zone: Zone | null = null;
    if (region !== undefined) {
      const districts = this.#area(simplify(region));
      if (!districts) return `région inconnue : « ${region} »`;
      zone = { districts, center: null };
    }
    let found: PlaceName | null = null;
    let problem = `ville introuvable : « ${address} »`;
    for (const part of address.split(/[,;()\n]/).toReversed()) {
      const name = simplify(part.replace(/\b\d{4}\s*$/, ''));
      if (!name || COUNTRY.has(name)) continue;
      const area = this.#area(name);
      const outcome = this.#pick(name, area, zone);
      if (outcome !== null && outcome !== 'several') {
        found = outcome;
        zone = { districts: area ?? new Set(outcome.districts.map(councilName)), center: outcome };
      } else if (outcome === 'several') {
        if (!found) problem = `plusieurs lieux possibles : « ${part.trim()} »`;
      } else if (area && !found) {
        problem = `région, pas ville : « ${part.trim()} »`;
        const shared = zone && common(area, zone.districts);
        zone = { districts: shared?.size ? shared : area, center: null };
      }
      // Without a known town or region, what comes before is a venue: its name may be that of a far-away village.
      if (!zone) break;
    }
    return found ?? problem;
  }

  #area(name: string): Set<string> | undefined {
    return this.#areas.get(ALIASES[name] ?? name) ?? this.#areas.get(councilName(name));
  }

  #pick(name: string, area: Set<string> | undefined, zone: Zone | null): PlaceName | 'several' | null {
    const short = name.replace(/ (central|cbd|city centre|city|township|town|village)$/, '');
    const all = [ALIASES[name] ?? name, short].map((key) => this.#byName.get(key)).find(Boolean) ?? [];
    const inZone = all.filter((place) => {
      if (zone && !isInside(place, zone)) return false;
      // « Northland » is also a suburb of Wellington, « Marlborough » one of Auckland: the region is meant.
      const meansArea = area && (!zone || common(area, zone.districts).size > 0);
      return !meansArea || short !== name || rank(place) <= TOWN;
    });
    const known = inZone.find((place) => place.districts.some((district) => councilName(district) === WELL_KNOWN[name]));
    if (known) return known;
    const best = inZone.toSorted((a, b) => rank(a) - rank(b))[0];
    if (!best) return null;
    const isClear = inZone.every((other) => isObvious(best, other) || distanceKm(best, other) < SAME_PLACE_KM);
    return isClear ? best : 'several';
  }
}

/** Where the next name must be: in these councils, or near this place. */
interface Zone {
  districts: Set<string>;
  center: PlaceName | null;
}

const COUNTRY = new Set(['new zealand', 'nz', 'aotearoa', 'aotearoa new zealand', 'north island', 'south island']);

const TOWN = 1;
const RANKS = new Map([['City', 0], ['Town', TOWN], ['Suburb', 2]]);
const rank = (place: PlaceName) => (place.isFormer ? undefined : RANKS.get(place.kind)) ?? 3;

/** A city hides its namesakes; a town hides localities, but not a suburb: Richmond is both. */
const isObvious = (best: PlaceName, other: PlaceName) =>
  rank(best) === 0 ? rank(other) > 0 : rank(best) === TOWN && rank(other) === 3;

const isInside = (place: PlaceName, { districts, center }: Zone) =>
  place.districts.some((district) => districts.has(councilName(district))) ||
  (center !== null && distanceKm(place, center) < NEARBY_KM);

const common = (a: Set<string>, b: Set<string>) => new Set([...a].filter((name) => b.has(name)));

const councilName = (name: string) => simplify(name).replace(/ (district|city|territory|region)$/, '');

/** Without case, accents, macrons or punctuation; « Mt » and « St » in full. */
function simplify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\p{M}'’‘]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^mt /, 'mount ')
    .replace(/^st /, 'saint ');
}

type Position = Pick<PlaceName, 'lat' | 'lon'>;

/** Good enough at the scale of a country. */
export function distanceKm(a: Position, b: Position): number {
  const degree = 111.2;
  const east = (((a.lon - b.lon + 540) % 360) - 180) * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(a.lat - b.lat, east) * degree;
}
