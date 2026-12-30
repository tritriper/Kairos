import type { Pixel } from '../map/groups.ts';
import type { Move } from './model.ts';

export interface Gestures {
  onTouch: (at: Pixel) => void;
  /** One finger. `along`: the direction it started in. */
  onDrag: (move: Pixel, along: 'x' | 'y') => void;
  /** Two fingers: what they did since the last call. */
  onPinch: (move: Required<Move>) => void;
  /** Two fingers side by side, up or down together; or the right button of a mouse, or Ctrl, in any direction. */
  onTurn: (move: Pixel) => void;
  onEnd: () => void;
}

/** Less than this, in pixels, the finger only trembled. */
const STILL = 8;
/** Two fingers never leave together: how far the first one goes before the other counts as still. */
const ALONE = 20;
/** In radians. Less than this, two fingers that spread did not mean to turn. */
const TURNED = 0.2;

/** Reads the fingers on an element. Returns what stops it. */
export function listen(element: HTMLElement, { onTouch, onDrag, onPinch, onTurn, onEnd }: Gestures): () => void {
  const fingers = new Map<number, Pixel>();
  let start: Pixel = { x: 0, y: 0 };
  let along: 'x' | 'y' | null = null;
  let isTouch = false;
  let isTurning = false;
  /** Where the two fingers started, and what they do once it is known. */
  let starts = new Map<number, Pixel>();
  let doing: 'pinch' | 'tilt' | null = null;
  let turned = 0;
  const at = (event: PointerEvent): Pixel => {
    const { left, top } = element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const pair = () => {
    const [a, b] = [...fingers.values()] as [Pixel, Pixel];
    const [x, y] = [b.x - a.x, b.y - a.y];
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, gap: Math.max(1, Math.hypot(x, y)), angle: Math.atan2(y, x) };
  };
  const startTwo = () => {
    [starts, doing, turned] = [new Map(fingers), null, 0];
  };
  const intent = (): typeof doing => {
    const ways = [...fingers].map(([id, { x, y }]) => ({ x: x - starts.get(id)!.x, y: y - starts.get(id)!.y }));
    const lengths = ways.map(({ x, y }) => Math.hypot(x, y));
    if (Math.max(...lengths) < STILL) return null;
    if (Math.min(...lengths) < STILL / 2) return Math.max(...lengths) < ALONE ? null : 'pinch';
    const [a, b] = [...starts.values()] as [Pixel, Pixel];
    const areSideBySide = Math.abs(a.x - b.x) > Math.abs(a.y - b.y);
    const areVertical = ways.every(({ x, y }) => Math.abs(y) > Math.abs(x)) && ways[0]!.y * ways[1]!.y > 0;
    return areSideBySide && areVertical ? 'tilt' : 'pinch';
  };
  const moveTwo = (event: PointerEvent, now: Pixel) => {
    const before = pair();
    fingers.set(event.pointerId, now);
    const after = pair();
    doing ??= intent();
    if (doing === 'tilt') onTurn({ x: 0, y: after.middle.y - before.middle.y });
    if (doing !== 'pinch') return;
    const turn = Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle));
    const isMeant = Math.abs(turned) >= TURNED;
    turned += turn;
    onPinch({ from: before.middle, to: after.middle, factor: after.gap / before.gap, turn: isMeant ? turn : 0 });
  };

  const stop = new AbortController();
  const on = (name: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'click' | 'contextmenu', act: (event: PointerEvent) => void) =>
    element.addEventListener(name, act, { signal: stop.signal });
  on('pointerdown', (event) => {
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, at(event));
    if (fingers.size === 1) [start, along] = [at(event), null];
    if (fingers.size === 2) startTwo();
    isTurning = event.button === 2 || event.ctrlKey;
    isTouch = fingers.size === 1 && event.button !== 2;
  });
  on('pointermove', (event) => {
    const old = fingers.get(event.pointerId);
    if (!old) return;
    const now = at(event);
    if (fingers.size === 2) {
      moveTwo(event, now);
      return;
    }
    fingers.set(event.pointerId, now);
    if (fingers.size !== 1) return;
    const [x, y] = [now.x - start.x, now.y - start.y];
    if (isTouch && Math.hypot(x, y) < STILL) return;
    isTouch = false;
    const move = { x: now.x - old.x, y: now.y - old.y };
    if (isTurning) {
      onTurn(move);
      return;
    }
    along ??= Math.abs(x) > Math.abs(y) ? 'x' : 'y';
    onDrag(move, along);
  });
  const lift = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    // Of three fingers, two others may be left.
    if (fingers.size === 2) startTwo();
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
  // The right button turns.
  on('contextmenu', (event) => event.preventDefault());
  return () => stop.abort();
}
