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
  const max = addDays(today, 2 * MAX_DAYS);
  const remember = () => {
    before.current = dates;
  };
  return (
    <section className="chooser" aria-label="Quand">
      <Line
        label="Du" value={from} min={today} max={max} onFocus={remember}
        onChange={(start) => change(withStart(start, before.current))}
      />
      <Line label="Au" value={to} min={dayOf(from)} max={max} onFocus={remember} onChange={(end) => change({ from, to: end })} />
      <p className={problem ? 'warn' : 'hint'} role="status">{problem ?? 'Sans heure, la journée entière.'}</p>
    </section>
  );
}

interface InputProps {
  label: string;
  min: string;
  max: string;
  value: string;
  onChange: (value: string) => void;
}

/** A day, and an hour that may stay empty. */
function Line({ label, value, onFocus, onChange, ...limits }: InputProps & { onFocus: () => void }) {
  return (
    <div className="when" onFocus={onFocus}>
      <span>{label}</span>
      <DayInput label={`${label}, jour`} {...limits} value={dayOf(value)} onChange={(day) => onChange(day + value.slice(10))} />
      <input
        type="time" aria-label={`${label}, heure`} value={value.slice(11)}
        onChange={({ target }) => onChange(dayOf(value) + (target.value && `T${target.value}`))}
      />
    </div>
  );
}

function DayInput({ label, value, onChange, ...limits }: InputProps) {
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
