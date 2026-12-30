import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pixel } from '../map/groups.ts';
import { listen } from './gestures.ts';
import type { Move } from './model.ts';

const add = (to: Pixel, { x, y }: Pixel) => Object.assign(to, { x: to.x + x, y: to.y + y });

/** A canvas without a browser, and what the fingers on it asked. */
function canvas() {
  const asked = { touches: 0, drag: { x: 0, y: 0 }, turn: { x: 0, y: 0 }, pinches: [] as Required<Move>[] };
  const element = Object.assign(new EventTarget(), { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  listen(element as unknown as HTMLElement, {
    onTouch: () => (asked.touches += 1),
    onDrag: (move) => add(asked.drag, move),
    onTurn: (move) => add(asked.turn, move),
    onPinch: (move) => asked.pinches.push(move),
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

test('one finger moves, and turns nothing', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100]);
  send('pointermove', 1, [130, 100]);
  send('pointermove', 1, [130, 150]);
  send('pointerup', 1, [130, 150]);
  assert.deepEqual(asked.drag, { x: 30, y: 50 });
  assert.deepEqual([asked.turn, asked.pinches, asked.touches], [{ x: 0, y: 0 }, [], 0]);
});

test('two fingers that spread zoom, without turning for a small angle', () => {
  const { asked, two } = canvas();
  two(path((i) => [150 - 3 * i, 200]), path((i) => [250 + 3 * i, 200 + i / 2]));
  const factor = asked.pinches.reduce((all, move) => all * move.factor, 1);
  assert.ok(factor > 1.8 && factor < 2.3, String(factor));
  assert.ok(asked.pinches.every(({ turn }) => turn === 0));
  assert.deepEqual([asked.turn, asked.drag], [{ x: 0, y: 0 }, { x: 0, y: 0 }]);
});

const round = (from: number) => path((i) => [200 + 80 * Math.cos(from + i * 0.05), 200 + 80 * Math.sin(from + i * 0.05)]);

test('two fingers that go round turn the same way', () => {
  const { asked, two } = canvas();
  two(round(0), round(Math.PI));
  const turn = asked.pinches.reduce((all, move) => all + move.turn, 0);
  assert.ok(turn > 0.6 && turn < 1, String(turn));
});

test('two fingers side by side, up together, tilt and nothing else', () => {
  const { asked, two } = canvas();
  two(path((i) => [150, 300 - 5 * i]), path((i) => [250, 300 - 5 * i]));
  assert.ok(asked.turn.y < -80 && asked.turn.x === 0);
  assert.deepEqual(asked.pinches, []);
});

test('two fingers sideways together move', () => {
  const { asked, two } = canvas();
  two(path((i) => [100 + 5 * i, 300]), path((i) => [200 + 5 * i, 300]));
  assert.ok(asked.pinches.at(-1)!.to.x - asked.pinches[0]!.from.x > 80);
  assert.equal(asked.turn.y, 0);
});

test('the right button of a mouse turns, and touches nothing', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100], { button: 2 });
  send('pointermove', 1, [140, 120]);
  send('pointerup', 1, [140, 120], { button: 2 });
  assert.deepEqual([asked.turn, asked.drag, asked.touches], [{ x: 40, y: 20 }, { x: 0, y: 0 }, 0]);
});

test('a finger lifted among three leaves two that still zoom', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 200]);
  send('pointerdown', 2, [200, 200]);
  send('pointerdown', 3, [300, 200]);
  send('pointerup', 1, [100, 200]);
  for (let i = 1; i <= 10; i += 1) {
    send('pointermove', 2, [200 - 5 * i, 200]);
    send('pointermove', 3, [300 + 5 * i, 200]);
  }
  assert.ok(asked.pinches.reduce((all, move) => all * move.factor, 1) > 1.5);
});
