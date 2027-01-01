import type { ExpressionSpecification as Expression, LayerSpecification as Layer, StyleSpecification } from 'maplibre-gl';

/** Where the tiles of the streets come from: see streets.ts. The relief: see drawing.ts. */
export const STREETS_MAX_ZOOM = 14;
export const RELIEF_ZOOMS = { minzoom: 5, maxzoom: 11 };
/** The font of the page. The library reads the weight in the first name, which does not have to exist. */
const FONT = ['Overpass Variable'];
const BOLD = ['Bold', ...FONT];

export interface Look {
  isDark: boolean;
  /** Address of the tiles of the streets. Null: only the relief. */
  streets: string | null;
}

/** The colours of the ground, light then dark. Quiet: the points of Kairos must stand out. */
const COLOURS = {
  sea: ['#aacbe0', '#0a2536'],
  land: ['#f4f2ea', '#1d333e'],
  urban: ['#ebe8e0', '#243b47'],
  park: ['#d3e8c4', '#1d4138'],
  sand: ['#f3e8c6', '#3d4036'],
  special: ['#e9e4ec', '#2a3a4c'],
  building: ['#dfdad0', '#2e4754'],
  buildingEdge: ['#cfc9bd', '#3a5665'],
  casing: ['#d2ccbf', '#13262f'],
  minor: ['#ffffff', '#48646f'],
  major: ['#ffffff', '#617f8b'],
  highway: ['#ffd98a', '#a88a48'],
  highwayCasing: ['#dfae4c', '#13262f'],
  path: ['#a3917a', '#7f98a1'],
  rail: ['#b0b4b8', '#4d6773'],
  ink: ['#12303a', '#e9f3f5'],
  road: ['#4c5b62', '#b9cdd4'],
  quiet: ['#5f6f77', '#91aab4'],
  green: ['#3d6b35', '#8dbd95'],
  water: ['#39708f', '#7fb0c6'],
  halo: ['#ffffff', '#0a1b25'],
  chosen: ['#d1107a', '#ff5cad'],
} satisfies Record<string, [light: string, dark: string]>;
type Colour = keyof typeof COLOURS;

/** The mountains need it on the way to a walk. Close, it would only be a blur under the streets. */
export const RELIEF_UNDER_STREETS: Expression = ['interpolate', ['linear'], ['zoom'], 9, 1, 12.5, 0.6, 14.5, 0];

/** The folded model: whole when a phone shows some 300 km, gone at 180. */
const FOLDED_ZOOMS = { whole: 6.3, gone: 7 };
export function foldedOpacity(zoom: number): number {
  const { whole, gone } = FOLDED_ZOOMS;
  const left = Math.max(0, Math.min(1, (gone - zoom) / (gone - whole)));
  return left * left * (3 - 2 * left);
}

/**
 * Its heights are made for the whole country. Closer, they keep their size on the screen: high mountains would hide what is
 * behind, and the map draws nothing much deeper than its ground.
 */
const WHOLE_COUNTRY_ZOOM = 5;
export const foldedHeight = (zoom: number) => Math.min(1, 2 ** (WHOLE_COUNTRY_ZOOM - zoom));

/** Under these names, `drawing.ts` puts what Kairos draws itself. */
export const SOURCES = ['radius', 'tracks', 'room', 'names', 'towns'] as const;

const kind = (...kinds: string[]): Expression => ['in', ['get', 'kind'], ['literal', kinds]];
const detail = (...kinds: string[]): Expression => ['in', ['coalesce', ['get', 'kind_detail'], ''], ['literal', kinds]];
const growing = (...stops: number[]): Expression => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops] as unknown as Expression;

/** From the bottom to the top. Widths in pixels, after the zoom where they apply. */
const ROADS = [
  { id: 'minor', from: 12, filter: ['all', kind('minor_road', 'other'), ['!', detail('service', 'platform')]], widths: [12, 0.6, 14, 2.2, 16, 9, 18, 26] },
  { id: 'service', from: 14, filter: detail('service'), widths: [14, 0.8, 16, 4, 18, 13] },
  { id: 'major', from: 7, filter: ['all', kind('major_road'), ['!', ['has', 'is_link']]], widths: [7, 0.7, 10, 1.4, 12, 2.4, 14, 5, 16, 14, 18, 34] },
  { id: 'link', from: 11, filter: ['has', 'is_link'], widths: [11, 0.8, 14, 3, 16, 9, 18, 20] },
  { id: 'highway', from: 5, filter: ['all', kind('highway'), ['!', ['has', 'is_link']]], widths: [5, 0.8, 8, 1.6, 12, 3.4, 14, 6, 16, 16, 18, 38] },
] as { id: string; from: number; filter: Expression; widths: number[] }[];

