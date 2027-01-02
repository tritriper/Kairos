import type { Pixel } from '../map/groups.ts';

/** What two fingers did since the last call. */
export interface Pinch {
  /** How much they spread. */
  factor: number;
  /** Where their middle is across, and how far it went. */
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
/** A wheel does not say when it ends: after this long without turning, in milliseconds. */
const WHEEL_MS = 160;
/** In pixels: a line of a wheel that counts in lines, and the most that one turn zooms by. */
const [LINE, NOTCH] = [16, 30];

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

  const stop = new AbortController();
  const on = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'click', act: (event: PointerEvent) => void) =>
    element.addEventListener(name, act, { signal: stop.signal });
  on('pointerdown', (event) => {
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, at(event));
    if (fingers.size === 1) [start, along, met] = [at(event), null, null];
    if (fingers.size === 2) [met, along] = [pair(), null];
    isTouch = fingers.size === 1 && event.button !== 2;
  });
  on('pointermove', (event) => {
    const old = fingers.get(event.pointerId);
    if (!old) return;
    const now = at(event);
    // Until the direction is known, nothing is told, nor lost.
    const before = along && fingers.size === 2 ? pair() : met;
    fingers.set(event.pointerId, now);
    if (before && met && fingers.size === 2) {
      const after = pair();
      const [x, y] = [Math.max(Math.abs(after.across - met.across), Math.abs(after.x - met.x)), Math.abs(after.up - met.up)];
      if (!along && Math.max(x, y) < STILL) return;
      along ??= y > x * STEEP ? 'y' : 'x';
      onPinch({ factor: after.gap / before.gap, x: after.x, by: after.x - before.x }, along);
    }
    if (fingers.size !== 1 || met) return;
    const [x, y] = [now.x - start.x, now.y - start.y];
    if (isTouch && Math.hypot(x, y) < STILL) return;
    isTouch = false;
    along ??= Math.abs(x) > Math.abs(y) ? 'x' : 'y';
    onDrag({ x: now.x - old.x, y: now.y - old.y }, along);
  });
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId) || fingers.size > 0) return;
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
  let turning: ReturnType<typeof setTimeout> | undefined;
  // Two fingers on a touchpad: side by side they are a wheel, and spreading a wheel with Ctrl.
  element.addEventListener('wheel', (event) => {
    const unit = event.deltaMode === 0 ? 1 : LINE;
    const [x, y] = [event.deltaX * unit, event.deltaY * unit];
    if (!event.ctrlKey && Math.abs(x) <= Math.abs(y)) return;
    event.preventDefault();
    if (event.ctrlKey) onPinch({ factor: Math.exp(-Math.max(-NOTCH, Math.min(NOTCH, y)) / 100), x: at(event).x, by: 0 }, 'x');
    else onDrag({ x: -x, y: 0 }, 'x');
    clearTimeout(turning);
    turning = setTimeout(onEnd, WHEEL_MS);
  }, { signal: stop.signal, passive: false });
  return () => {
    clearTimeout(turning);
    stop.abort();
  };
}
