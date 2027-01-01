import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as Canvas } from 'maplibre-gl';
import { addDays } from '../explore/days.ts';
import { Brush, pathOf, readColors, type Colors } from '../spacetime/brush.ts';
import { LOOKS } from '../spacetime/look.ts';
import { weightOf } from '../spacetime/scene.ts';
import { groupClose, type Pixel } from './groups.ts';
import { columnOver, FOOT, lookFrom, riseAt, TILTED, type Look, type Seen, type Spatial } from './rise.ts';
import { heightOf, isDuring, isNear, shortDay, ticksOf, whenText, type Span, type Timed } from './timed.ts';

/** One turn of the world, in pixels, at zoom 0. */
const WORLD = 512;
/** Where the scale of the time stands, from the left of the screen. */
const SCALE_X = 58;
/** Marks closer than this, at the same time, become one with a number. */
const GAP = 18;
/** How many slices of the height count as « the same time ». */
const SLICES = 30;
const MAX_NAMES = 8;
/** With more, the lines down to the ground would hide it. */
const MANY = 30;

export interface TimeScene {
  items: Timed[];
  /** Of these items. */
  ids: Set<string>;
  /** From the ground to the top. */
  span: Span;
  today: string;
  /** The ground is now, not the start of a day. */
  isFromNow: boolean;
  chosen: Set<string>;
}

interface Mark {
  /** Best first. */
  items: Timed[];
  ground: Seen;
  place: readonly [number, number];
  at: Seen;
  /** 0 on the ground, 1 at the top. */
  height: number;
}

/** What happens at some time, standing over its place when the map is tilted: the sooner, the lower. Drawn at each frame of the map. */
export class TimeLayer implements CustomLayerInterface {
  readonly id = 'time';
  readonly type = 'custom';
  readonly #canvas = document.createElement('canvas');
  readonly #map: Canvas;
  /** The colours are those of this element. */
  readonly #element: HTMLElement;
  #colors: Colors | null = null;
  #scene: TimeScene | null = null;
  #places: (readonly [number, number])[] = [];
  #brush: Brush | null = null;

  constructor(map: Canvas) {
    this.#map = map;
    this.#element = map.getContainer();
    this.#canvas.className = 'time';
    this.#canvas.setAttribute('aria-hidden', 'true');
    this.#element.append(this.#canvas);
  }

