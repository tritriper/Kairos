import type { Pixel } from '../map/groups.ts';

export interface Gestures {
  onTouch: (at: Pixel) => void;
  /** One finger. `along`: the direction it started in. */
  onDrag: (move: Pixel, along: 'x' | 'y') => void;
  /** Two fingers: how much they spread since the last call, and how far they moved together. */
  onPinch: (factor: number, move: Pixel) => void;
  onEnd: () => void;
}

/** Less than this, in pixels, the finger only trembled. */
const STILL = 8;

/** Reads the fingers on an element. Returns what stops it. */
export function listen(element: HTMLElement, { onTouch, onDrag, onPinch, onEnd }: Gestures): () => void {
  const fingers = new Map<number, Pixel>();
  let start: Pixel = { x: 0, y: 0 };
  let along: 'x' | 'y' | null = null;
  let isTouch = false;
  const at = (event: PointerEvent): Pixel => {
    const { left, top } = element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const pair = () => {
    const [a, b] = [...fingers.values()] as [Pixel, Pixel];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  const stop = new AbortController();
  const on = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'click', act: (event: PointerEvent) => void) =>
    element.addEventListener(name, act, { signal: stop.signal });
  on('pointerdown', (event) => {
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, at(event));
    if (fingers.size === 1) [start, along] = [at(event), null];
    isTouch = fingers.size === 1;
  });
  on('pointermove', (event) => {
    const old = fingers.get(event.pointerId);
    if (!old) return;
    const now = at(event);
    if (fingers.size === 2) {
      const before = pair();
      fingers.set(event.pointerId, now);
      const after = pair();
      onPinch(after.gap / before.gap, { x: after.x - before.x, y: after.y - before.y });
      return;
    }
    fingers.set(event.pointerId, now);
    if (fingers.size !== 1) return;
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
  return () => stop.abort();
}
