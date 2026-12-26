import { useState } from 'react';
import { addDays, dayOf } from './days.ts';
import { datesOf, MAX_DAYS, problemOf, withStart, type Dates, type Moment } from './moment.ts';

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
  const inUse = datesOf(moment, now);
  const problem = problemOf(dates, inUse, today);
  const change = (next: Dates) => {
    setDates(next);
    if (!problemOf(next, inUse, today)) onChange(next);
  };
  const line = (label: string, value: string, min: string, set: (value: string) => void) => (
    <div className="when">
      <span>{label}</span>
      <input
        type="date" required aria-label={`${label}, jour`} min={min} max={addDays(today, 2 * MAX_DAYS)}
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
      {line('Du', from, today, (value) => change(withStart(value, dates, inUse, today)))}
      {line('Au', to, dayOf(from), (value) => change({ from, to: value }))}
      <p className={problem ? 'warn' : 'hint'} role="status">{problem ?? 'Sans heure, la journée entière.'}</p>
    </section>
  );
}
