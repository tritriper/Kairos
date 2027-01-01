import type { View } from '../explore/address.ts';
import type { Point } from '../explore/select.ts';
import { createStore } from '../store.ts';
import type { Span } from './timed.ts';

export interface Chosen {
  /** What is at the point that was touched. */
  ids: string[];
  /** Touched where nothing is. */
  point: Point | null;
  /** Opened from its page: stays on the map even when it matches neither the place, the range nor the interests. */
  asked: string | null;
  /** When it stands on the tilted map, in days since today began: the time that plays stops around it. */
  at: number | null;
}

export const NOTHING: Chosen = { ids: [], point: null, asked: null, at: null };

/** Outlives the map, to find it as it was when coming back from the page of an opportunity. */
export const chosenStore = createStore<Chosen>(NOTHING);

/** Changes what was touched. What was opened from its page stays. */
export const choose = (touched: { ids?: string[]; point?: Point; at?: number | null }) =>
  chosenStore.set({ ...NOTHING, asked: chosenStore.get().asked, ...touched });

/** The map is tilted: the time rises, and the dates become a slider. */
export const tiltedStore = createStore(false);

/** The days being slid, in days since today began, until the address has them. Null: those of the address. */
export const slidStore = createStore<Span | null>(null);

/** Where the map looks: the middle of the screen, and a zoom of the usual web maps. */
export interface Viewpoint {
  center: Point;
  zoom: number;
  /** In degrees. */
  bearing: number;
  pitch: number;
}

/** Found again after another view or a page, for one area: all of it, until someone moves; or what was asked from its page. */
export const lastView: { area: string; at: Viewpoint | 'area' | 'tilted area' | 'asked' } = { area: '', at: 'area' };

/** Who the map comes from, once closed: with the streets or not yet. `asked`: opened by hand. */
export type Closed = 'relief' | 'streets' | 'asked' | null;
export const creditsStore = createStore<Closed>(null);

/** What was never seen shows by itself, such as the credit of the streets that arrive later. */
export const areCreditsOpen = (closed: Closed, hasStreets: boolean) =>
  closed === null || closed === 'asked' || (closed === 'relief' && hasStreets);

/** Counts the times a place was asked for: even the same one again brings the map back to it. */
export const askedStore = createStore(0);

/** Names an area. The position of the phone may tremble: it stays the same area. */
export function areaKey({ spot, radius, onlyFavourites }: Pick<View, 'spot' | 'radius' | 'onlyFavourites'>, center: Point | null): string {
  if (onlyFavourites) return 'favourites';
  return center ? `${spot === 'here' ? 'here' : `${center.lat},${center.lon}`} ${radius}` : 'country';
}

/** Another area is first seen whole. Says if it is the same as before. */
export function enterArea(area: string): boolean {
  if (lastView.area === area) return true;
  [lastView.area, lastView.at] = [area, 'area'];
  return false;
}

/** For the page of an opportunity: the map will open on it. */
export function openOn(id: string): void {
  chosenStore.set({ ...NOTHING, ids: [id], asked: id });
  lastView.at = 'asked';
}

/** What the map has to open on, once: then it moves as usual. */
export function takeAsked(): string | null {
  if (lastView.at !== 'asked') return null;
  lastView.at = 'area';
  return chosenStore.get().asked;
}
