import { useState } from 'react';
import { addDays, dayOf } from './days.ts';
import { datesOf, isPossible, MAX_DAYS, moveTo, type Dates, type Moment } from './moment.ts';

interface Props {
  moment: Moment;
  now: string;
  onChange: (dates: Dates) => void;
}

/** Two days, and hours if needed. The list follows at each change that makes sense. */
export function WhenPanel({ moment, now, onChange }: Props) {
  const [dates, setDates] = useState(() => datesOf(moment, now));
  const { from, to } = dates;
  const today = dayOf(now);
  const latest = addDays(today, 2 * MAX_DAYS);
  // A trip already begun can still be made longer.
  const isFine = (asked: Dates) =>
    isPossible(asked) && dayOf(asked.from) >= addDays(today, -MAX_DAYS) && dayOf(asked.to) <= latest;
  const change = (next: Dates) => {
    setDates(next);
    if (isFine(next)) onChange(next);
  };
  const changeStart = (start: string) => {
    // A year being typed goes through 0002: only a real day moves the end.
    const isMoved = dayOf(start) !== dayOf(from) && dayOf(start) >= today;
    change(isMoved ? { ...moveTo(dayOf(start), datesOf(moment, now)), from: start } : { from: start, to });
  };
  const line = (label: string, value: string, min: string, set: (value: string) => void) => (
    <div className="when">
      <span>{label}</span>
      <input
        type="date" required aria-label={`${label}, jour`} min={min} max={latest}
        value={dayOf(value)} onChange={({ target }) => target.value && set(target.value + value.slice(10))}
      />
      <input
        type="time" aria-label={`${label}, heure`}
        value={value.slice(11)} onChange={({ target }) => set(dayOf(value) + (target.value && `T${target.value}`))}
      />
    </div>
  );
  return (
    <section className="chooser" aria-label="Quand">
      {line('Du', from, today, changeStart)}
      {line('Au', to, dayOf(from), (value) => change({ from, to: value }))}
      <p className={isFine(dates) ? 'hint' : 'warn'} role="status">
        {isFine(dates) ? 'Sans heure, la journée entière.' : 'Choisis une fin après le début, dans les deux ans.'}
      </p>
    </section>
  );
}
