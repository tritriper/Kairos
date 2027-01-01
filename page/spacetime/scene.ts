import type { Area, Found } from '../explore/select.ts';
import { distanceText } from '../explore/texts.ts';
import type { Happening } from './days.ts';

/** Everything that Horizon draws. */
export interface Scene {
  /** The days shown, in order. The first one is the chosen day. */
  days: string[];
  /** The days one can slide to. */
  firstDay: string;
  lastDay: string;
  happenings: Happening[];
  /** There every day, and what is only possible tomorrow. */
  always: { found: Found; isLater: boolean }[];
  area: Area;
  chosen: Set<string>;
}

/** From 1 to 5: how high it ranks for this person, to draw it bigger and name it first. */
export const weightOf = ({ points }: Found) => Math.max(1, Math.min(5, points / 1.6));

export const kmText = ({ km }: Found) => (km === null ? '' : distanceText(km));
