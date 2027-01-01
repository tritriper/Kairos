import { addDays, daysBetween } from '../explore/days.ts';
import { Brush, readColors, type Colors, type Touch } from './brush.ts';
import { listen } from './gestures.ts';
import { drawHorizon, groundOf } from './horizon.ts';
import type { Scene } from './scene.ts';

export interface Listener {
  /** Null: touched where nothing is. */
  onTouch: (touch: Touch | null) => void;
  /** The finger slid to another first day. */
  onDay: (day: string) => void;
  /** Two fingers: closer or further. */
  onRadius: (step: 1 | -1) => void;
}

const SETTLE_MS = 200;
const PINCHED = 1.3;

/** The canvas of Horizon. Says what is touched, and follows the fingers. */
export class Stage {
  readonly #listener: Listener;
  readonly #canvas: HTMLCanvasElement;
  readonly #resize: ResizeObserver;
  readonly #isDark = matchMedia('(prefers-color-scheme: dark)');
  readonly #stop: () => void;
  #colors: Colors | null = null;
  #scene: Scene | null = null;
  #brush: Brush | null = null;
  #isGone = false;
  #frame = 0;
  /** Days the finger moved, before the page follows. */
  #slide = 0;
  #settling: { from: number; to: number; since: number } | null = null;
  #pinch = 1;
  #hasPinched = false;

  constructor(canvas: HTMLCanvasElement, listener: Listener) {
    this.#canvas = canvas;
    this.#listener = listener;
    this.#stop = listen(canvas, {
      onTouch: (at) => this.#listener.onTouch(this.#brush?.at(at) ?? null),
      onDrag: ({ x }, along) => along === 'x' && this.#drag(x),
      onPinch: (factor) => this.#onPinch(factor),
      onEnd: () => this.#end(),
    });
    this.#isDark.addEventListener('change', this.#repaint);
    this.#resize = new ResizeObserver(() => this.#draw());
    this.#resize.observe(canvas);
    // Names are measured: they must be again once the font is there.
    void document.fonts.ready.then(() => this.#redraw());
  }

  remove(): void {
    this.#isGone = true;
    cancelAnimationFrame(this.#frame);
    this.#stop();
    this.#isDark.removeEventListener('change', this.#repaint);
    this.#resize.disconnect();
  }

  show(scene: Scene): void {
    if (scene.days[0] !== this.#scene?.days[0]) [this.#slide, this.#settling] = [0, null];
    this.#scene = scene;
    this.#draw();
  }

  readonly #repaint = (): void => {
    this.#colors = null;
    this.#redraw();
  };

  #drag(x: number): void {
    if (!this.#scene) return;
    const { days, firstDay, lastDay } = this.#scene;
    const { unit } = groundOf(this.#canvas.clientWidth, this.#canvas.clientHeight, days.length);
    this.#settling = null;
    const [min, max] = [daysBetween(days[0]!, firstDay), daysBetween(days.at(-1)!, lastDay)];
    this.#slide = Math.max(min, Math.min(max, this.#slide - x / unit));
    this.#redraw();
  }

  #onPinch(factor: number): void {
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
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!this.#scene || width === 0 || height === 0) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (this.#canvas.width !== Math.round(width * ratio) || this.#canvas.height !== Math.round(height * ratio)) {
      this.#canvas.width = Math.round(width * ratio);
      this.#canvas.height = Math.round(height * ratio);
    }
    const context = this.#canvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.#colors ??= readColors(this.#canvas.parentElement!);
    this.#brush = new Brush(context, { width, height }, this.#colors, this.#scene.chosen);
    drawHorizon(this.#brush, this.#scene, this.#slide);
  }
}
