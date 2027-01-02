import { addDays, daysBetween, weekdayOf } from '../explore/days.ts';
import type { Found } from '../explore/select.ts';
import type { Span } from '../map/timed.ts';
import { dayParts } from '../explore/texts.ts';
import type { Pixel } from '../map/groups.ts';
import { pathOf, type Brush } from './brush.ts';
import { depthOf } from './depth.ts';
import { LOOKS } from './look.ts';
import { kmText, weightOf, type Scene } from './scene.ts';

/** Height of the names of the days. */
const FOOT = 38;
/** Room above the furthest line. */
const HEAD = 26;
/** How much narrower the back is than the front. */
const FAR_SCALE = 0.74;
/** With many days, the names of the towns need more than the width of a day. */
const NAME_WIDTH = 88;
/** Beyond, what is always there becomes a number per band. */
const MANY = 40;

/** Where a day and a depth are on the screen. */
export interface Ground {
  /** Lane 0 starts at the left edge; the days start at `first`. */
  at: (lane: number, z: number) => Pixel;
  /** Width of the lane of what is always there, in lanes. */
  first: number;
  /** Width of a day at the front, in pixels. */
  unit: number;
  front: number;
}

/** Width of the lane of what is always there, in lanes. */
const firstOf = (count: number, width: number) => (count > 7 ? (count * NAME_WIDTH) / (width - NAME_WIDTH) : count > 1 ? 1.35 : 0.4);

/** A ground seen in perspective: near at the bottom, far at the top. Part of a day while the fingers change how many there are. */
export function groundOf(width: number, height: number, dayCount: number): Ground {
  const whole = Math.floor(dayCount);
  const first = firstOf(whole, width) + (firstOf(Math.ceil(dayCount), width) - firstOf(whole, width)) * (dayCount - whole);
  const unit = width / (first + dayCount);
  const front = height - FOOT;
  const vanishing = (HEAD - FAR_SCALE * front) / (1 - FAR_SCALE);
  return {
    first, unit, front,
    at(lane, z) {
      const scale = 1 / (1 + (1 / FAR_SCALE - 1) * z);
      return { x: width / 2 + (lane * unit - width / 2) * scale, y: vanishing + (front - vanishing) * scale };
    },
  };
}

/** The days side by side, the distance towards the back. `span`: the days where the fingers have brought them. */
export function drawHorizon(brush: Brush, scene: Scene, span: Span): void {
  const { c, colors, width, height } = brush;
  const { today, area } = scene;
  const count = Math.round(span.to - span.from);
  const ground = groundOf(width, height, span.to - span.from);
  const { at, first } = ground;
  const end = first + span.to - span.from;
  const laneOf = (day: string) => first + daysBetween(today, day) - span.from;
  const from = addDays(today, Math.max(scene.limits.first, Math.ceil(span.from - 0.5)));
  const to = addDays(today, Math.floor(span.to - 0.5));
  const shown = Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));

  for (const day of shown) {
    const [left, right] = [Math.max(first, laneOf(day)), Math.min(end, laneOf(day) + 1)];
    if (right <= left) continue;
    if (weekdayOf(day) >= 5) {
      c.beginPath();
      for (const { x, y } of [at(left, 0), at(right, 0), at(right, 1), at(left, 1)]) c.lineTo(x, y);
      c.fillStyle = colors.weekend;
      c.fill();
    }
    brush.line([at(right, 0), at(right, 1)], colors.line, 1);
  }
  const depth = depthOf(area);
  for (const { z } of depth.lines) brush.line([at(0, z), at(end, z)], colors.grid, 1);
  brush.line([at(0, 0), at(end, 0)], colors.mut, 2);
  brush.line([at(first, 0), at(first, 1)], colors.mut, 1.5);
  let lastY = Infinity;
  for (const { text, z } of depth.lines) {
    const { x, y } = at(first, z);
    if (lastY - y < 16) continue;
    lastY = y;
    c.font = "600 12px 'Overpass Variable', sans-serif";
    brush.plate(text, Math.max(1, x - c.measureText(text).width - 16), y - 9);
  }

  drawFoot(brush, count, ground, shown, laneOf);
  drawAlways(brush, scene, count, ground, depth);

  // The furthest first, so that what is near stays in front.
  const events = scene.happenings
    .filter((one) => one.to >= from && one.from <= to)
    .toSorted((a, b) => depth.of(b.found) - depth.of(a.found));
  const drawn: Pixel[] = [];
  let drawChosen: (() => void) | null = null;
  for (const { found, ...when } of events) {
    const z = Math.min(1, depth.of(found));
    const [start, last] = [when.from < from ? from : when.from, when.to > to ? to : when.to];
    const weight = weightOf(found);
    const offset = freeOffset(found, (part) => at(Math.max(first + 0.12, laneOf(start) + part), z), drawn);
    const here = at(Math.max(first + 0.12, laneOf(start) + offset), z);
    drawn.push(here);
    const color = colors[LOOKS[found.opportunity.type].color];
    const isMore = when.to > to;
    if (last > start || isMore) {
      const tip = at(isMore ? end - 0.2 : Math.min(end - 0.12, laneOf(last) + offset), z);
      brush.line([here, tip], color, 7);
      brush.keepFree({ x: here.x, y: here.y - 4, width: tip.x - here.x, height: 8 });
      if (isMore) arrow(brush, tip, 1, color);
      else brush.mark(found, tip, 5);
    }
    if (when.from < from) {
      const tip = at(first + 0.2, z);
      brush.line([tip, here], color, 7);
      arrow(brush, tip, -1, color);
    }
    const r = (3.5 + weight * 1.25) * (count > 14 ? 0.8 : 1);
    brush.mark(found, here, r);
    // Once more after the others, which may cover it.
    if (brush.isChosen([found.opportunity.id])) drawChosen = () => brush.mark(found, here, r);
    brush.name({ ...here, ids: [found.opportunity.id], name: found.opportunity.name, tail: kmText(found), gap: r, weight: weight * 6 - daysBetween(from, start) * 0.3 });
  }
  drawChosen?.();
  brush.writeNames(16);
}

