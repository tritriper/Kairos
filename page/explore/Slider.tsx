import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { IconButton } from '../Icon.tsx';
import { chosenStore, slidStore } from '../map/map-store.ts';
import { daysIn, type Span } from '../map/timed.ts';
import { daysAround } from '../spacetime/days.ts';
import { addDays, dayOf, type Range } from './days.ts';
import type { Moment } from './moment.ts';
import { heldAt, labelsOf, pulled, settled, settledAround, sightOf, slidMoment, toDay, toPixel, type Held, type Sight } from './slider.ts';
import { shortRangeText } from './texts.ts';

const HEIGHT = 50;
const LINE = 39;
/** Less than this, in pixels, the finger only trembled. */
const STILL = 3;
const SETTLE_MS = 220;
/** Close to an edge, in pixels, the days go on passing under the finger, so many a second. */
const [BORDER, PASSING] = [22, 7];
/** How long the time takes to go through as much as is shown, in seconds. */
const PLAY_S = 9;

interface Props {
  moment: Moment;
  range: Range;
  now: string;
  onChange: (moment: Moment) => void;
}

interface Drag {
  pointer: number;
  held: Held;
  /** Where the finger went down, and is now. */
  from: number;
  x: number;
  span: Span;
  sight: Sight;
  /** The days passed under a finger held at the edge. */
  seen: Sight;
  hasMoved: boolean;
}

