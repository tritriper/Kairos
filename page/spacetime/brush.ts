import type { Pixel } from '../map/groups.ts';
import { placeLabels, type Box, type Label } from '../map/labels.ts';
import type { Found } from '../explore/select.ts';
import { LOOKS, outline, type Color } from './look.ts';

export type Colors = Record<'bg' | 'ink' | 'mut' | 'line' | 'grid' | 'acc' | 'on' | 'weekend' | Color, string>;

/** What a touch asks for. */
export type Touch = { ids: string[] } | { day: string };

interface Wish extends Pixel {
  ids: string[];
  name: string;
  /** Said after the name, and never cut: « 8 km ». */
  tail: string;
  gap: number;
  weight: number;
}

/** A name cut and measured, ready to write. */
interface Written {
  wish: Wish;
  text: string;
  size: number;
  width: number;
  height: number;
}

const COLORS: (keyof Colors)[] = ['bg', 'ink', 'mut', 'line', 'grid', 'acc', 'on', 'weekend', 'event', 'race', 'walk', 'other'];
const FONT = "'Overpass Variable', sans-serif";
const MAX_NAME = 200;
/** A finger is not exact. */
const NEAR = 7;
const FAR = 26;

/** Draws marks and names on a canvas, and remembers where they are to know what is touched. */
export class Brush {
  readonly c: CanvasRenderingContext2D;
  readonly colors: Colors;
  readonly width: number;
  readonly height: number;
  readonly #chosen: Set<string>;
  readonly #marks: (Pixel & { r: number; ids: string[] })[] = [];
  readonly #boxes: { box: Box; touch: Touch }[] = [];
  readonly #taken: Box[] = [];
  readonly #wishes: Wish[] = [];

  constructor(c: CanvasRenderingContext2D, size: { width: number; height: number }, colors: Colors, chosen: Set<string>) {
    this.c = c;
    this.width = size.width;
    this.height = size.height;
    this.colors = colors;
    this.#chosen = chosen;
    c.clearRect(0, 0, size.width, size.height);
    c.textBaseline = 'middle';
  }