  show(scene: TimeScene | null): void {
    if (scene && scene.items !== this.#scene?.items) {
      this.#places = scene.items.map(({ found: { opportunity: { place: { lat, lon } } } }) => {
        const { x, y } = MercatorCoordinate.fromLngLat([lon < 0 ? lon + 360 : lon, lat]);
        return [x, y];
      });
    }
    this.#scene = scene;
    this.#map.triggerRepaint();
  }

  /** Another theme, or the font that has just come. */
  repaint(): void {
    this.#colors = null;
    this.#map.triggerRepaint();
  }

  /** What is drawn under a finger. */
  at(pixel: Pixel): string[] | null {
    const touch = this.#brush?.at(pixel);
    return touch && 'ids' in touch ? touch.ids : null;
  }

  /** When the first of these is, among what is shown. */
  timeOf(ids: string[]): number | null {
    const { items, span } = this.#scene ?? { items: [], span: { from: 0, to: 0 } };
    const times = items.filter((one) => ids.includes(one.found.opportunity.id) && isDuring(one, span)).map(({ from }) => Math.max(from, span.from));
    return times.length > 0 ? Math.min(...times) : null;
  }

  /** Where these stand on the screen, perhaps several evenings. */
  marksOf(ids: Set<string>): Pixel[] {
    return this.#brush?.marksOf(ids) ?? [];
  }

  render(_gl: WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput): void {
    const pitch = this.#map.getPitch();
    if (!this.#scene || pitch < TILTED) {
      if (this.#brush) this.#canvas.getContext('2d')!.reset();
      this.#brush = null;
      return;
    }
    const { clientWidth: width, clientHeight: height } = this.#element;
    const ratio = Math.min(2, devicePixelRatio);
    const [wide, high] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (this.#canvas.width !== wide || this.#canvas.height !== high) Object.assign(this.#canvas, { width: wide, height: high });
    const context = this.#canvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.#colors ??= readColors(this.#element);
    this.#brush = new Brush(context, { width, height }, this.#colors, this.#scene.chosen);
    this.#draw(this.#brush, lookFrom(defaultProjectionData.mainMatrix, { width, height }), riseAt(pitch));
  }

  #draw(brush: Brush, look: Look, rise: number): void {
    const { width, height } = brush;
    const scene = this.#scene!;
    const { items, span } = scene;
    /** A pixel of the middle of the screen, on the ground. */
    const unit = 1 / (WORLD * 2 ** this.#map.getZoom());
    const onGround = (x: number, y: number) => {
      const at = MercatorCoordinate.fromLngLat(this.#map.unproject([x, y]));
      return [at.x, at.y] as const;
    };
    const middle = onGround(width / 2, height * FOOT);
    const top = columnOver(middle, look, height * 0.9 * unit) * rise;
    const over = ([x, y]: readonly [number, number], part: number): Spatial => [x, y, part * top];

    const marks = this.#marks(look, over);
    marks.sort((a, b) => a.ground.y - b.ground.y);
    const stems = marks.length > MANY ? 0.25 : 0.55;
    for (const { items: [best], ground, place, at, height: part } of marks) {
      const color = brush.colors[LOOKS[best!.found.opportunity.type].color];
      ring(brush, look, place, 7 * unit, color, 2.5);
      // It closes on the place as the time comes.
      if (!best!.isLong && part < 0.35) ring(brush, look, place, (8 + 34 * part) * unit, color, 1.5, 1 - part * 2.4);
      brush.c.globalAlpha = stems;
      brush.line([ground, at], color, 1.5);
      brush.c.globalAlpha = 1;
    }
    // What lasts must not hide the evenings of the same place.
    for (const mark of marks) if (mark.items[0]!.isLong) this.#drawBar(brush, mark, (part) => look(over(mark.place, part)));
    for (const mark of marks) this.#drawMark(brush, mark);
    drawScale(brush, scene, (at) => look(over(middle, heightOf(at, span)))?.y ?? 0);
    brush.writeNames(items.length > 0 ? MAX_NAMES : 0);
  }

  #marks(look: Look, over: (place: readonly [number, number], part: number) => Spatial): Mark[] {
    const { items, span } = this.#scene!;
    const { clientWidth: width, clientHeight: height } = this.#element;
    const single: Mark[] = [];
    const slices = new Map<number, { item: Mark; at: Pixel }[]>();
    for (const [index, one] of items.entries()) {
      if (!isDuring(one, span)) continue;
      const place = this.#places[index]!;
      const ground = look([...place, 0]);
      if (!ground || ground.x < -30 || ground.x > width + 30 || ground.y < 0 || ground.y > height + 60) continue;
      // Without an hour, in the middle of its day.
      const from = one.isLong || one.isHourKnown ? one.from : Math.min(one.from + 0.5, one.to);
      const part = heightOf(from, span);
      const at = look(over(place, part));
      if (!at) continue;
      const mark = { items: [one], ground, place, at, height: part };
      if (one.isLong) single.push(mark);
      else {
        const slice = Math.round(part * SLICES);
        const same = slices.get(slice);
        if (same) same.push({ item: mark, at });
        else slices.set(slice, [{ item: mark, at }]);
      }
    }
    const grouped = [...slices.values()].flatMap((slice) => {
      slice.sort((a, b) => weightOf(b.item.items[0]!.found) - weightOf(a.item.items[0]!.found));
      return groupClose(slice, GAP).map(({ items: [best, ...others] }) => ({ ...best!, items: [best!, ...others].flatMap((mark) => mark.items) }));
    });
    return [...single, ...grouped];
  }

  /** From its first day to its last one. */
  #drawBar(brush: Brush, { items: [best], at }: Mark, column: (part: number) => Seen | null): void {
    const { span } = this.#scene!;
    const { colors, c } = brush;
    const color = colors[LOOKS[best!.found.opportunity.type].color];
    const end = column(heightOf(best!.to, span)) ?? at;
    brush.line([at, end], colors.bg, 7);
    brush.line([at, end], color, 4);
    if (best!.to <= span.to) return;
    // It goes on after the top.
    c.beginPath();
    for (const [x, y] of [[0, -10], [7, 2], [-7, 2]] as const) c.lineTo(end.x + x, end.y + y);
    c.fillStyle = color;
    c.fill();
  }

  #drawMark(brush: Brush, { items, at, height }: Mark): void {
    const { span, today } = this.#scene!;
    const { colors, c } = brush;
    const best = items[0]!;
    const { found } = best;
    const { shape } = LOOKS[found.opportunity.type];
    const weight = weightOf(found);
    const ids = [...new Set(items.map((one) => one.found.opportunity.id))];
    const isMany = ids.length > 1;
    const r = (4.5 + weight * 1.1 + (isMany ? 2.5 : 0)) * Math.sqrt(at.scale);
    const isVague = isNear(span) && !best.isLong && !best.isHourKnown;
    brush.mark(found, at, r, { isFull: !isVague });
    if (isMany) brush.remember(ids, at, r);
    c.lineWidth = 1;
    c.strokeStyle = colors.ink;
    c.stroke(pathOf(shape, at.x, at.y, r + 1.4));
    if (isMany) brush.text(String(ids.length), at.x, at.y, { size: 12, weight: 800, color: isVague ? colors.ink : colors.bg });
    else if (isVague) brush.text('?', at.x, at.y, { size: 12, weight: 800 });
    const { name } = found.opportunity;
    brush.name({
      x: at.x, y: at.y, ids, name: isMany ? `${name} +${ids.length - 1}` : name, tail: whenText(best, span, today), gap: r,
      // What comes first is what one looks for, then what is close to the eye.
      weight: weight * 1.5 - height * 7 + at.scale * 2,
    });
  }
}

