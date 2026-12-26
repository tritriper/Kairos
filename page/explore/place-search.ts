import MiniSearch from 'minisearch';
import { simplify, type PlaceName } from '../../shared/place-name.ts';
import { distance } from './select.ts';

/** A city is more often meant than the three houses that share its name. */
const WEIGHTS: Record<string, number> = { City: 4, Town: 3, Village: 2, Suburb: 1.5, Island: 1.2 };
const FORMER_WEIGHT = 0.5;
/** Same name less than this far apart: the same place listed twice. */
const SAME_PLACE_KM = 10;
const MAX_RESULTS = 8;

export type PlaceSearch = (text: string) => PlaceName[];

/** Finds places by the beginning of their name, whatever the accents and with a letter wrong or missing. */
export function placeSearch(places: PlaceName[]): PlaceSearch {
  const weights = places.map((place) => (place.isFormer ? FORMER_WEIGHT : (WEIGHTS[place.kind] ?? 1)));
  const index = new MiniSearch<{ id: number; name: string }>({
    fields: ['name'],
    tokenize: (text) => simplify(text).split(' '),
    searchOptions: {
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.2 : false),
      boostDocument: (id) => weights[id as number]!,
    },
  });
  // « teanau » finds Te Anau.
  index.addAll(places.map(({ name }, id) => ({ id, name: `${name} ${simplify(name).replaceAll(' ', '')}` })));

  return (text) => {
    const wanted = simplify(text);
    if (wanted.length < 2) return [];
    const kept: PlaceName[] = [];
    // « Dunedin City » is not a name: every word if possible, or else the best of them.
    const all = index.search(wanted, { combineWith: 'AND' });
    const some = all.length > 0 ? all : index.search(wanted);
    // Two swapped letters count as two mistakes: only when nothing is closer.
    for (const { id } of some.length > 0 ? some : index.search(wanted, { fuzzy: 0.4 })) {
      const place = places[id as number]!;
      const isKnown = kept.some((other) => simplify(other.name) === simplify(place.name) && distance(other, place) < SAME_PLACE_KM);
      if (!isKnown) kept.push(place);
      if (kept.length === MAX_RESULTS) break;
    }
    return kept;
  };
}

/** Nothing for « Locality »: Whitianga is one, like a crossroads. */
const KINDS: Record<string, string> = { City: 'ville', Town: 'ville', Village: 'village', Suburb: 'quartier', Island: 'île' };

/** What tells it from its namesakes: « quartier, Wellington ». */
export function placeText({ kind, name, isFormer, districts }: PlaceName): string {
  const around = districts
    .filter((district) => district !== 'Area Outside Territorial Authority')
    .map((district) => district.replace(/ (District|City|Territory)$/, ''))
    .filter((district) => simplify(district) !== simplify(name));
  return [isFormer ? 'ancien nom' : KINDS[kind], ...around.slice(0, 2)].filter(Boolean).join(', ');
}
