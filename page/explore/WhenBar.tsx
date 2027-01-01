import { useRef } from 'react';
import { Icon } from '../Icon.tsx';
import { Calendar } from './Calendar.tsx';
import type { Range } from './days.ts';
import type { Moment } from './moment.ts';
import { shortRangeText } from './texts.ts';

interface Props {
  moment: Moment;
  range: Range;
  now: string;
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
  /** `isDone`: both days are chosen, the calendar can close. */
  onChange: (moment: Moment, isDone: boolean) => void;
}

/** When: the dates in use, as one button that opens a calendar over the page. */
export function WhenBar({ moment, range, now, isOpen, onOpen, onChange }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const text = shortRangeText(range, now);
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
