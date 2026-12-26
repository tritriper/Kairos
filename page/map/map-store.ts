import type { Point } from '../explore/select.ts';
import { createStore } from '../store.ts';
import type { Camera } from './drawing.ts';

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

/** Where the map was looking, and for which area. Null `camera`: go to what was asked. */
export const lastView: { area: string; camera: Camera | null } = { area: '', camera: null };

/** For the page of an opportunity: the map will open on it. */
export function openOn(id: string): void {
  chosenStore.set({ ids: [id], point: null, asked: id });
  lastView.camera = null;
}
