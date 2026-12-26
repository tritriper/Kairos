import type { Point } from '../explore/select.ts';
import { createStore } from '../store.ts';
import type { Camera } from './drawing.ts';

/** What was touched on the map: opportunities, or a point where nothing is. */
export type Chosen =
  /** `isAsked`: from its page, so shown even when it does not match the place, the range or the interests. */
  | { ids: string[]; isAsked: boolean }
  | { point: Point };

/** Outlives the map, to find it as it was when coming back from the page of an opportunity. */
export const chosenStore = createStore<Chosen | null>(null);

/** Where the map was looking, and for which area. Null `camera`: go to what is chosen. */
export const lastView: { area: string; camera: Camera | null } = { area: '', camera: null };

/** For the page of an opportunity: the map will open on it. */
export function openOn(id: string): void {
  chosenStore.set({ ids: [id], isAsked: true });
  lastView.camera = null;
}
