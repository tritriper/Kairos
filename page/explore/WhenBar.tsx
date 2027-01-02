import { useRef } from 'react';
import { Icon } from '../Icon.tsx';
import { slidStore } from '../map/map-store.ts';
import { daysIn } from '../map/timed.ts';
import { Calendar } from './Calendar.tsx';
import { dayOf, type Range } from './days.ts';
import { rangeOf, type Moment } from './moment.ts';
import { Slider } from './Slider.tsx';
import { settled, slidMoment } from './slider.ts';
import { shortRangeText } from './texts.ts';

interface Props {
  moment: Moment;
  range: Range;
  now: string;
  isOpen: boolean;
  /** The map is tilted: the dates are the height of what it shows, and are slid. */
  isTilted: boolean;
  onOpen: (isOpen: boolean) => void;
  /** `isDone`: both days are chosen, the calendar can close. */
  onChange: (moment: Moment, isDone: boolean) => void;
}

/** When: the dates in use, as one button that opens a calendar over the page, or as a slider in its place. */
export function WhenBar({ moment, range, now, isOpen, isTilted, onOpen, onChange }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const held = slidStore.use();
  if (isTilted) return <div className="when"><Slider moment={moment} range={range} now={now} onChange={(slid) => onChange(slid, true)} /></div>;
  // The dates follow the fingers on Horizon.
  const shown = held ? rangeOf(slidMoment(settled(held, 'days'), daysIn(range, dayOf(now)), moment, now), now) : range;
  const text = shortRangeText(shown, now);
  return (
    <div
      className="when"
      onKeyDown={({ key }) => {
        if (key !== 'Escape' || !isOpen) return;
        onOpen(false);
        button.current!.focus();
      }}
    >
      <button ref={button} className="dates" aria-expanded={isOpen} aria-label={`Dates : ${text}`} onClick={() => onOpen(!isOpen)}>
        <Icon name="calendar" /><span>{text}</span>
      </button>
      {/* A touch beside the calendar closes it, and nothing else. */}
      {isOpen && <div className="beside" onClick={() => onOpen(false)} />}
      {isOpen && (
        <Calendar
          moment={moment} now={now}
          onChange={(changed, isDone) => {
            onChange(changed, isDone);
            if (isDone) button.current!.focus();
          }}
        />
      )}
    </div>
  );
}