function drawFoot(brush: Brush, count: number, { first, unit, front }: Ground, shown: string[], laneOf: (day: string) => number): void {
  brush.keepFree({ x: 0, y: front, width: brush.width, height: FOOT });
  if (count > 1) {
    const x = Math.max(30, (first * unit) / 2);
    brush.text('Toujours', x, front + 12, { weight: 800, color: brush.colors.mut });
    brush.text('là', x, front + 27, { weight: 800, color: brush.colors.mut });
  }
  for (const day of shown) {
    const x = (laneOf(day) + 0.5) * unit;
    if (x < first * unit + 6) continue;
    const { weekday, number } = dayParts(day);
    const isWeekend = weekdayOf(day) >= 5;
    const isFirst = day === shown[0];
    const style = { size: count > 7 ? 12 : 13, weight: isWeekend || isFirst ? 900 : 600, color: isFirst ? brush.colors.acc : brush.colors.ink };
    if (count <= 14) brush.text(count > 7 ? weekday[0]! : weekday, x, front + 12, style);
    // On a month, only the Saturdays, and the first day when it has room.
    if (count <= 14 || isFirst || (weekdayOf(day) === 5 && laneOf(day) > first + 2)) brush.text(number, x, front + 27, style);
    brush.touchable({ x: x - unit / 2, y: front, width: unit, height: FOOT }, { day });
  }
}

function drawAlways(brush: Brush, { always }: Scene, count: number, { at, first, unit }: Ground, depth: ReturnType<typeof depthOf>): void {
  const width = count > 1 ? first : 0.4;
  if (always.length <= MANY && count > 1) {
    for (const { found, isLater } of always) {
      const here = at(0.14 + hash(found) * (width - 0.55), Math.min(1, depth.of(found)));
      const isChosen = brush.isChosen([found.opportunity.id]);
      brush.mark(found, here, isChosen ? 6 : 4.2, { isFull: false, alpha: isLater ? 0.45 : 0.95 });
      if (isChosen) brush.name({ ...here, ids: [found.opportunity.id], name: found.opportunity.name, tail: kmText(found), gap: 6, weight: 0 });
    }
    return;
  }
  const edges = [0, ...depth.lines.map(({ z }) => z), 1.0001];
  for (const [index, from] of edges.slice(0, -1).entries()) {
    const band = always.filter(({ found }) => depth.of(found) >= from && depth.of(found) < edges[index + 1]!);
    if (band.length === 0) continue;
    const { x, y } = at(Math.max(width / 2, 22 / unit), (from + Math.min(1, edges[index + 1]!)) / 2);
    const best = LOOKS[mostOf(band.map(({ found }) => found.opportunity.type))];
    const path = pathOf(best.shape, x - 12, y, 4.5);
    brush.c.strokeStyle = brush.colors[best.color];
    brush.c.lineWidth = 1.8;
    brush.c.stroke(path);
    brush.text(String(band.length), x - 3, y, { weight: 800, align: 'left' });
    const box = { x: x - 20, y: y - 14, width: 46, height: 28 };
    brush.keepFree(box);
    brush.touchable(box, { ids: band.map(({ found }) => found.opportunity.id) });
  }
}

/** The most frequent value. */
function mostOf<T>(values: T[]): T {
  const counts = Map.groupBy(values, (value) => value);
  return [...counts].reduce((a, b) => (b[1].length > a[1].length ? b : a))[0];
}

/** A steady number between 0 and 1, so that a mark keeps its place in its lane. */
function hash({ opportunity: { id } }: Found): number {
  let value = 0;
  for (const letter of id) value = (value * 31 + letter.charCodeAt(0)) % 97;
  return value / 97;
}

/** Where to stand within the day: the width of a lane says nothing, so it serves to avoid the others. */
function freeOffset(found: Found, at: (offset: number) => Pixel, others: Pixel[]): number {
  let [best, bestGap] = [0.5, -1];
  // With this many, looking for room costs more than it brings.
  if (others.length > 250) return best;
  for (const offset of [0.25 + hash(found) * 0.5, 0.5, 0.22, 0.78, 0.36, 0.64]) {
    const { x, y } = at(offset);
    const gap = others.reduce((min, other) => Math.min(min, Math.hypot(other.x - x, other.y - y)), Infinity);
    if (gap > bestGap) [best, bestGap] = [offset, gap];
    if (gap > 17) break;
  }
  return best;
}

/** It started before, or goes on after, the days shown. */
function arrow({ c }: Brush, { x, y }: Pixel, side: 1 | -1, color: string): void {
  c.beginPath();
  c.moveTo(x + side * 9, y);
  c.lineTo(x, y - 7);
  c.lineTo(x, y + 7);
  c.fillStyle = color;
  c.fill();
}
