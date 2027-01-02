import type { Pixel } from '../map/groups.ts';

/** What two fingers have done since they met: counted from there, what goes too far comes back to the same place. */
export interface Pinch {
  /** They have just met. */
  isFirst: boolean;
  /** How much they have spread. */
  factor: number;
  /** Where their middle was across, and how far it went. */
  x: number;
  by: number;
}

export interface Gestures {
  onTouch: (at: Pixel) => void;
  /** One finger. `along`: the direction it started in. */
  onDrag: (move: Pixel, along: 'x' | 'y') => void;
  /** Two fingers. `along`: whether they spread across, or up and down. */
  onPinch: (pinch: Pinch, along: 'x' | 'y') => void;
  onEnd: () => void;
}

/** Less than this, in pixels, the finger only trembled. */
const STILL = 8;
/** A thumb and a finger are seldom level: they spread up and down only when it is clear. */
const STEEP = 1.7;
/** Side by side, two fingers never stay exactly as far from each other: across, this many pixels are not a spread. */
const LOOSE = 24;
/** A wheel does not say when it ends: after this long without turning, in milliseconds. */
const WHEEL_MS = 160;
/** In pixels: a line of a wheel that counts in lines, and the most that one turn zooms by. */
const [LINE, NOTCH] = [16, 45];

/** Reads the fingers on an element. Returns what stops it. */
export function listen(element: HTMLElement, { onTouch, onDrag, onPinch, onEnd }: Gestures): () => void {
  const fingers = new Map<number, Pixel>();
  let start: Pixel = { x: 0, y: 0 };
  let along: 'x' | 'y' | null = null;
  let isTouch = false;
  const at = (event: MouseEvent): Pixel => {
    const { left, top } = element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const pair = () => {
    const [a, b] = [...fingers.values()] as [Pixel, Pixel];
    const [across, up] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
    return { across, up, gap: Math.max(1, Math.hypot(across, up)), x: (a.x + b.x) / 2 };
  };
  /** Where two fingers were when they met. The one that stays after them does nothing. */
  let met: ReturnType<typeof pair> | null = null;
  let isFirst = true;
  const meet = () => {
    [met, along, isFirst] = [pair(), null, true];
  };
  let turning: ReturnType<typeof setTimeout> | undefined;
  /** How much the wheel has spread since it began. */
  let turned: number | null = null;
  const endTurn = () => {
    clearTimeout(turning);
    [turning, turned] = [undefined, null];
    onEnd();
  };

  const stop = new AbortController();
  const on = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'click', act: (event: PointerEvent) => void) =>
    element.addEventListener(name, act, { signal: stop.signal });
  on('pointerdown', (event) => {
    if (turning) endTurn();
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, at(event));
    if (fingers.size === 1) [start, along, met] = [at(event), null, null];
    if (fingers.size === 2) meet();
    isTouch = fingers.size === 1 && event.button !== 2;
  });
  on('pointermove', (event) => {
    const old = fingers.get(event.pointerId);
    if (!old) return;
    const now = at(event);
    fingers.set(event.pointerId, now);
    if (met && fingers.size === 2) {
      const after = pair();
      const [x, y] = [Math.max(Math.abs(after.across - met.across), Math.abs(after.x - met.x)), Math.abs(after.up - met.up)];
      if (!along && Math.max(x, y) < STILL) return;
      along ??= y > x * STEEP ? 'y' : 'x';
      const more = after.gap - met.gap;
      const spread = along === 'y' ? more : Math.sign(more) * Math.max(0, Math.abs(more) - LOOSE);
      onPinch({ isFirst, factor: (met.gap + spread) / met.gap, x: met.x, by: after.x - met.x }, along);
      isFirst = false;
    }
    if (fingers.size !== 1 || met) return;
    const [x, y] = [now.x - start.x, now.y - start.y];
    if (isTouch && Math.hypot(x, y) < STILL) return;
    isTouch = false;
    along ??= Math.abs(x) > Math.abs(y) ? 'x' : 'y';
    onDrag({ x: now.x - old.x, y: now.y - old.y }, along);
  });
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (fingers.size === 2) meet();
    if (fingers.size > 0) return;
    if (event.type === 'pointercancel') isTouch = false;
    if (!isTouch) onEnd();
  };
  on('pointerup', lift);
  on('pointercancel', lift);
  // Not when the finger lifts: the click that follows would go to what the touch has just opened under it.
  on('click', (event) => {
    if (isTouch) onTouch(at(event));
    isTouch = false;
  });
  // Two fingers on a touchpad: side by side they are a wheel, and spreading a wheel with Ctrl.
  element.addEventListener('wheel', (event) => {
    const unit = event.deltaMode === 0 ? 1 : LINE;
    const [x, y] = [event.deltaX * unit, event.deltaY * unit];
    if (!event.ctrlKey && Math.abs(x) <= Math.abs(y)) return;
    event.preventDefault();
    if (fingers.size > 0) return;
    if (event.ctrlKey) {
      const factor = (turned ?? 1) * Math.exp(-Math.max(-NOTCH, Math.min(NOTCH, y)) / 100);
      onPinch({ isFirst: turned === null, factor, x: at(event).x, by: 0 }, 'x');
      turned = factor;
    } else {
      onDrag({ x: -x, y: 0 }, 'x');
      turned = null;
    }
    clearTimeout(turning);
    turning = setTimeout(endTurn, WHEEL_MS);
  }, { signal: stop.signal, passive: false });
  return () => {
    clearTimeout(turning);
    stop.abort();
  };
}