/** A circle lying on the ground. */
function ring(brush: Brush, look: Look, [x, y]: readonly [number, number], radius: number, color: string, width: number, alpha = 1): void {
  const points = Array.from({ length: 25 }, (_, index) => {
    const angle = (index / 24) * Math.PI * 2;
    return look([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 0]);
  }).filter((point) => point !== null);
  brush.c.globalAlpha = alpha;
  brush.line(points, color, width);
  brush.c.globalAlpha = 1;
}

/** The days, upright at the left of the screen, as high as in its middle: the ground is the first one. `at`: pixels from the top. */
function drawScale(brush: Brush, { span, today, isFromNow }: TimeScene, at: (day: number) => number): void {
  const { colors } = brush;
  const x = SCALE_X;
  const [foot, top] = [at(span.from), at(span.to)];
  const line = [{ x, y: foot }, { x, y: top }];
  brush.line(line, colors.bg, 5);
  brush.line(line, colors.ink, 1.5);
  const first = isFromNow ? 'Maint.' : shortDay(addDays(today, Math.floor(span.from)));
  const write = (text: string, y: number, look: Parameters<Brush['plate']>[3]) => brush.plate(text, 3, y - 9, { size: 12, ...look });
  write(first, foot, { weight: 800, back: colors.acc, color: colors.on });
  let last = foot;
  for (const { at: day, text, isStrong } of ticksOf(span, today)) {
    const y = at(day);
    brush.line([{ x: x - 4, y }, { x: x + 4, y }], colors.ink, isStrong ? 2.5 : 1.5);
    if (last - y < 19) continue;
    last = y;
    write(text, y, { weight: isStrong ? 800 : 600, color: colors.ink });
  }
}