  isChosen = (ids: string[]) => ids.some((id) => this.#chosen.has(id));

  line(points: Pixel[], color: string, width: number): void {
    this.c.beginPath();
    for (const { x, y } of points) this.c.lineTo(x, y);
    this.c.strokeStyle = color;
    this.c.lineWidth = width;
    this.c.stroke();
  }

  text(text: string, x: number, y: number, { size = 13, weight = 600, color = this.colors.ink, align = 'center' as CanvasTextAlign } = {}): void {
    this.c.font = `${weight} ${size}px ${FONT}`;
    this.c.textAlign = align;
    this.c.fillStyle = color;
    // Overpass sits a little high in its line.
    this.c.fillText(text, x, y + 1.3);
  }

  /** Text on a small plate, that names leave free. */
  plate(text: string, x: number, y: number, { size = 12, weight = 600, back = this.colors.bg, color = this.colors.mut } = {}): Box {
    this.c.font = `${weight} ${size}px ${FONT}`;
    const box = { x, y, width: this.c.measureText(text).width + 10, height: size + 5 };
    this.c.fillStyle = back;
    this.c.beginPath();
    this.c.roundRect(box.x, box.y, box.width, box.height, 5);
    this.c.fill();
    this.text(text, x + 5, y + box.height / 2, { size, weight, color, align: 'left' });
    this.#taken.push(box);
    return box;
  }

  keepFree(box: Box): void {
    this.#taken.push(box);
  }

  touchable(box: Box, touch: Touch): void {
    this.#boxes.push({ box, touch });
  }

  /** Full: only some days. Hollow: always there. */
  mark(found: Found, { x, y }: Pixel, r: number, { isFull = true, alpha = 1 } = {}): void {
    const { opportunity: { id, type } } = found;
    const { shape, color } = LOOKS[type];
    const path = pathOf(shape, x, y, r);
    const { c } = this;
    c.globalAlpha = alpha;
    c.fillStyle = isFull ? this.colors[color] : this.colors.bg;
    c.fill(path);
    c.lineWidth = isFull ? 1.5 : 1.6;
    c.strokeStyle = isFull ? this.colors.bg : this.colors[color];
    c.stroke(path);
    c.globalAlpha = 1;
    this.remember([id], { x, y }, r);
  }

  /** What is drawn there answers to the finger; when chosen, it is circled. */
  remember(ids: string[], { x, y }: Pixel, r: number): void {
    this.#marks.push({ x, y, r, ids });
    if (!this.isChosen(ids)) return;
    this.c.beginPath();
    this.c.arc(x, y, r + 5, 0, 7);
    this.c.lineWidth = 3;
    this.c.strokeStyle = this.colors.acc;
    this.c.stroke();
  }

  /** Where some of these were drawn. */
  marksOf(wanted: Set<string>): Pixel[] {
    return this.#marks.filter(({ ids }) => ids.some((id) => wanted.has(id)));
  }

  /** Asks for a name beside a mark. The heaviest ones choose their room first. */
  name(wish: Wish): void {
    this.#wishes.push(wish);
  }

  /** Writes as many names as fit. To call last. */
  writeNames(max: number): void {
    const wishes = this.#wishes.toSorted((a, b) => b.weight - a.weight);
    const chosen = wishes.find(({ ids }) => this.isChosen(ids));
    const obstacles = [...this.#taken, ...this.#marks.map(({ x, y, r }) => ({ x: x - r * 0.65, y: y - r * 0.65, width: r * 1.3, height: r * 1.3 }))];
    if (chosen) {
      const label = this.#label(chosen, 15);
      const beside = { x: clamp(chosen.x - label.width / 2, 4, this.width - label.width - 4), y: Math.max(2, chosen.y - chosen.gap - label.height - 8) };
      const at = label.corners[0] ?? beside;
      this.#write(label.item, at, true);
      obstacles.push({ ...at, width: label.width, height: label.height });
    }
    const labels = wishes.filter((wish) => wish !== chosen).slice(0, max * 3).map((wish) => this.#label(wish, 13));
    for (const { item, at } of placeLabels(labels, obstacles).slice(0, max)) this.#write(item, at, false);
  }

  #label(wish: Wish, size: number): Label<Written> {
    this.c.font = `${size > 13 ? 800 : 600} ${size}px ${FONT}`;
    const text = this.#cut(wish.name, wish.tail);
    const [width, height] = [this.c.measureText(text).width + 10, size + 5];
    const { x, y } = wish;
    const gap = wish.gap + 3;
    const [above, below] = [y - gap - height - 3, y + gap + 3];
    const corners = [
      { x: x + gap, y: y - height / 2 }, { x: x - gap - width, y: y - height / 2 },
      ...[x - width / 2, x + gap - width, x - gap].flatMap((left) => [{ x: left, y: above }, { x: left, y: below }]),
    ].filter((at) => at.x > 2 && at.y > 2 && at.x + width < this.width - 2 && at.y + height < this.height - 2);
    return { item: { wish, text, size, width, height }, width, height, corners };
  }

  #cut(name: string, tail: string): string {
    const end = tail && `, ${tail}`;
    if (this.c.measureText(name + end).width <= MAX_NAME) return name + end;
    let short = name;
    while (short.length > 3 && this.c.measureText(`${short}…${end}`).width > MAX_NAME) short = short.slice(0, -1).trimEnd();
    return `${short}…${end}`;
  }

  #write({ wish, text, size, width, height }: Written, at: Pixel, isChosen: boolean): void {
    const { acc, on, bg, ink } = this.colors;
    // Not beside its mark: a short line says whose name it is.
    const isBelow = at.y > wish.y;
    if (isBelow || at.y + height < wish.y) {
      const x = clamp(wish.x, at.x + 6, at.x + width - 6);
      this.line([{ x: wish.x, y: wish.y + (isBelow ? wish.gap : -wish.gap) }, { x, y: isBelow ? at.y : at.y + height }], isChosen ? acc : ink, 1.5);
    }
    this.plate(text, at.x, at.y, isChosen ? { size, weight: 800, back: acc, color: on } : { size, color: ink, back: bg });
    this.touchable({ ...at, width, height }, { ids: wish.ids });
  }

  /** What is under a finger: everything drawn at that point, else a name or a day, else the closest mark. */
  at({ x, y }: Pixel): Touch | null {
    const far = (mark: Pixel) => Math.hypot(mark.x - x, mark.y - y);
    const under = this.#marks.filter((mark) => far(mark) < mark.r + NEAR);
    if (under.length > 0) return { ids: [...new Set(under.flatMap(({ ids }) => ids))] };
    const box = this.#boxes.find(({ box: b }) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height);
    if (box) return box.touch;
    const closest = this.#marks.filter((mark) => far(mark) < FAR).toSorted((a, b) => far(a) - far(b))[0];
    return closest ? { ids: closest.ids } : null;
  }
}

/** A canvas does not understand `light-dark()`: the page works the colours out. */
export function readColors(element: HTMLElement): Colors {
  const probe = element.appendChild(document.createElement('i'));
  const colors = Object.fromEntries(COLORS.map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color];
  })) as Colors;
  probe.remove();
  return colors;
}

/** The same outline as the icons, for a canvas. */
export const pathOf = (...args: Parameters<typeof outline>): Path2D => new Path2D(outline(...args));

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
