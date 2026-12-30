import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { detailsOf, FAMILY_KEYS, LABELS, type Family } from './families.ts';
import { isApart, isOn, levelOf, LOWEST, setLevel, type Interests } from './interests.ts';
import { axisAt, levelAt, levelPoint, pointAt, REACH, type Radar as Shape } from './radar.ts';

const LEVELS = [1, 2, 3, 4, 5];
const NAME_WIDTH = 84;
/** Nothing beside the one at the top: on one line, it stays off the radar. */
const TOP_NAME_WIDTH = 130;
const EDGE = 4;
const ARROWS: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

interface Props {
  interests: Interests;
  onChange: (interests: Interests) => void;
  /** The family whose details are open. */
  open: Family | null;
  onOpen: (family: Family) => void;
}

/** The spider chart: touch or slide in a sector to set its family, slide to the centre to turn it off, touch a name for its details. */
export function Radar({ interests, onChange, open, onOpen }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const isInside = useRef(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const radius = Math.max(70, Math.min(125, (width - 150) / 2));
  const shape: Shape = { x: width / 2, y: radius + 50, radius, axes: FAMILY_KEYS.length };

  function place(event: PointerEvent) {
    const { left, top } = box.current!.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top] as const;
  }
  const levelled = (axis: number, [x, y]: readonly [number, number]) =>
    setLevel(interests, FAMILY_KEYS[axis]!, levelAt(shape, axis, x, y));
  function slide(axis: number, at: readonly [number, number]) {
    const next = levelled(axis, at);
    if (next !== interests) onChange(next);
  }
  // Judged by its position, not by what is under it: else the edge of level 5 would open the name next to it.
  function press(event: PointerEvent<HTMLDivElement>) {
    const at = place(event);
    isInside.current = Math.hypot(at[0] - shape.x, at[1] - shape.y) <= radius + REACH;
    const axis = axisAt(shape, ...at);
    if (axis === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setHeld(axis);
    // Even at the level it had: a touch also ends « Tout ».
    onChange(levelled(axis, at));
  }
  function nudge(event: KeyboardEvent, family: Family) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(setLevel(interests, family, levelOf(interests, family) + step));
  }

  return (
    <div
      ref={box}
      className="radar"
      style={{ height: 2 * radius + 100 }}
      onPointerDown={press}
      // The axis was chosen when the finger landed: sliding only changes its level.
      onPointerMove={(event) => held !== null && slide(held, place(event))}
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
            {FAMILY_KEYS.map((family, i) => {
              // Under the finger it stays, even at the level that turns it off.
              if (!isOn(interests, family) && i !== held) return null;
              const [cx, cy] = levelPoint(shape, i, levelOf(interests, family));
              return (
                <g key={family}>
                  {apartLevels(interests, family).map((level) => {
                    const [x, y] = levelPoint(shape, i, level);
                    return <circle key={level} cx={x} cy={y} r="4.5" className="apart" />;
                  })}
                  <circle cx={cx} cy={cy} r={i === held ? 9 : 5.5} className={i === held ? 'held' : ''} />
                </g>
              );
            })}
          </svg>
          {FAMILY_KEYS.map((family, i) => {
            const [x, y] = pointAt(shape, i, radius + 24);
            const side = ((x - shape.x) / (radius + 24)) * 20;
            const nameWidth = i === 0 ? TOP_NAME_WIDTH : NAME_WIDTH;
            const left = Math.max(nameWidth / 2 + EDGE, Math.min(width - nameWidth / 2 - EDGE, x + side));
            const on = isOn(interests, family);
            const level = levelOf(interests, family);
            const apart = detailsOf(family).filter((detail) => isApart(interests, detail)).length;
            const state = `${on ? `niveau ${level} sur 5` : 'coupé'}${apart > 0 ? `, ${apart} à part` : ''}`;
            return (
              <button
                key={family}
                className={`name ${on ? '' : 'off'} ${i === held ? 'held' : ''}`}
                style={{ left, top: y, width: nameWidth }}
                aria-expanded={open === family}
                aria-label={`${LABELS[family]}, ${state}. Flèches pour changer le niveau.`}
                onClick={() => onOpen(family)}
                onKeyDown={(event) => nudge(event, family)}
              >
                <span>{LABELS[family]}</span> <b className="opens">{on ? level : 'coupé'}</b>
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

/** Where the details set apart are, each level once. */
function apartLevels(interests: Interests, family: Family): number[] {
  const apart = detailsOf(family).filter((detail) => isApart(interests, detail));
  return [...new Set(apart.map((detail) => (isOn(interests, detail) ? levelOf(interests, detail) : LOWEST)))];
}

/** The radar as a small picture, for the button that opens it. */
export function RadarIcon({ interests }: { interests: Interests }) {
  return (
    <svg className="radar-icon" width="30" height="30" viewBox="0 0 120 120" aria-hidden="true">
      <Web shape={{ x: 60, y: 60, radius: 54, axes: FAMILY_KEYS.length }} interests={interests} isSmall />
    </svg>
  );
}

function Web({ shape, interests, isSmall = false }: { shape: Shape; interests: Interests; isSmall?: boolean }) {
  const ring = (level: number) => FAMILY_KEYS.map((_, i) => levelPoint(shape, i, level).join()).join(' ');
  const area = FAMILY_KEYS
    .map((family, i) => (isOn(interests, family) ? levelPoint(shape, i, levelOf(interests, family)) : [shape.x, shape.y]).join())
    .join(' ');
  return (
    <>
      {LEVELS.filter((level) => !isSmall || level === 5).map((level) => (
        <polygon key={level} points={ring(level)} className={`ring ${level === 3 ? 'middle' : ''}`} />
      ))}
      {!isSmall && FAMILY_KEYS.map((family, i) => {
        const [x2, y2] = levelPoint(shape, i, 5);
        return <line key={family} x1={shape.x} y1={shape.y} x2={x2} y2={y2} />;
      })}
      <polygon points={area} className="area" />
    </>
  );
}
