import { simplify, type PlaceName } from '../shared/place-name.ts';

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
  otorohanga: 'otorohanga',
  oxford: 'waimakariri',
  shannon: 'horowhenua',
  waitangi: 'far north',
  whitianga: 'thames coromandel',
};

/** Same name less than this far apart: the same place listed twice. */
const SAME_PLACE_KM = 10;
/** « Kumeū, Auckland »: how far the first may be from the second. */
const NEARBY_KM = 35;
/** A town gives its name to what is around it, unless there is a village right there. */
const TOWN_KM = 20;
const IN_TOWN_KM = 5;
const IN_VILLAGE_KM = 2.5;

/** Finds a town by its exact name. Two possible answers count as none: a wrong position is worse than a refusal. */
export class PlaceFinder {
  readonly #places: PlaceName[];
  readonly #byName = new Map<string, PlaceName[]>();
  readonly #areas = new Map(Object.entries(AREAS).map(([name, districts]) => [name, new Set(districts)]));

  constructor(places: PlaceName[]) {
    // « Wanganui » and « Whanganui » are both current: the everyday name we know as an alias is not the one to show.
    this.#places = places.filter((place) => !place.isFormer && !ALIASES[simplify(place.name)]);
    for (const place of places) {
      // « Franz Josef/Waiau », « Great Barrier Island (Aotea Island) »: each half is a name.
      for (const key of new Set([place.name, ...place.name.split(/[/()]/)].map(simplify))) {
        if (key) this.#byName.set(key, [...(this.#byName.get(key) ?? []), place]);
      }
      for (const district of councils(place)) {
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
      zone = { districts, center: null, isArea: true };
    }
    let found: PlaceName | null = null;
    let problem = `ville introuvable : « ${address} »`;
    for (const part of address.split(/[,;()\n]/).toReversed()) {
      const name = simplify(part.replace(/\b\d{4}\s*$/, ''));
      if (!name || COUNTRY.has(name)) continue;
      const area = this.#area(name);
      const outcome = this.#pick(name, area, zone);
      if (outcome === 'several') return `plusieurs lieux possibles : « ${part.trim()} »`;
      if (outcome) {
        found = outcome;
        zone = { districts: area ?? new Set(councils(outcome)), center: outcome, isArea: !!area };
      } else if (area && !(found && councils(found).some((council) => area.has(council)))) {
        // « Wairarapa, Wellington »: the region is not around the city, so the city is not the place.
        found = null;
        const shared = zone && common(area, zone.districts);
        zone = { districts: shared?.size ? shared : area, center: null, isArea: true };
        problem = `région, pas ville : « ${part.trim()} »`;
      } else if (!found) {
        // Anything before an unknown town is a venue: its name may be that of a far-away village.
        return `ville introuvable : « ${address} »`;
      }
    }
    return found ?? problem;
  }

  /** Name of the town around a position, or of the village where it is. A suburb only for want of anything else. */
  nameAt(point: Position): string | null {
    const closest = (places: PlaceName[], maxKm: number) =>
      places.map((place) => ({ name: place.name, km: distanceKm(place, point) })).filter(({ km }) => km <= maxKm).toSorted((a, b) => a.km - b.km)[0];
    const town = closest(this.#places.filter((place) => rank(place) <= TOWN), TOWN_KM);
    const village = town && town.km <= IN_TOWN_KM ? undefined : closest(this.#places.filter(({ kind }) => kind === 'Village' || kind === 'Locality'), IN_VILLAGE_KM);
    return (village ?? town ?? closest(this.#places, NEARBY_KM))?.name ?? null;
  }

  #area(name: string): Set<string> | undefined {
    return this.#areas.get(ALIASES[name] ?? name) ?? this.#areas.get(councilName(name));
  }

  #pick(name: string, area: Set<string> | undefined, zone: Zone | null): PlaceName | 'several' | null {
    const short = name.replace(/ (central|cbd|city centre|city|township|town|village)$/, '');
    const all = [ALIASES[name] ?? name, short].map((key) => this.#byName.get(key)).find(Boolean) ?? [];
    const inZone = all.filter((place) => !zone || isInside(place, zone));
    const known = inZone.find((place) => councils(place).includes(WELL_KNOWN[name] ?? ''));
    if (known) return known;
    // « Northland » is also a suburb of Wellington, « Marlborough » one of Auckland: the region is meant.
    const meansArea = area && (!zone || common(area, zone.districts).size > 0) && short === name;
    const possible = inZone.filter((place) => !meansArea || rank(place) <= TOWN);
    const best = possible.toSorted((a, b) => rank(a) - rank(b))[0];
    if (best) {
      const isClear = possible.every((other) => isObvious(best, other) || distanceKm(best, other) < SAME_PLACE_KM);
      return isClear ? best : 'several';
    }
    // « Homebush, Wellington »: a venue in the city, or a village at the other end of the region.
    const mayBeFar = zone?.center && zone.isArea && !meansArea;
    return mayBeFar && all.some((place) => !place.isFormer && isCovered(place, zone)) ? 'several' : null;
  }
}

/** Where the next name must be: near the place already found, or in these councils when there is none yet. */
interface Zone {
  districts: Set<string>;
  center: PlaceName | null;
  /** The name that made this zone is that of a region or a council, not only of a town. */
  isArea: boolean;
}

const COUNTRY = new Set([
  'new zealand', 'nz', 'aotearoa', 'aotearoa new zealand', 'north island', 'south island', 'te ika a maui',
  'te waipounamu',
]);

const TOWN = 1;
const RANKS = new Map([['City', 0], ['Town', TOWN], ['Suburb', 2]]);
const rank = (place: PlaceName) => (place.isFormer ? undefined : RANKS.get(place.kind)) ?? 3;

/** A city hides its namesakes; a town hides localities, but not a suburb: Richmond is both. */
const isObvious = (best: PlaceName, other: PlaceName) =>
  rank(best) === 0 ? rank(other) > 0 : rank(best) === TOWN && rank(other) === 3;

/** Around a town, only another town may be far: « Masterton, Wellington ». */
const isInside = (place: PlaceName, zone: Zone) =>
  zone.center
    ? distanceKm(place, zone.center) < NEARBY_KM || (rank(place) <= TOWN && isCovered(place, zone))
    : isCovered(place, zone);

const isCovered = (place: PlaceName, zone: Zone) => councils(place).some((council) => zone.districts.has(council));

const common = (a: Set<string>, b: Set<string>) => new Set([...a].filter((name) => b.has(name)));

const councils = (place: PlaceName) => place.districts.map(councilName);

const councilName = (name: string) => simplify(name).replace(/ (district|city|territory|region)$/, '');

type Position = Pick<PlaceName, 'lat' | 'lon'>;

/** Good enough at the scale of a country. */
export function distanceKm(a: Position, b: Position): number {
  const degree = 111.2;
  const east = (((a.lon - b.lon + 540) % 360) - 180) * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(a.lat - b.lat, east) * degree;
}