/** How the map looks. What moves with the page is added by `drawing.ts`, in the sources left empty here. */
export function mapStyle({ isDark, streets }: Look): StyleSpecification {
  const colour = (name: Colour) => COLOURS[name][isDark ? 1 : 0]!;
  const text = (name: Colour, width = 1.4) => ({
    'text-color': colour(name), 'text-halo-color': colour('halo'), 'text-halo-width': width,
  });

  // A slip road looks like the road it leaves.
  const either = (ofHighway: Colour, other: Colour): Expression => ['case', kind('highway'), colour(ofHighway), colour(other)];

  const ground = (id: string, filter: Expression, name: Colour): Layer => ({
    id, type: 'fill', source: 'streets', 'source-layer': 'landuse', filter,
    // Below, the relief says it better.
    paint: { 'fill-color': colour(name), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 11.5, 0.7, 14, 1] },
  });
  const roads: Layer[] = ROADS.flatMap(({ id, from, filter, widths }): Layer[] => {
    const base = {
      type: 'line', source: 'streets', 'source-layer': 'roads', minzoom: from, filter,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    } as const;
    const wide = widths.map((value, index) => (index % 2 === 0 ? value : value + 1.6));
    return [
      { ...base, id: `${id}-casing`, paint: { 'line-color': either('highwayCasing', 'casing'), 'line-width': growing(...wide) } },
      {
        ...base, id,
        paint: { 'line-color': either('highway', id === 'major' || id === 'link' ? 'major' : 'minor'), 'line-width': growing(...widths) },
      },
    ];
  });
  const streetsUnder: Layer[] = [
    { id: 'land', type: 'fill', source: 'streets', 'source-layer': 'earth', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colour('land') } },
  ];
  const streetsOver: Layer[] = [
    ground('urban', kind('residential', 'commercial', 'industrial', 'retail'), 'urban'),
    ground('special', kind('school', 'university', 'college', 'hospital', 'aerodrome', 'airfield', 'zoo', 'military'), 'special'),
    ground('park', kind(
      'park', 'national_park', 'nature_reserve', 'protected_area', 'forest', 'wood', 'scrub', 'grass', 'grassland', 'garden',
      'golf_course', 'recreation_ground', 'cemetery', 'pitch', 'playground', 'village_green', 'wetland',
    ), 'park'),
    ground('sand', kind('beach', 'sand'), 'sand'),
    ground('square', kind('pedestrian', 'pier'), 'land'),
    { id: 'water', type: 'fill', source: 'streets', 'source-layer': 'water', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colour('sea') } },
    {
      id: 'rivers', type: 'line', source: 'streets', 'source-layer': 'water', minzoom: 9, filter: kind('river', 'stream', 'canal'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colour('sea'), 'line-width': growing(9, 0.6, 14, 1.6, 18, 7) },
    },
    { id: 'pier', type: 'line', source: 'streets', 'source-layer': 'roads', minzoom: 13, filter: detail('pier'), paint: { 'line-color': colour('land'), 'line-width': growing(13, 1, 18, 14) } },
    {
      id: 'buildings', type: 'fill', source: 'streets', 'source-layer': 'buildings', minzoom: 14, filter: kind('building', 'building_part'),
      paint: { 'fill-color': colour('building'), 'fill-outline-color': colour('buildingEdge'), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] },
    },
    {
      id: 'ferry', type: 'line', source: 'streets', 'source-layer': 'roads', minzoom: 9, filter: kind('ferry'),
      paint: { 'line-color': colour('water'), 'line-width': 1, 'line-dasharray': [4, 3], 'line-opacity': 0.4 },
    },
    {
      id: 'paths', type: 'line', source: 'streets', 'source-layer': 'roads', minzoom: 12,
      filter: ['all', kind('path'), ['!', detail('sidewalk', 'crossing', 'corridor', 'pier')]],
      paint: { 'line-color': colour('path'), 'line-width': growing(12, 0.7, 15, 1.2, 18, 3), 'line-dasharray': [3, 1.5] },
    },
    // All the edges first: roads that cross then look joined.
    ...roads.filter(({ id }) => id.endsWith('-casing')),
    ...roads.filter(({ id }) => !id.endsWith('-casing')),
    {
      id: 'rail', type: 'line', source: 'streets', 'source-layer': 'roads', minzoom: 10, filter: ['all', detail('rail', 'light_rail', 'tram', 'runway', 'cable_car', 'funicular'), ['!', ['has', 'is_tunnel']]],
      paint: { 'line-color': colour('rail'), 'line-width': growing(10, 0.7, 14, 1.4, 18, 4) },
    },
  ];
  // The first of this list are the last to find room on the map.
  const labels: Layer[] = [
    {
      id: 'poi-names', type: 'symbol', source: 'streets', 'source-layer': 'pois', minzoom: 11,
      filter: ['all', ['has', 'name'], ['step', ['zoom'],
        kind('peak', 'national_park', 'protected_area', 'aerodrome'), 14,
        kind('peak', 'park', 'garden', 'beach', 'aerodrome', 'marina', 'ferry_terminal', 'station', 'hospital', 'stadium', 'zoo', 'university', 'museum', 'attraction', 'viewpoint', 'camp_site'), 16,
        kind(
          'peak', 'park', 'garden', 'beach', 'aerodrome', 'marina', 'ferry_terminal', 'station', 'hospital', 'stadium', 'zoo', 'university', 'museum', 'attraction',
          'viewpoint', 'camp_site', 'supermarket', 'library', 'theatre', 'cinema', 'post_office', 'townhall', 'mall', 'arts_centre', 'bar', 'cafe', 'restaurant', 'pub', 'hostel',
          'hotel', 'marketplace', 'swimming_pool', 'information', 'school', 'police', 'pharmacy', 'fuel', 'drinking_water', 'toilets',
        ),
      ]] as unknown as Expression,
      layout: {
        'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'text-max-width': 8, 'text-padding': 6,
        'symbol-sort-key': ['get', 'min_zoom'],
      },
      paint: {
        ...text('quiet'),
        'text-color': ['case', kind('park', 'garden', 'peak', 'national_park', 'protected_area', 'beach', 'camp_site', 'viewpoint'), colour('green'), colour('quiet')],
      },
    },
    {
      id: 'water-names', type: 'symbol', source: 'streets', 'source-layer': 'water', minzoom: 7,
      filter: ['all', ['has', 'name'], ['==', ['geometry-type'], 'Point']],
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11.5, 'text-max-width': 7, 'text-letter-spacing': 0.04 },
      paint: text('water', 1),
    },
    {
      id: 'river-names', type: 'symbol', source: 'streets', 'source-layer': 'water', minzoom: 12,
      filter: ['all', ['has', 'name'], kind('river', 'stream', 'canal')],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'symbol-spacing': 350 },
      paint: text('water', 1),
    },
    {
      id: 'road-names', type: 'symbol', source: 'streets', 'source-layer': 'roads', minzoom: 13,
      filter: ['all', ['has', 'name'], ['!', detail('platform', 'corridor')], ['step', ['zoom'], kind('highway', 'major_road'), 15, kind('highway', 'major_road', 'minor_road', 'path', 'other')]] as unknown as Expression,
      layout: {
        'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'symbol-spacing': 300,
        'text-size': growing(13, 10.5, 16, 12.5, 18, 15),
        'symbol-sort-key': ['match', ['get', 'kind'], 'highway', 0, 'major_road', 1, 'minor_road', 2, 3],
      },
      paint: text('road', 1.6),
    },
    {
      id: 'road-numbers', type: 'symbol', source: 'streets', 'source-layer': 'roads', minzoom: 7,
      filter: ['all', kind('highway', 'major_road'), ['has', 'shield_text'], ['<=', ['length', ['get', 'shield_text']], 4]],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'shield_text'], 'text-font': BOLD, 'text-size': 10.5, 'text-rotation-alignment': 'viewport', 'symbol-spacing': 260 },
      paint: { 'text-color': colour('ink'), 'text-halo-color': colour('highway'), 'text-halo-width': 3 },
    },
    {
      id: 'quarter-names', type: 'symbol', source: 'streets', 'source-layer': 'places', minzoom: 11, maxzoom: 16.5,
      // Some « localities » are only a wharf or a crossroads.
      filter: ['any', kind('neighbourhood', 'macrohood'), detail('locality')],
      layout: {
        'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': growing(11, 11, 15, 13.5), 'text-max-width': 7, 'text-letter-spacing': 0.04, 'text-padding': 8,
        'symbol-sort-key': ['get', 'sort_key'],
      },
      paint: text('quiet', 1.6),
    },
    {
      id: 'town-names', type: 'symbol', source: 'streets', 'source-layer': 'places', maxzoom: 16, filter: ['all', kind('locality'), ['!', detail('locality')]],
      layout: {
        'text-field': ['get', 'name'], 'text-font': BOLD, 'text-max-width': 8, 'text-padding': 4,
        // Beside the point or the centre that stands on it.
        'text-variable-anchor': ['center', 'bottom', 'top'], 'text-radial-offset': 1.6, 'text-justify': 'auto',
        'text-size': ['interpolate', ['linear'], ['zoom'],
          5, ['case', ['>=', ['get', 'population_rank'], 10], 13, 11],
          12, ['case', ['>=', ['get', 'population_rank'], 10], 20, ['>=', ['get', 'population_rank'], 6], 15.5, 12.5],
        ],
        'symbol-sort-key': ['get', 'sort_key'],
      },
      paint: text('ink', 1.8),
    },
  ];

  const empty = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } as const;
  return {
    version: 8,
    sources: {
      relief: { type: 'raster', tiles: ['relief://{z}/{x}/{y}'], ...RELIEF_ZOOMS, tileSize: 128 },
      ...(streets && { streets: { type: 'vector', tiles: [streets], maxzoom: STREETS_MAX_ZOOM } }),
      ...Object.fromEntries(SOURCES.map((name) => [name, empty])),
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': colour('sea') } },
      ...(streets ? streetsUnder : []),
      {
        id: 'relief', type: 'raster', source: 'relief',
        paint: {
          'raster-opacity': streets ? RELIEF_UNDER_STREETS : 1, 'raster-fade-duration': 0,
          ...(isDark && { 'raster-brightness-max': 0.42, 'raster-saturation': -0.6 }),
        },
      },
      ...(streets ? streetsOver : []),
      { id: 'radius', type: 'line', source: 'radius', paint: { 'line-color': colour('ink'), 'line-width': 1.4, 'line-dasharray': [4, 4] } },
      {
        id: 'tracks', type: 'line', source: 'tracks', minzoom: 8, filter: ['!', ['get', 'isChosen']], layout: { 'line-join': 'round' },
        paint: { 'line-color': colour('ink'), 'line-width': 1.8, 'line-opacity': 0.75 },
      },
      {
        id: 'chosen-track', type: 'line', source: 'tracks', filter: ['get', 'isChosen'], layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': colour('chosen'), 'line-width': 3.4 },
      },
      ...(streets ? labels : []),
      {
        id: 'towns', type: 'symbol', source: 'towns', filter: ['>=', ['zoom'], ['get', 'zoom']],
        layout: {
          visibility: streets ? 'none' : 'visible',
          'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': 12, 'text-max-width': 20, 'symbol-sort-key': ['get', 'rank'],
          'text-variable-anchor': ['center', 'top', 'bottom'], 'text-radial-offset': 1.3,
        },
        paint: text('ink', 1.8),
      },
      {
        id: 'names', type: 'symbol', source: 'names',
        layout: {
          'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': 12.5, 'text-max-width': 9, 'text-justify': 'auto',
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.9, 'symbol-sort-key': ['get', 'rank'],
        },
        paint: text('ink', 2),
      },
      // Nothing to see: it keeps the names of the map from under the points, which are elements of the page.
      {
        id: 'room', type: 'symbol', source: 'room',
        layout: { 'icon-image': 'room', 'icon-size': ['get', 'size'], 'icon-allow-overlap': true, 'icon-padding': 0 },
      },
    ],
  };
}
