import { useRef, useState } from 'react';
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
  // A date being typed goes through others: the end follows the last one, not each of them.
  const before = useRef(dates);
  const { from, to } = dates;
  const today = dayOf(now);
  const inUse = datesOf(moment, now);
  const problem = problemOf(dates, inUse, today);
  const change = (next: Dates) => {
    setDates(next);
    if (!problemOf(next, inUse, today)) onChange(next);
  };
  const line = (label: string, value: string, min: string, set: (value: string) => void) => (
    <div className="when" onFocus={() => void (before.current = dates)}>
      <span>{label}</span>
      <DayInput
        label={`${label}, jour`} min={min} max={addDays(today, 2 * MAX_DAYS)}
        value={dayOf(value)} onChange={(day) => set(day + value.slice(10))}
      />
      <input
        type="time" aria-label={`${label}, heure`}
        value={value.slice(11)} onChange={({ target }) => set(dayOf(value) + (target.value && `T${target.value}`))}
      />
    </div>
  );
  return (
    <section className="chooser" aria-label="Quand">
      {line('Du', from, today, (value) => change(withStart(value, before.current)))}
      {line('Au', to, dayOf(from), (value) => change({ from, to: value }))}
      <p className={problem ? 'warn' : 'hint'} role="status">{problem ?? 'Sans heure, la journée entière.'}</p>
    </section>
  );
}

interface DayInputProps {
  label: string;
  min: string;
  max: string;
  value: string;
  onChange: (day: string) => void;
}

function DayInput({ label, value, onChange, ...limits }: DayInputProps) {
  // Typing « 0 » empties the field for a moment: writing the old day back would lose that digit.
  const [isEmpty, setIsEmpty] = useState(false);
  return (
    <input
      type="date" required aria-label={label} {...limits} value={isEmpty ? '' : value}
      onBlur={() => setIsEmpty(false)}
      onChange={({ target }) => {
        setIsEmpty(!target.value);
        if (target.value) onChange(target.value);
      }}
    />
  );
}
