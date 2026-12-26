import { useEffect, useRef } from 'react';
import { daysBetween, weekdayOf } from '../explore/days.ts';
import { dayParts, dayText } from '../explore/texts.ts';

/** Width of a day, as in `spacetime.css`. */
const DAY = 40;
/** The finger, or its momentum, has stopped. */
const STOPPED_MS = 140;

interface Props {
  days: string[];
  /** How many dated things each day has. */
  counts: number[];
  first: string;
  /** How many days are shown, from the first one. */
  shown: number;
  onDay: (day: string) => void;
}

/** All the days to come, to slide under a mark that shows the first one. */
export function Strip({ days, counts, first, shown, onDay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const index = daysBetween(days[0]!, first);
  const most = Math.max(4, ...counts);
  useEffect(() => {
    box.current!.scrollLeft = index * DAY;
  }, [index]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function settle() {
    const day = days[Math.round(box.current!.scrollLeft / DAY)];
    if (day && day !== first) onDay(day);
  }
  return (
    <nav className="strip" aria-label="Premier jour">
      <div
        ref={box}
        onScroll={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(settle, STOPPED_MS);
        }}
      >
        {days.map((day, at) => {
          const { weekday, number, month } = dayParts(day);
          const names = [weekdayOf(day) >= 5 && 'weekend', at > index && at < index + shown && 'shown'].filter(Boolean).join(' ');
          return (
            <button key={day} className={names} aria-pressed={at === index} aria-label={dayText(day)} onClick={() => onDay(day)}>
              <i style={{ height: counts[at] ? 3 + (counts[at] / most) * 15 : 0 }} />
              {number === '1' || at === 0 ? month : weekday}
              <b>{number}</b>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
