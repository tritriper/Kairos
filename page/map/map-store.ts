import type { View } from '../explore/address.ts';
import type { Point } from '../explore/select.ts';
import { createStore } from '../store.ts';

export interface Chosen {
  /** What is at the point that was touched. */
  ids: string[];
  /** Touched where nothing is. */
  point: Point | null;
  /** Opened from its page: stays on the map even when it matches neither the place, the range nor the interests. */
  asked: string | null;
}

export const NOTHING: Chosen = { ids: [], point: null, asked: null };

/** Outlives the map, to find it as it was when coming back from the page of an opportunity. */
export const chosenStore = createStore<Chosen>(NOTHING);

/** Changes what was touched. What was opened from its page stays. */
export const choose = (touched: { ids?: string[]; point?: Point }) =>
  chosenStore.set({ ...NOTHING, asked: chosenStore.get().asked, ...touched });

/** Where *Carte* and *Relief* look: the middle of the screen, and a zoom of the usual web maps. */
export interface Viewpoint {
  center: Point;
  zoom: number;
  /** In degrees, and only for *Carte*: *Relief* turns and tilts its own way. */
  bearing?: number;
  pitch?: number;
}

/** Shared by both views, for one area: all of it, until someone moves; or what was asked from its page. */
export const lastView: { area: string; at: Viewpoint | 'area' | 'asked' } = { area: '', at: 'area' };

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
  chosenStore.set({ ids: [id], point: null, asked: id });
  lastView.at = 'asked';
}

/** What the map has to open on, once: then it moves as usual. */
export function takeAsked(): string | null {
  if (lastView.at !== 'asked') return null;
  lastView.at = 'area';
  return chosenStore.get().asked;
}

/** Another area, seen from *Relief*: the map must not bring back what was asked or touched in the previous one. */
export const forgetAsked = () => chosenStore.set({ ...NOTHING, ids: chosenStore.get().ids });
