import { addDays, daysBetween } from '../explore/days.ts';
import { Brush, type Colors, type Touch } from './brush.ts';
import { listen } from './gestures.ts';
import { drawHorizon, groundOf } from './horizon.ts';
import { heightFinder, HOME, project, toModel, type Camera, type Position } from './model.ts';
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

/** How the model was looked at, and around which place: found again after the page of an opportunity. */
const last = { area: '', camera: HOME };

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
  #heightAt: (x: number, y: number) => number = () => 0;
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
      onPinch: (factor, move) => this.#onPinch(factor, move),
      onEnd: () => this.#end(),
    }));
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
    this.#resize = new ResizeObserver(() => this.#draw());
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
      const area = scene.area ? `${scene.area.lat},${scene.area.lon} ${scene.area.radius}` : 'country';
      if (last.area !== area) this.#look({ ...HOME });
      last.area = area;
      this.#listener.onAway(isAway(last.camera));
      if (scene.model && scene.model !== this.#model) void this.#load(scene.model);
    }
    this.#draw();
  }

  goHome(): void {
    this.#look({ ...HOME });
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

  #look(camera: Camera): void {
    last.camera = camera;
    this.#listener.onAway(isAway(camera));
    this.#redraw();
  }

  #drag(x: number, y: number, along: 'x' | 'y'): void {
    if (!this.#scene) return;
    if (this.#scene.kind === 'relief') {
      const { camera } = last;
      this.#look({ ...camera, turn: camera.turn + x * 0.008, tilt: clamp(camera.tilt + y * 0.006, 0.2, 1.45) });
    } else if (along === 'x') {
      const { days, firstDay, lastDay } = this.#scene;
      const { unit } = groundOf(this.#above.clientWidth, this.#above.clientHeight, days.length);
      this.#settling = null;
      this.#slide = clamp(this.#slide - x / unit, daysBetween(days[0]!, firstDay), daysBetween(days.at(-1)!, lastDay));
      this.#redraw();
    }
  }

  #onPinch(factor: number, { x, y }: { x: number; y: number }): void {
    if (this.#scene?.kind === 'relief') {
      const { camera } = last;
      const zoom = clamp(camera.zoom * factor, 0.4, 7);
      const reach = this.#above.clientWidth * Math.max(0.6, zoom);
      this.#look({ ...camera, zoom, dx: clamp(camera.dx + x, -reach, reach), dy: clamp(camera.dy + y, -reach, reach) });
      return;
    }
    this.#pinch *= factor;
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
    const { area } = this.#scene;
    const [x, y] = area ? toModel(area) : [0, 0];
    const target: Position = [x, y, this.#heightAt(x, y)];
    const projection = project({ width, height }, last.camera, target, area?.radius ?? null);
    this.#terrain?.render({ width, height }, projection);
    drawRelief(this.#brush, this.#scene, projection, this.#heightAt);
  }
}

const isAway = (camera: Camera) => (Object.keys(HOME) as (keyof Camera)[]).some((key) => camera[key] !== HOME[key]);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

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
