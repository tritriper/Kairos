import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pixel } from '../map/groups.ts';
import { listen } from './gestures.ts';

const add = (to: Pixel, { x, y }: Pixel) => Object.assign(to, { x: to.x + x, y: to.y + y });

/** A canvas without a browser, and what the fingers on it asked. */
function canvas() {
  const asked = { touches: 0, drag: { x: 0, y: 0 }, factor: 1 };
  const element = Object.assign(new EventTarget(), { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  listen(element as unknown as HTMLElement, {
    onTouch: () => (asked.touches += 1),
    onDrag: (move) => add(asked.drag, move),
    onPinch: (factor) => (asked.factor *= factor),
    onEnd() {},
  });
  const send = (type: string, pointerId: number, [clientX, clientY]: [number, number], more = {}) =>
    element.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button: 0, ctrlKey: false, ...more }));
  /** Two fingers, a step each in turn, as a phone tells it. */
  const two = (a: [number, number][], b: [number, number][]) => {
    send('pointerdown', 1, a[0]!);
    send('pointerdown', 2, b[0]!);
    for (let index = 1; index < a.length; index += 1) {
      send('pointermove', 1, a[index]!);
      send('pointermove', 2, b[index]!);
    }
    send('pointerup', 1, a.at(-1)!);
    send('pointerup', 2, b.at(-1)!);
  };
  return { asked, send, two };
}

const path = (step: (index: number) => [number, number]) => Array.from({ length: 21 }, (_, index) => step(index));

test('one finger moves, and touches nothing', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100]);
  send('pointermove', 1, [130, 100]);
  send('pointermove', 1, [130, 150]);
  send('pointerup', 1, [130, 150]);
  send('click', 1, [130, 150]);
  assert.deepEqual(asked, { touches: 0, drag: { x: 30, y: 50 }, factor: 1 });
});

test('a finger that trembles still touches, the right button does not', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100]);
  send('pointermove', 1, [103, 101]);
  send('pointerup', 1, [103, 101]);
  send('click', 1, [103, 101]);
  send('pointerdown', 1, [100, 100], { button: 2 });
  send('pointerup', 1, [100, 100], { button: 2 });
  assert.deepEqual(asked, { touches: 1, drag: { x: 0, y: 0 }, factor: 1 });
});

test('two fingers spread, and move nothing', () => {
  const { asked, two } = canvas();
  two(path((i) => [150 - 3 * i, 200]), path((i) => [250 + 3 * i, 200]));
  assert.ok(asked.factor > 2.1 && asked.factor < 2.3, String(asked.factor));
  assert.deepEqual(asked.drag, { x: 0, y: 0 });
});

test('two fingers that go the same way ask for nothing', () => {
  const { asked, two } = canvas();
  two(path((i) => [150, 300 - 5 * i]), path((i) => [250, 300 - 5 * i]));
  assert.ok(Math.abs(asked.factor - 1) < 1e-9);
});
