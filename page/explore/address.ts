import { isPossible, SHORTCUTS, type Moment, type Shortcut } from './moment.ts';
import type { Point } from './select.ts';

export const DEFAULT_RADIUS = 30;
/** The distances offered, in kilometres. */
export const RADIUSES = [10, 30, 60, 100, 200];

/** Where to look: around the phone, around a chosen place, or everywhere. */
export type Spot = 'here' | 'country' | (Point & { name: string });

/** Everything chosen in Explorer, kept in the address so that « back » and a reload work. */
export interface View {
  spot: Spot;
  radius: number;
  moment: Moment;
  order: 'interest' | 'day';
  display: Display;
  /** The map shows the favourites instead, wherever and whenever they are. */
  onlyFavourites: boolean;
  /** The panel open above the list or another view. */
  panel: Panel | null;
}

/** The ways to show the same ideas, with their name in the address. */
const DISPLAYS = { list: 'liste', horizon: 'horizon', relief: 'relief', map: 'carte' } as const;
export type Display = keyof typeof DISPLAYS;

const PANELS = { interests: 'interets', where: 'lieu', when: 'dates' } as const;
export type Panel = keyof typeof PANELS;

const TIME = /^\d{4}-\d\d-\d\d(T([01]\d|2[0-3]):[0-5]\d)?$/;
const isTime = (text: string | null): text is string => !!text && TIME.test(text) && !Number.isNaN(Date.parse(text.slice(0, 10)));

/** Reads the address. Anything unreadable falls back to « here, today ». */
export function readView(params: URLSearchParams): View {
  const radius = Number(params.get('rayon'));
  return {
    spot: readSpot(params),
    radius: radius > 0 && radius <= 2000 ? radius : DEFAULT_RADIUS,
    moment: readMoment(params),
    order: params.get('ordre') === 'jour' ? 'day' : 'interest',
    display: (Object.keys(DISPLAYS) as Display[]).find((key) => DISPLAYS[key] === params.get('vue')) ?? 'list',
    onlyFavourites: params.has('favoris'),
    panel: (Object.keys(PANELS) as Panel[]).find((key) => PANELS[key] === params.get('panneau')) ?? null,
  };
}

/** Another place or distance is about what is around it: back from the favourites. */
export const changeView = (view: View, part: Partial<View>): View =>
  ({ ...view, ...(part.spot || part.radius ? { onlyFavourites: false } : {}), ...part });

/** The shortest address for a view: what is usual is left out. */
export function writeView(view: View): URLSearchParams {
  const params = new URLSearchParams();
  if (view.spot === 'country') params.set('lieu', 'nz');
  else if (view.spot !== 'here') {
    params.set('lieu', `${view.spot.lat.toFixed(4)},${view.spot.lon.toFixed(4)}`);
    params.set('nom', view.spot.name);
  }
  if (view.radius !== DEFAULT_RADIUS) params.set('rayon', String(view.radius));
  if (typeof view.moment !== 'string') {
    params.set('du', view.moment.from);
    params.set('au', view.moment.to);
  } else if (view.moment !== 'aujourd-hui') params.set('quand', view.moment);
  if (view.order === 'day') params.set('ordre', 'jour');
  if (view.display !== 'list') params.set('vue', DISPLAYS[view.display]);
  if (view.onlyFavourites) params.set('favoris', 'oui');
  if (view.panel) params.set('panneau', PANELS[view.panel]);
  return params;
}

function readSpot(params: URLSearchParams): Spot {
  const place = params.get('lieu');
  if (place === 'nz') return 'country';
  const found = /^(-\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(place ?? '');
  if (!found) return 'here';
  const [lat, lon] = [Number(found[1]), Number(found[2])];
  if (lat < -90 || Math.abs(lon) > 180) return 'here';
  return { lat, lon, name: params.get('nom') || 'Lieu choisi' };
}

function readMoment(params: URLSearchParams): Moment {
  const [from, to] = [params.get('du'), params.get('au')];
  if (isTime(from) && isTime(to) && isPossible({ from, to })) return { from, to };
  const shortcut = params.get('quand') ?? '';
  return Object.hasOwn(SHORTCUTS, shortcut) ? (shortcut as Shortcut) : 'aujourd-hui';
}
