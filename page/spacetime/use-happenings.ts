import { useMemo } from 'react';
import type { InterestKey } from '../explore/families.ts';
import type { Range } from '../explore/days.ts';
import type { Idea } from '../explore/ideas.ts';
import type { Interests } from '../explore/interests.ts';
import { select, type Area, type Selection } from '../explore/select.ts';
import { daysAround, happenings, type Happening } from './days.ts';

interface Asked {
  all: Idea[];
  selection: Selection;
  area: Area;
  range: Range;
  today: string;
  interests: Interests;
  liked: Set<InterestKey>;
  /** Off, nothing is looked for. */
  isOn?: boolean;
}

const NONE: Happening[] = [];

/** What the list has, day by day, and the same around the range, for the days one may slide to. */
export function useHappenings({ all, selection, area, range, today, interests, liked, isOn = true }: Asked): { events: Happening[]; wide: Range } {
  const wide = useMemo(() => daysAround(range, today), [range, today]);
  const events = useMemo(() => {
    if (!isOn) return NONE;
    const some = all.filter(({ time }) => time.kind === 'dated' || time.kind === 'recurring');
    const around = select(some, { area, range: wide, interests, liked, isToday: false });
    return happenings(selection.dated, around.dated, range, wide);
  }, [all, area, wide, interests, isOn, liked, selection, range]);
  return { events, wide };
}
