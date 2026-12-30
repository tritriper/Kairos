import type { Found, Point } from '../explore/select.ts';
import { dayParts, dayText } from '../explore/texts.ts';
import { groupClose, type Pixel } from '../map/groups.ts';
import type { Brush } from './brush.ts';
import { stepOf } from './depth.ts';
import type { Happening } from './days.ts';
import { LOOKS } from './look.ts';
import { toModel, spread, type HeightAt, type Position, type Projection } from './model.ts';
import { kmText, weightOf, type Scene } from './scene.ts';

/** Beyond, badges that would touch become one. */
const MANY = 30;
const GAP = 25;

interface Badge extends Pixel {
  /** Best first. */
  items: Happening[];
  /** Where it really is, when it was pushed aside. */
  from: Pixel;
}

/** What goes over the model: circles of distance, and each thing with its day written in it. */
export function drawRelief(brush: Brush, scene: Scene, projection: Projection, heightAt: HeightAt): void {
  const { colors } = brush;
  const { area, days } = scene;
  const [today, last] = [days[0]!, days.at(-1)!];
  const { toScreen } = projection;
  const onGround = (point: Point): Position => {
    const [x, y] = toModel(point);
    return [x, y, heightAt(x, y)];
  };
  if (area) drawCircles(brush, onGround(area), area.radius, projection);

  const where = ({ opportunity: { place } }: Found) => toScreen(onGround(place));
  const isInView = ({ at: { x, y } }: { at: Pixel }) => x > -10 && x < brush.width + 10 && y > -10 && y < brush.height + 10;

  const always = scene.always.map((item) => ({ item, at: where(item.found) })).filter(isInView);
  for (const { items, ...at } of groupClose(always, area ? 12 : 26)) {
    const ids = items.map(({ found }) => found.opportunity.id);
    if (items.length === 1) {
      const [{ found, isLater }] = items as [Scene['always'][number]];
      brush.mark(found, at, brush.isChosen(ids) ? 7 : 4.6, { isFull: false, alpha: isLater ? 0.55 : 1 });
      brush.name({ ...at, ids, name: found.opportunity.name, tail: '', gap: 5, weight: weightOf(found) - 10 });
    } else {
      const text = String(items.length);
      const half = 5 + text.length * 3.6;
      brush.plate(text, at.x - half, at.y - 9);
      brush.touchable({ x: at.x - 14, y: at.y - 14, width: 28, height: 28 }, { ids });
      if (brush.isChosen(ids)) brush.remember(ids, at, 9);
    }
  }

  const dated = scene.happenings
    .filter((one) => one.to >= today && one.from <= last)
    // The best first, and what happens on the chosen day before the rest.
    .toSorted((a, b) => rank(b, today) - rank(a, today))
    .map((item) => ({ item, at: where(item.found) }))
    .filter(isInView);
  const groups = dated.length > MANY ? groupClose(dated, GAP - 1) : dated.map(({ item, at }) => ({ ...at, items: [item] }));
  const badges: Badge[] = spread(groups, GAP).map((at, index) => ({ ...at, items: groups[index]!.items, from: groups[index]! }));
  for (const { x, y, from } of badges) {
    if (Math.hypot(x - from.x, y - from.y) <= 6) continue;
    brush.line([{ x, y }, from], colors.ink, 1.5);
    dot(brush, from, 2);
  }
  // Under the marks: many things are placed at the centre of their town.
  if (area) dot(brush, toScreen(onGround(area)), 5);
  for (const badge of badges.toReversed()) drawBadge(brush, badge, today);
  brush.writeNames(area ? 12 : 9);
}

const isOn = ({ from, to }: Happening, day: string) => from <= day && to >= day;
const rank = (one: Happening, today: string) => weightOf(one.found) * 6 + (isOn(one, today) ? 12 : 0);

function drawBadge(brush: Brush, { x, y, items }: Badge, today: string): void {
  const { colors } = brush;
  const [best] = items as [Happening];
  const { found } = best;
  const isNow = items.some((one) => isOn(one, today));
  const r = isNow ? 12.5 : 10.5;
  const ids = [...new Set(items.map((one) => one.found.opportunity.id))];
  if (items.length > 1) dot(brush, { x: x + 3, y: y - 3 }, 12, colors.bg);
  const color = colors[LOOKS[found.opportunity.type].color];
  brush.mark(found, { x, y }, r, { isFull: isNow, fill: isNow ? color : colors.bg });
  // What stands behind the mark answers with it.
  if (items.length > 1) brush.remember(ids, { x, y }, r);
  const first = best.from < today ? today : best.from;
  brush.text(items.length > 1 ? `×${items.length}` : dayParts(first).number, x, y, { size: 12, weight: 900, color: isNow ? '#12303a' : colors.ink });
  const tail = items.length > 1 ? '' : isOn(best, today) && best.to > today ? `jusqu’au ${dayText(best.to).split(' ')[1]}` : kmText(found);
  const { name } = found.opportunity;
  brush.name({ x, y, ids, name: items.length > 1 ? `${name} +${items.length - 1}` : name, tail, gap: r, weight: rank(best, today) });
}

function drawCircles(brush: Brush, center: Position, radius: number, { toScreen, camera }: Projection): void {
  const { colors } = brush;
  const at = (angle: number, km: number) =>
    toScreen([center[0] + (Math.cos(angle) * km) / 10, center[1] + (Math.sin(angle) * km) / 10, center[2]]);
  const step = stepOf(radius);
  const circles = Array.from({ length: Math.floor(radius / step) }, (_, index) => (index + 1) * step);
  if (circles.at(-1) !== radius) circles.push(radius);
  for (const km of circles) {
    const circle = Array.from({ length: 49 }, (_, index) => at((index / 48) * Math.PI * 2, km));
    brush.c.globalAlpha = 0.7;
    brush.line(circle, colors.bg, km === radius ? 3.5 : 2.5);
    brush.c.globalAlpha = 1;
    brush.line(circle, colors.ink, km === radius ? 2 : 1);
  }
  for (const km of circles) {
    // Always at the front, whatever the turn.
    const { x, y } = at(-Math.PI / 2 - camera.turn, km);
    brush.plate(`${km} km`, x - 21, y - 9);
  }
  const north = at(Math.PI / 2, radius * 0.9);
  brush.plate('N', north.x - 9, north.y - 9, { size: 13, weight: 900, color: colors.ink });
}

function dot({ c, colors }: Brush, { x, y }: Pixel, r: number, fill = colors.ink): void {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = r > 4 ? 2 : 0.1;
  c.strokeStyle = r > 6 ? colors.ink : colors.bg;
  c.stroke();
}
