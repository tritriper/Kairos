import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { IconButton } from '../Icon.tsx';
import { chosenStore, slidStore } from '../map/map-store.ts';
import { daysIn, type Span } from '../map/timed.ts';
import { daysAround } from '../spacetime/days.ts';
import { addDays, dayOf, type Range } from './days.ts';
import type { Moment } from './moment.ts';
import { heldAt, labelsOf, pulled, settled, settledAround, sightOf, slidMoment, THROW_MS, thrown, toDay, toPixel, touched, type Held, type Sight } from './slider.ts';
import { shortRangeText } from './texts.ts';

const HEIGHT = 50;
const LINE = 39;
/** Less than this, in pixels, the finger only trembled. */
const STILL = 3;
const SETTLE_MS = 220;
/** After this long without moving, the finger had stopped: the days are not thrown. */
const STOPPED_MS = 70;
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
  /** It caught the days while they were moving. */
  hasCaught: boolean;
  /** How fast it goes, in pixels a millisecond, and when it last moved. */
  speed: number;
  time: number;
}

/** The dates of the tilted map, as a line: the days slide under the period, which stays in place, and its ends are pulled. */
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
  // Else the browser takes a button touched just after a throw for a finger that stops its own scrolling, and drops the click.
  useEffect(() => {
    const svg = line.current!;
    const onTouch = (event: TouchEvent) => event.preventDefault();
    svg.addEventListener('touchstart', onTouch, { passive: false });
    return () => svg.removeEventListener('touchstart', onTouch);
  }, []);

  /** The days in sight while an end is pulled, and until the period is back in its place or other dates are chosen. */
  const [kept, keep] = useState<Sight | null>(null);
  const sight = kept ?? sightOf(span, width);
  const asked = `${chosen.from} ${chosen.to}`;
  const [isPlaying, setPlaying] = useState(false);
  const [keptFor, setKeptFor] = useState(asked);
  if (keptFor !== asked) {
    setKeptFor(asked);
    keep(null);
    setPlaying(false);
  }

  const drag = useRef<Drag | null>(null);
  const goal = useRef<Span | null>(null);
  const frame = useRef(0);
  const stop = () => {
    cancelAnimationFrame(frame.current);
    goal.current = null;
    setPlaying(false);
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

  const finish = (to: Span) => {
    stop();
    keep(null);
    if (to.from === chosen.from && to.to === chosen.to) slidStore.set(null);
    else onChange(slidMoment(to, chosen, moment, now));
  };
  const glide = (to: Span, from = span, seen = sight, duration = SETTLE_MS) => {
    stop();
    goal.current = to;
    const end = sightOf(to, width);
    const { matches: isStill } = matchMedia('(prefers-reduced-motion: reduce)');
    let part = isStill ? 1 : 0;
    run((seconds) => {
      part = Math.min(1, part + (seconds * 1000) / duration);
      const eased = 1 - (1 - part) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * eased;
      slidStore.set({ from: mix(from.from, to.from), to: mix(from.to, to.to) });
      keep({ first: mix(seen.first, end.first), unit: mix(seen.unit, end.unit) });
      if (part < 1) return true;
      finish(to);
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
  // A button touched while the days still glide, to another view for instance, finds the dates where they were going.
  useEffect(() => {
    const onButton = ({ target }: Event) => {
      const button = (target as Element).closest('a, button');
      if (goal.current && button && !line.current!.parentElement!.contains(button)) finish(goal.current);
    };
    document.addEventListener('pointerdown', onButton, true);
    return () => document.removeEventListener('pointerdown', onButton, true);
  });
  // What is touched while the time plays stops it, and stays in sight.
  useEffect(() => chosenStore.subscribe(() => {
    if (isPlaying) glide(settledAround(span, chosenStore.get().at));
  }));

  const play = () => {
    if (isPlaying) {
      glide(settled(span, 'days'));
      return;
    }
    stop();
    keep(null);
    setPlaying(true);
    const length = span.to - span.from;
    let from = span.to >= limits.last - 0.05 ? 0 : span.from;
    run((seconds) => {
      from = Math.min(limits.last - length, from + (seconds * length) / PLAY_S);
      const at = { from, to: from + length };
      slidStore.set(at);
      if (at.to < limits.last) return true;
      glide(settled(at, 'days'), at, sightOf(at, width));
      return false;
    });
  };

  const xOf = ({ clientX }: PointerEvent) => clientX - line.current!.getBoundingClientRect().left;
  /** Where the finger brings the period. Under it, the days follow the finger and the period stays. */
  const follow = ({ held, from, x, span: before, sight: old, seen }: Drag) => {
    const next = held === 'days' ? pulled(before, held, (from - x) / old.unit, limits) : pulled(before, held, toDay(x, seen) - toDay(from, old), limits);
    slidStore.set(next);
    keep(held === 'days' ? { ...old, first: old.first + next.from - before.from } : seen);
    return next;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (drag.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const hasCaught = isPlaying || goal.current !== null;
    stop();
    const x = xOf(event);
    const finger: Drag = { pointer: event.pointerId, held: heldAt(x, span, sight), from: x, x, span, sight, seen: sight, hasMoved: false, hasCaught, speed: 0, time: event.timeStamp };
    drag.current = finger;
    keep(sight);
    run((seconds) => {
      if (drag.current !== finger) return false;
      const side = finger.x < BORDER ? -1 : finger.x > width - BORDER ? 1 : 0;
      if (finger.hasMoved && side !== 0 && finger.held !== 'days') {
        const [held, seen] = [slidStore.get(), finger.seen];
        finger.seen = { ...seen, first: seen.first + side * seconds * PASSING };
        const next = follow(finger);
        // The end can go no further: neither do the days.
        if (next.from === held?.from && next.to === held.to) keep(finger.seen = seen);
      }
      return true;
    });
  };
  const onPointerMove = (event: PointerEvent) => {
    const finger = drag.current;
    if (finger?.pointer !== event.pointerId) return;
    const x = xOf(event);
    const elapsed = event.timeStamp - finger.time;
    if (elapsed > 0) {
      finger.speed = elapsed > STOPPED_MS ? 0 : finger.speed + ((x - finger.x) / elapsed - finger.speed) * 0.5;
      finger.time = event.timeStamp;
    }
    finger.x = x;
    finger.hasMoved ||= Math.abs(finger.x - finger.from) > STILL;
    if (finger.hasMoved) follow(finger);
  };
  const onPointerEnd = ({ type, pointerId, timeStamp }: PointerEvent) => {
    const finger = drag.current;
    if (finger?.pointer !== pointerId) return;
    drag.current = null;
    const whole = settled(span, finger.held);
    if (type === 'pointercancel') glide(whole);
    else if (!finger.hasMoved) glide(finger.hasCaught ? whole : pulled(whole, 'days', touched(finger.from, finger.span, finger.sight), limits));
    else if (finger.held !== 'days') glide(whole);
    else {
      const by = timeStamp - finger.time > STOPPED_MS ? 0 : thrown(finger.speed, sight);
      glide(settled(pulled(span, 'days', by, limits), 'days'), span, sight, by === 0 ? SETTLE_MS : THROW_MS);
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    glide(pulled(goal.current ?? settled(span, 'days'), 'days', step, limits));
  };

  const [left, right] = [toPixel(span.from, sight), toPixel(span.to, sight)];
  const shown = settled(span, 'days');
  return (
    <div className="slider">
      <IconButton icon={isPlaying ? 'pause' : 'try'} label={isPlaying ? 'Arrêter' : 'Faire défiler le temps'} onClick={play} />
      <svg
        ref={line} height={HEIGHT} role="slider" tabIndex={0} aria-label="Période : faire glisser les dates"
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
        <path d={`M${Math.max(0, toPixel(limits.first, sight))} ${LINE}H${Math.min(width, toPixel(limits.last, sight))}`} />
        <path className="period" d={`M${left} ${LINE}H${right}`} />
        <circle cx={left} cy={LINE} r={5.5} />
        <circle cx={right} cy={LINE} r={5.5} />
      </svg>
    </div>
  );
}
