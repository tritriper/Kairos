import { addDays, daysBetween } from '../explore/days.ts';
import { enterArea, forgetAsked, lastView } from '../map/map-store.ts';
import { Brush, type Colors, type Touch } from './brush.ts';
import { listen } from './gestures.ts';
import { drawHorizon, groundOf } from './horizon.ts';
import {
  clamp, heightFinder, moved, project, seenFrom, STRAIGHT, toModel, viewpointOf, whole, type Camera, type HeightAt, type Move, type Size,
} from './model.ts';
import { drawRelief } from './relief.ts';
import type { Scene } from './scene.ts';
import type { Terrain } from './terrain.ts';

export interface Listener {
  /** Null: touched where nothing is. */
  onTouch: (touch: Touch | null) => void;
  /** The finger slid to another first day. */
  onDay: (day: string) => void;
  /** Two fingers on Horizon: closer or further. */
  onRadius: (step: 1 | -1) => void;
  /** The model no longer looks as it did at first. */
  onAway: (isAway: boolean) => void;
  /** No WebGL here. */
  onFailure: () => void;
}

const SETTLE_MS = 200;
const PINCHED = 1.3;
const COLORS: (keyof Colors)[] = ['bg', 'ink', 'mut', 'line', 'grid', 'acc', 'on', 'weekend', 'event', 'race', 'walk', 'other'];

/** Room kept under what was touched, in pixels. */
const ROOM = 40;
/** How much the wheel has to turn to look twice as close. */
const WHEEL = 300;

/** From where the model was looked at, and for which area: found again after the page of an opportunity. The rest is in `lastView`. */
const last = { area: '', ...STRAIGHT };

/** Two canvases, one over the other: the model below, marks and names above. Says what is touched. */
export class Stage {
  readonly #listener: Listener;
  readonly #below: HTMLCanvasElement;
  readonly #above: HTMLCanvasElement;
  readonly #resize: ResizeObserver;
  readonly #isDark = matchMedia('(prefers-color-scheme: dark)');
  readonly #stop: (() => void)[] = [];
  #colors: Colors | null = null;
  #scene: Scene | null = null;
  #brush: Brush | null = null;
  #terrain: Terrain | null = null;
  #heightAt: HeightAt = () => 0;
  #height = 0;
  /** The one loaded, or being loaded. */
  #model: Scene['model'] = null;
  #isGone = false;
  #frame = 0;
  /** Days the finger moved on Horizon, before the page follows. */
  #slide = 0;
  #settling: { from: number; to: number; since: number } | null = null;
  #pinch = 1;
  #hasPinched = false;

