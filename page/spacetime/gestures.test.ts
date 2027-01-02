import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pixel } from '../map/groups.ts';
import { listen } from './gestures.ts';

const add = (to: Pixel, { x, y }: Pixel) => Object.assign(to, { x: to.x + x, y: to.y + y });

/** A canvas without a browser, and what the fingers on it asked. */
function canvas() {
  const asked = { touches: 0, drag: { x: 0, y: 0 }, factor: 1, by: 0, ends: 0, along: '', meetings: 0 };
  const element = Object.assign(new EventTarget(), { setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  listen(element as unknown as HTMLElement, {
    onTouch: () => (asked.touches += 1),
    onDrag: (move) => add(asked.drag, move),
    onPinch({ isFirst, factor, by }, along) {
      if (isFirst) asked.meetings += 1;
      [asked.factor, asked.by] = [factor, by];
      asked.along = along;
    },
    onEnd: () => (asked.ends += 1),
  });
  const turn = (deltaX: number, deltaY: number, ctrlKey = false) => {
    const event = Object.assign(new Event('wheel', { cancelable: true }), { clientX: 0, clientY: 0, deltaMode: 0, deltaX, deltaY, ctrlKey });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  };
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
  return { asked, send, two, turn };
}

const path = (step: (index: number) => [number, number]) => Array.from({ length: 21 }, (_, index) => step(index));

test('one finger moves, and touches nothing', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100]);
  send('pointermove', 1, [130, 100]);
  send('pointermove', 1, [130, 150]);
  send('pointerup', 1, [130, 150]);
  send('click', 1, [130, 150]);
  assert.deepEqual([asked.touches, asked.drag, asked.factor], [0, { x: 30, y: 50 }, 1]);
});

test('a finger that trembles still touches, the right button does not', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 100]);
  send('pointermove', 1, [103, 101]);
  send('pointerup', 1, [103, 101]);
  send('click', 1, [103, 101]);
  send('pointerdown', 1, [100, 100], { button: 2 });
  send('pointerup', 1, [100, 100], { button: 2 });
  assert.deepEqual([asked.touches, asked.drag, asked.factor], [1, { x: 0, y: 0 }, 1]);
});

test('two fingers spread, and move nothing', () => {
  const { asked, two } = canvas();
  two(path((i) => [150 - 3 * i, 200]), path((i) => [250 + 3 * i, 200]));
  assert.equal(asked.factor, 1.96);
  assert.deepEqual(asked.drag, { x: 0, y: 0 });
  assert.deepEqual([asked.along, asked.by, asked.ends], ['x', 0, 1]);
});

test('two fingers that go the same way ask for nothing', () => {
  const { asked, two } = canvas();
  two(path((i) => [150, 300 - 5 * i]), path((i) => [250, 300 - 5 * i]));
  assert.ok(Math.abs(asked.factor - 1) < 1e-9);
});

test('a spread is up and down only when it is clear', () => {
  const ways = [[3, 0], [2, 3], [1, 4], [0, 3]].map(([x, y]) => {
    const { asked, two } = canvas();
    two(path((i) => [150 - x! * i, 200 - y! * i]), path((i) => [200 + x! * i, 300 + y! * i]));
    return asked.along;
  });
  assert.deepEqual(ways, ['x', 'x', 'y', 'y']);
});

test('two fingers side by side slide, and the one that stays does nothing', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 200]);
  send('pointerdown', 2, [200, 200]);
  // A real hand never keeps them exactly as far apart.
  for (const x of [20, 40, 60]) {
    send('pointermove', 1, [100 + x, 200]);
    send('pointermove', 2, [200 + x * 1.2, 200]);
  }
  assert.equal(asked.factor, 1);
  send('pointermove', 2, [260, 200]);
  send('pointerup', 1, [160, 200]);
  send('pointermove', 2, [200, 200]);
  assert.equal(asked.ends, 0);
  send('pointerup', 2, [200, 200]);
  assert.deepEqual([asked.by, asked.drag, asked.ends], [60, { x: 0, y: 0 }, 1]);
});

test('on a touchpad, two fingers slide and spread; up and down, the page scrolls', async () => {
  const { asked, turn } = canvas();
  assert.ok(turn(40, 5) && turn(0, -20, true) && !turn(5, 40));
  assert.deepEqual(asked.drag, { x: -40, y: 0 });
  assert.ok(asked.factor > 1.2 && asked.factor < 1.25);
  await new Promise((done) => setTimeout(done, 250));
  assert.equal(asked.ends, 1);
});

test('two fingers that come back have spread nothing', () => {
  const { asked, two } = canvas();
  const there = path((i) => [150 - 7 * i, 200]);
  const here = path((i) => [200 + 7 * i, 200]);
  two([...there, ...there.toReversed()], [...here, ...here.toReversed()]);
  assert.deepEqual([asked.factor, asked.by, asked.meetings], [1, 0, 1]);
});

test('a third finger, then two others: they meet again', () => {
  const { asked, send } = canvas();
  send('pointerdown', 1, [100, 200]);
  send('pointerdown', 2, [200, 200]);
  send('pointerdown', 3, [300, 200]);
  send('pointerup', 1, [100, 200]);
  send('pointermove', 3, [320, 200]);
  assert.deepEqual([asked.factor, asked.by, asked.meetings], [1, 10, 1]);
});

test('one notch of a mouse wheel is enough to go from one day to two', () => {
  const { asked, turn } = canvas();
  turn(0, 100, true);
  assert.ok(1 / asked.factor >= 1.5);
});

test('a finger laid while the wheel turns ends it first', () => {
  const { asked, send, turn } = canvas();
  turn(40, 0);
  send('pointerdown', 1, [100, 100]);
  assert.equal(asked.ends, 1);
  turn(40, 0);
  assert.deepEqual(asked.drag, { x: -40, y: 0 });
});