/** The dates of the tilted map, as a line to slide: pull the period, one of its ends, or the days beside it. */
export function Slider({ moment, range, now, onChange }: Props) {
  const today = dayOf(now);
  const chosen = daysIn(range, today);
  const limits = { first: Math.min(0, chosen.from), last: daysIn(daysAround(range, today), today).to };
  const span = slidStore.use() ?? chosen;

  const line = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setWidth(line.current!.getBoundingClientRect().width));
    observer.observe(line.current!);
    setWidth(line.current!.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  // The days stay where they were left until the period changes.
  const asked = `${chosen.from} ${chosen.to}`;
  const key = `${asked} ${width}`;
  const [kept, setKept] = useState<{ key: string; sight: Sight } | null>(null);
  const sight = kept?.key === key ? kept.sight : sightOf(chosen, width, limits, kept?.sight);
  const keep = (next: Sight) => setKept({ key, sight: next });

  /** The dates that the time started to play from: others chosen elsewhere stop it. */
  const [playing, setPlaying] = useState<string | null>(null);
  const isPlaying = playing === asked;
  const drag = useRef<Drag | null>(null);
  const goal = useRef<Span | null>(null);
  const frame = useRef(0);
  const stop = () => {
    cancelAnimationFrame(frame.current);
    goal.current = null;
    setPlaying(null);
  };
  /** Calls back at each frame with the seconds since the last one, until it says that it is over. */
  const run = (step: (seconds: number) => boolean) => {
    let last = performance.now();
    const next = (time: number) => {
      const seconds = Math.max(0, Math.min(0.06, (time - last) / 1000));
      last = time;
      if (step(seconds)) frame.current = requestAnimationFrame(next);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(next);
  };

  useEffect(() => () => {
    cancelAnimationFrame(frame.current);
    slidStore.set(null);
  }, [frame]);

  const glide = (to: Span, from: Span, seen: Sight) => {
    stop();
    goal.current = to;
    const end = sightOf(to, width, limits, seen);
    const { matches: isStill } = matchMedia('(prefers-reduced-motion: reduce)');
    let part = isStill ? 1 : 0;
    run((seconds) => {
      part = Math.min(1, part + (seconds * 1000) / SETTLE_MS);
      const eased = 1 - (1 - part) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * eased;
      slidStore.set({ from: mix(from.from, to.from), to: mix(from.to, to.to) });
      keep({ first: mix(seen.first, end.first), unit: mix(seen.unit, end.unit) });
      if (part < 1) return true;
      goal.current = null;
      if (to.from === chosen.from && to.to === chosen.to) slidStore.set(null);
      else onChange(slidMoment(to, chosen, moment, now));
      return false;
    });
  };

  // The address has caught up with the finger, or other dates were chosen elsewhere.
  const known = useRef(asked);
  useEffect(() => {
    if (known.current === asked) return;
    known.current = asked;
    cancelAnimationFrame(frame.current);
    goal.current = null;
    slidStore.set(null);
  });
  // What is touched while the time plays stops it, and stays in sight.
  useEffect(() => chosenStore.subscribe(() => {
    if (isPlaying) glide(settledAround(span, chosenStore.get().at), span, sight);
  }));

  const play = () => {
    if (isPlaying) {
      glide(settled(span, 'period'), span, sight);
      return;
    }
    stop();
    setPlaying(asked);
    const length = span.to - span.from;
    let from = span.to >= limits.last - 0.05 ? 0 : span.from;
    let { first } = sight;
    run((seconds) => {
      from = Math.min(limits.last - length, from + (seconds * length) / PLAY_S);
      const at = { from, to: from + length };
      first += (within(from - 1.5) - first) * Math.min(1, seconds * 4);
      slidStore.set(at);
      keep({ ...sight, first });
      if (at.to < limits.last) return true;
      glide(settled(at, 'period'), at, { ...sight, first });
      return false;
    });
  };

  /** Some days always stay in sight. */
  const within = (first: number) => Math.max(limits.first, Math.min(first, limits.last - width / sight.unit + 1));
  const xOf = ({ clientX }: PointerEvent) => clientX - line.current!.getBoundingClientRect().left;
  const follow = ({ held, from, x, span: before, sight: old, seen }: Drag) => {
    if (held === 'days') keep({ ...old, first: within(old.first - (x - from) / old.unit) });
    else {
      slidStore.set(pulled(before, held, toDay(x, seen) - toDay(from, old), limits));
      keep(seen);
    }
  };
  const onPointerDown = (event: PointerEvent) => {
    if (drag.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stop();
    const x = xOf(event);
    const finger: Drag = { pointer: event.pointerId, held: heldAt(x, span, sight), from: x, x, span, sight, seen: sight, hasMoved: false };
    drag.current = finger;
    keep(sight);
    run((seconds) => {
      if (drag.current !== finger) return false;
      const side = finger.x < BORDER ? -1 : finger.x > width - BORDER ? 1 : 0;
      if (finger.hasMoved && side !== 0 && finger.held !== 'days') {
        finger.seen = { ...sight, first: within(finger.seen.first + side * seconds * PASSING) };
        follow(finger);
      }
      return true;
    });
  };
  const onPointerMove = (event: PointerEvent) => {
    const finger = drag.current;
    if (finger?.pointer !== event.pointerId) return;
    finger.x = xOf(event);
    finger.hasMoved ||= Math.abs(finger.x - finger.from) > STILL;
    if (finger.hasMoved) follow(finger);
  };
  const onPointerEnd = ({ type, pointerId }: PointerEvent) => {
    const finger = drag.current;
    if (finger?.pointer !== pointerId) return;
    drag.current = null;
    stop();
    if (finger.held === 'days') {
      if (finger.hasMoved || type === 'pointercancel') {
        // Taken while the period was still moving.
        if (slidStore.get()) glide(settled(span, 'period'), span, sight);
        return;
      }
      // A day that is touched becomes the first one.
      const day = Math.floor(toDay(finger.from, finger.sight));
      const from = Math.max(limits.first, Math.min(day, limits.last - 1));
      const whole = settled(span, 'period');
      glide({ from, to: from + whole.to - whole.from }, span, sight);
    } else glide(settled(span, finger.held), span, sight);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    glide(pulled(goal.current ?? settled(span, 'period'), 'period', step, limits), span, sight);
  };

  const [left, right] = [toPixel(span.from, sight), toPixel(span.to, sight)];
  const shown = settled(span, 'period');
  return (
    <div className="slider">
      <IconButton icon={isPlaying ? 'pause' : 'try'} label={isPlaying ? 'Arrêter' : 'Faire défiler le temps'} onClick={play} />
      <svg
        ref={line} height={HEIGHT} role="slider" tabIndex={0} aria-label="Période : glisser pour la décaler"
        aria-valuemin={limits.first} aria-valuemax={limits.last} aria-valuenow={shown.from}
        aria-valuetext={shortRangeText({ start: `${addDays(today, shown.from)}T00:00`, end: `${addDays(today, shown.to - 1)}T23:59` }, now)}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onKeyDown={onKeyDown}
      >
        {labelsOf(sight, width, limits, today).map(({ day, x, above, number }) => (
          <g key={day} className={x > left && x < right ? 'in' : undefined}>
            <text x={x} y={12}>{above}</text>
            <text x={x} y={28} className="number">{number}</text>
          </g>
        ))}
        <path d={`M${Math.max(0, toPixel(limits.first, sight))} ${LINE}H${width}`} />
        <path className="period" d={`M${left} ${LINE}H${right}`} />
        <circle cx={left} cy={LINE} r={5.5} />
        <circle cx={right} cy={LINE} r={5.5} />
      </svg>
    </div>
  );
}