  constructor(below: HTMLCanvasElement, above: HTMLCanvasElement, listener: Listener) {
    this.#below = below;
    this.#above = above;
    this.#listener = listener;
    this.#stop.push(listen(above, {
      onTouch: (at) => this.#listener.onTouch(this.#brush?.at(at) ?? null),
      onDrag: ({ x, y }, along) => this.#drag(x, y, along),
      onPinch: (move) => this.#onPinch(move),
      onTurn: ({ x, y }) => this.#turn(x, y),
      onEnd: () => this.#end(),
    }));
    const onWheel = (event: WheelEvent) => {
      if (this.#scene?.kind !== 'relief') return;
      event.preventDefault();
      const at = { x: event.offsetX, y: event.offsetY };
      const turned = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : 1);
      this.#move({ from: at, to: at, factor: 2 ** (-turned / WHEEL) });
    };
    above.addEventListener('wheel', onWheel, { passive: false });
    this.#stop.push(() => above.removeEventListener('wheel', onWheel));
    const repaint = () => {
      this.#colors = null;
      this.#terrain?.paint(this.#isDark.matches);
      this.#redraw();
    };
    this.#isDark.addEventListener('change', repaint);
    this.#stop.push(() => this.#isDark.removeEventListener('change', repaint));
    // A phone may take the model back while the page is hidden.
    below.addEventListener('webglcontextrestored', repaint);
    this.#stop.push(() => below.removeEventListener('webglcontextrestored', repaint));
    this.#resize = new ResizeObserver(() => {
      this.#reveal();
      this.#draw();
    });
    this.#resize.observe(above);
    // Names are measured: they must be again once the font is there.
    void document.fonts.ready.then(() => this.#redraw());
  }

  remove(): void {
    this.#isGone = true;
    cancelAnimationFrame(this.#frame);
    for (const stop of this.#stop) stop();
    this.#resize.disconnect();
    this.#terrain?.remove();
  }

  show(scene: Scene): void {
    const old = this.#scene;
    this.#scene = scene;
    if (scene.days[0] !== old?.days[0] || scene.kind !== old?.kind) [this.#slide, this.#settling] = [0, null];
    if (scene.kind === 'relief') {
      if (!enterArea(scene.areaKey)) forgetAsked();
      if (last.area !== scene.areaKey) Object.assign(last, STRAIGHT, { area: scene.areaKey });
      this.#listener.onAway(isAway());
      if (scene.model && scene.model !== this.#model) void this.#load(scene.model);
    }
    this.#draw();
  }

  goHome(): void {
    lastView.at = 'area';
    this.#look(STRAIGHT);
  }

  async #load(model: NonNullable<Scene['model']>): Promise<void> {
    this.#model = model;
    try {
      const { Terrain: Loaded } = await import('./terrain.ts');
      if (this.#isGone || this.#model !== model) return;
      this.#terrain?.remove();
      this.#terrain = new Loaded(this.#below, model);
      this.#terrain.paint(this.#isDark.matches);
      this.#heightAt = heightFinder(model);
      this.#redraw();
    } catch {
      if (!this.#isGone) this.#listener.onFailure();
    }
  }

  #look({ turn, tilt }: Pick<Camera, 'turn' | 'tilt'>): void {
    [last.turn, last.tilt] = [turn, tilt];
    this.#listener.onAway(isAway());
    this.#redraw();
  }

  get #size(): Size {
    return { width: this.#above.clientWidth, height: this.#above.clientHeight };
  }

  /** `lastView` seen by the model. */
  #camera(size: Size): Camera {
    const { turn, tilt } = last;
    const { at } = lastView;
    return { turn, tilt, ...(typeof at === 'object' ? seenFrom(at, this.#heightAt) : whole(size, this.#scene!.area, this.#heightAt)) };
  }

  #move(move: Move): void {
    const size = this.#size;
    const camera = moved(size, this.#camera(size), move, this.#heightAt);
    lastView.at = viewpointOf(camera);
    this.#look(camera);
  }

  /** Around the middle of the screen, which stays the same. */
  #turn(x: number, y: number): void {
    if (this.#scene?.kind === 'relief') this.#look({ turn: last.turn + x * 0.008, tilt: clamp(last.tilt + y * 0.006, 0.2, 1.45) });
  }

  /** The drawing may just have left its bottom to what was touched there: moves just enough to see it. */
  #reveal(): void {
    const [size, before] = [this.#size, this.#height];
    this.#height = size.height;
    // The whole area shrinks with its room.
    if (this.#scene?.kind !== 'relief' || typeof lastView.at !== 'object' || size.height >= before) return;
    const { chosen, happenings, always } = this.#scene;
    const place = [...happenings, ...always].find(({ found }) => chosen.has(found.opportunity.id))?.found.opportunity.place;
    if (!place) return;
    const [x, y] = toModel(place);
    const camera = this.#camera(size);
    const from = project(size, camera).toScreen([x, y, this.#heightAt(x, y)]);
    const wasInView = from.x >= 0 && from.x <= size.width && from.y <= size.height / 2 + before / 2;
    if (wasInView && from.y > size.height - ROOM) this.#move({ from, to: { x: from.x, y: size.height - ROOM } });
  }

  #drag(x: number, y: number, along: 'x' | 'y'): void {
    if (!this.#scene) return;
    if (this.#scene.kind === 'relief') {
      this.#move({ from: { x: 0, y: 0 }, to: { x, y } });
    } else if (along === 'x') {
      const { days, firstDay, lastDay } = this.#scene;
      const { unit } = groundOf(this.#above.clientWidth, this.#above.clientHeight, days.length);
      this.#settling = null;
      this.#slide = clamp(this.#slide - x / unit, daysBetween(days[0]!, firstDay), daysBetween(days.at(-1)!, lastDay));
      this.#redraw();
    }
  }

  #onPinch(move: Required<Move>): void {
    if (this.#scene?.kind === 'relief') {
      this.#move(move);
      return;
    }
    this.#pinch *= move.factor;
    if (this.#hasPinched || (this.#pinch < PINCHED && this.#pinch > 1 / PINCHED)) return;
    // One step for each gesture, or the distance runs away.
    this.#hasPinched = true;
    this.#listener.onRadius(this.#pinch > 1 ? -1 : 1);
  }

  #end(): void {
    [this.#pinch, this.#hasPinched] = [1, false];
    if (this.#slide === 0) return;
    const { matches: isStill } = matchMedia('(prefers-reduced-motion: reduce)');
    this.#settling = { from: this.#slide, to: Math.round(this.#slide), since: isStill ? 0 : performance.now() };
    this.#redraw();
  }

  #redraw(): void {
    if (this.#frame || this.#isGone) return;
    this.#frame = requestAnimationFrame((now) => {
      this.#frame = 0;
      this.#settle(now);
      this.#draw();
    });
  }

  /** After the finger: slides to a whole day, then the page follows. */
  #settle(now: number): void {
    if (!this.#settling || !this.#scene) return;
    const { from, to, since } = this.#settling;
    const part = Math.min(1, Math.max(0, now - since) / SETTLE_MS);
    this.#slide = from + (to - from) * (1 - (1 - part) ** 3);
    if (part < 1) {
      this.#redraw();
      return;
    }
    this.#settling = null;
    if (to !== 0) this.#listener.onDay(addDays(this.#scene.days[0]!, to));
  }

  #draw(): void {
    const { clientWidth: width, clientHeight: height } = this.#above;
    if (!this.#scene || width === 0 || height === 0) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (this.#above.width !== Math.round(width * ratio) || this.#above.height !== Math.round(height * ratio)) {
      this.#above.width = Math.round(width * ratio);
      this.#above.height = Math.round(height * ratio);
    }
    const context = this.#above.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.#colors ??= readColors(this.#above);
    this.#brush = new Brush(context, { width, height }, this.#colors, this.#scene.chosen);
    if (this.#scene.kind === 'horizon') {
      drawHorizon(this.#brush, this.#scene, this.#slide);
      return;
    }
    const projection = project({ width, height }, this.#camera({ width, height }));
    this.#terrain?.render({ width, height }, projection);
    drawRelief(this.#brush, this.#scene, projection, this.#heightAt);
  }
}

const isAway = () => typeof lastView.at === 'object' || last.turn !== STRAIGHT.turn || last.tilt !== STRAIGHT.tilt;

/** A canvas does not understand `light-dark()`: the page works the colours out. */
function readColors(element: HTMLElement): Colors {
  const probe = element.parentElement!.appendChild(document.createElement('i'));
  const colors = Object.fromEntries(COLORS.map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color];
  })) as Colors;
  probe.remove();
  return colors;
}
