import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconButton } from '../Icon.tsx';
import { addDays, dayOf } from './days.ts';
import { datesOf, isPossible, MAX_DAYS, momentOf, withHours, type Moment } from './moment.ts';
import { addMonths, cellsOf, monthOf } from './month.ts';
import { dayText, monthText } from './texts.ts';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const later = (a: string, b: string) => (a > b ? a : b);

interface Props {
  moment: Moment;
  now: string;
  onChange: (moment: Moment, isDone: boolean) => void;
}

/** A month to touch: the first day, then the last one. The first touch already counts, for one day alone. */
export function Calendar({ moment, now, onChange }: Props) {
  const today = dayOf(now);
  const dates = datesOf(moment, now);
  const [from, to] = [dayOf(dates.from), dayOf(dates.to)];
  const [month, setMonth] = useState(() => monthOf(from < today ? today : from));
  const [first, setFirst] = useState<string | null>(null);
  // The Friday evening of « week-end » means nothing on other days.
  const [hours, setHours] = useState<[string, string]>(moment === 'week-end' ? ['', ''] : [dates.from.slice(11), dates.to.slice(11)]);
  const [hasHours, setHasHours] = useState(hours.some(Boolean));
  const grid = useRef<HTMLDivElement>(null);
  /** The day that the arrows have just reached, perhaps in another month. */
  const [reached, setReached] = useState<{ day: string } | null>(null);
  useEffect(() => {
    if (reached) grid.current!.querySelector<HTMLElement>(`[data-day="${reached.day}"]`)?.focus();
  }, [reached]);

  const lastDay = addDays(first ?? today, first ? MAX_DAYS : 2 * MAX_DAYS);
  const firstDay = later(today, addDays(first ?? today, -MAX_DAYS));
  const isOpen = (day: string) => day >= firstDay && day <= lastDay;
  const cells = cellsOf(month);
  const selectable = cells.flatMap((day) => (day && isOpen(day) ? [day] : []));
  /** One stop for the Tab key, then the arrows. */
  const stop = [reached?.day, from].find((day) => day && selectable.includes(day)) ?? selectable[0];

  const touch = (day: string) => {
    onChange(momentOf([first ?? day, day], hours, now), first !== null);
    setFirst(first === null ? day : null);
  };
  const changeHours = (changed: [string, string]) => {
    setHours(changed);
    const next = withHours(dates, changed, now);
    if (typeof next === 'string' || isPossible(next)) onChange(next, false);
  };
  const onKey = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    const day = (event.target as HTMLElement).dataset.day;
    if (!step || !day) return;
    event.preventDefault();
    const next = addDays(day, step);
    if (!isOpen(next)) return;
    setMonth(monthOf(next));
    setReached({ day: next });
  };
  const asked = withHours(dates, hours, now);
  const isBackwards = !first && typeof asked !== 'string' && !isPossible(asked);
  return (
    <section className="calendar" aria-label="Choisir les dates">
      <div className="month">
        <IconButton icon="next" className="before" label="Mois précédent" disabled={month <= monthOf(firstDay)} onClick={() => setMonth(addMonths(month, -1))} />
        <b aria-live="polite">{monthText(month, today)}</b>
        <IconButton icon="next" label="Mois suivant" disabled={month >= monthOf(lastDay)} onClick={() => setMonth(addMonths(month, 1))} />
      </div>
      <div className="days" ref={grid} onKeyDown={onKey}>
        {WEEKDAYS.map((name, index) => <i key={index} aria-hidden>{name}</i>)}
        {cells.map((day, index) => {
          if (!day) return <span key={index} />;
          const names = [day >= from && day <= to && 'in', day === from && 'first', day === to && 'last', day === today && 'today'];
          return (
            <button
              key={day} data-day={day} className={names.filter(Boolean).join(' ')} tabIndex={day === stop ? 0 : -1}
              disabled={!isOpen(day)} aria-pressed={day >= from && day <= to} aria-label={dayText(day, now)} onClick={() => touch(day)}
            >
              <b>{Number(day.slice(8))}</b>
            </button>
          );
        })}
      </div>
      {hasHours && (
        <div className="hours">
          {(['De', 'À'] as const).map((label, index) => (
            <label key={label}>
              {label}
              <input
                type="time" value={hours[index]}
                onChange={({ target }) => changeHours(index === 0 ? [target.value, hours[1]] : [hours[0], target.value])}
              />
            </label>
          ))}
        </div>
      )}
      <p className={isBackwards ? 'warn' : ''} role="status">
        <span>{isBackwards ? 'La fin doit venir après le début.' : first ? 'Puis le dernier jour' : 'Touche le premier jour'}</span>
        <button
          className="link" aria-expanded={hasHours}
          onClick={() => {
            setHasHours(!hasHours);
            if (hasHours && hours.some(Boolean)) changeHours(['', '']);
          }}
        >
          {hasHours ? 'Sans heures' : 'Avec des heures'}
        </button>
      </p>
    </section>
  );
}
