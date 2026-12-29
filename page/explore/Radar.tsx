import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { isOn, LABELS, setLevel, toggle, type Interests } from './interests.ts';
import { axisAt, levelAt, levelPoint, pointAt, REACH, type Radar as Shape } from './radar.ts';

const LEVELS = [1, 2, 3, 4, 5];
const NAME_WIDTH = 78;
const EDGE = 4;
const ARROWS: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

interface Props {
  interests: Interests;
  onChange: (interests: Interests) => void;
}

/** The spider chart: touch or slide in a sector to set its level, slide to the centre or touch a name to turn it off. */
export function Radar({ interests, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const isInside = useRef(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const { axes } = interests;
  const radius = Math.max(70, Math.min(125, (width - 150) / 2));
  const shape: Shape = { x: width / 2, y: radius + 50, radius, axes: axes.length };

  function place(event: PointerEvent) {
    const { left, top } = box.current!.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top] as const;
  }
  function set(axis: number, [x, y]: readonly [number, number]) {
    const { key, level } = axes[axis]!;
    const next = levelAt(shape, axis, x, y);
    if (next !== level || !isOn(interests, key)) onChange(setLevel(interests, key, next));
  }
  // Judged by its position, not by what is under it: else the edge of level 5 would turn off the name next to it.
  function press(event: PointerEvent<HTMLDivElement>) {
    const at = place(event);
    isInside.current = Math.hypot(at[0] - shape.x, at[1] - shape.y) <= radius + REACH;
    const axis = axisAt(shape, ...at);
    if (axis === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setHeld(axis);
    set(axis, at);
  }
  function nudge(event: KeyboardEvent, axis: number) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const { key, level } = axes[axis]!;
    onChange(setLevel(interests, key, level + step));
  }

  return (
    <div
      ref={box}
      className="radar"
      style={{ height: 2 * radius + 100 }}
      onPointerDown={press}
      // The axis was chosen when the finger landed: sliding only changes its level.
      onPointerMove={(event) => held !== null && set(held, place(event))}
      onPointerUp={() => setHeld(null)}
      onPointerCancel={() => setHeld(null)}
      onClickCapture={(event) => {
        // `detail` is 0 for a click made with the keyboard.
        if (isInside.current && event.detail > 0) event.stopPropagation();
        isInside.current = false;
      }}
    >
      {width > 0 && (
        <>
          <svg width={width} height={2 * radius + 100} aria-hidden="true">
            <Web shape={shape} interests={interests} />
            {axes.map((axis, i) => {
              // Under the finger it stays, even at the level that turns it off.
              if (!isOn(interests, axis.key) && i !== held) return null;
              const [cx, cy] = levelPoint(shape, i, axis.level);
              return <circle key={axis.key} cx={cx} cy={cy} r={i === held ? 9 : 5.5} className={i === held ? 'held' : ''} />;
            })}
          </svg>
          {axes.map(({ key, level }, i) => {
            const [x, y] = pointAt(shape, i, radius + 24);
            const side = ((x - shape.x) / (radius + 24)) * 20;
            const left = Math.max(NAME_WIDTH / 2 + EDGE, Math.min(width - NAME_WIDTH / 2 - EDGE, x + side));
            const on = isOn(interests, key);
            return (
              <button
                key={key}
                className={`name ${on ? '' : 'off'} ${i === held ? 'held' : ''}`}
                style={{ left, top: y, width: NAME_WIDTH }}
                aria-pressed={on}
                aria-label={`${LABELS[key]}, ${on ? `niveau ${level} sur 5` : 'coupé'}. Flèches pour changer le niveau.`}
                onClick={() => onChange(toggle(interests, key))}
                onKeyDown={(event) => nudge(event, i)}
              >
                {LABELS[key]} <b>{level}</b>
              </button>
            );
          })}
          <div
            className="touch"
            style={{ left: shape.x - radius - REACH, top: shape.y - radius - REACH, width: 2 * (radius + REACH), height: 2 * (radius + REACH) }}
          />
        </>
      )}
    </div>
  );
}

/** The radar as a small picture, for the button that opens it. */
export function RadarIcon({ interests }: { interests: Interests }) {
  return (
    <svg className="radar-icon" width="30" height="30" viewBox="0 0 120 120" aria-hidden="true">
      <Web shape={{ x: 60, y: 60, radius: 54, axes: interests.axes.length }} interests={interests} isSmall />
    </svg>
  );
}

function Web({ shape, interests, isSmall = false }: { shape: Shape; interests: Interests; isSmall?: boolean }) {
  const ring = (level: number) => interests.axes.map((_, i) => levelPoint(shape, i, level).join()).join(' ');
  const area = interests.axes
    .map(({ key, level }, i) => (isOn(interests, key) ? levelPoint(shape, i, level) : [shape.x, shape.y]).join())
    .join(' ');
  return (
    <>
      {LEVELS.filter((level) => !isSmall || level === 5).map((level) => (
        <polygon key={level} points={ring(level)} className={`ring ${level === 3 ? 'middle' : ''}`} />
      ))}
      {!isSmall && interests.axes.map(({ key }, i) => {
        const [x2, y2] = levelPoint(shape, i, 5);
        return <line key={key} x1={shape.x} y1={shape.y} x2={x2} y2={y2} />;
      })}
      <polygon points={area} className="area" />
    </>
  );
}
