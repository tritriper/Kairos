import { pulled, settled, spread } from '../explore/slider.ts';
import type { Span } from '../map/timed.ts';
import { Brush, readColors, type Colors, type Touch } from './brush.ts';
import { MAX_SHOWN } from './days.ts';
import { listen, type Pinch } from './gestures.ts';
import { drawHorizon, groundOf } from './horizon.ts';
import type { Scene } from './scene.ts';

export interface Listener {
  /** Null: touched where nothing is. */
  onTouch: (touch: Touch | null) => void;
  /** Where the fingers bring the days shown: whole days once `isDone`, the same as before when they came back. */
  onSpan: (span: Span, isDone: boolean) => void;
  /** Two fingers, up and down: closer or further. */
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
  /** The days under the fingers, before the page follows. */
  #span: Span | null = null;
  /** The same when two fingers met. */
  #met: Span | null = null;
  #settling: { from: Span; to: Span; since: number } | null = null;
  #hasPinched = false;

  constructor(canvas: HTMLCanvasElement, listener: Listener) {
    this.#canvas = canvas;
    this.#listener = listener;
    this.#stop = listen(canvas, {
      onTouch: (at) => this.#listener.onTouch(this.#brush?.at(at) ?? null),
      onDrag: ({ x }, along) => along === 'x' && this.#drag(x),
      onPinch: (pinch, along) => (along === 'x' || !this.#scene?.area ? this.#spread(pinch) : this.#onPinch(pinch)),
      onEnd: () => this.#end(),
    });
    this.#isDark.addEventListener('change', this.#repaint);
    document.addEventListener('pointerdown', this.#onButton, true);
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
    document.removeEventListener('pointerdown', this.#onButton, true);
    this.#resize.disconnect();
  }

  show(scene: Scene): void {
    const old = this.#scene?.span;
    if (scene.span.from !== old?.from || scene.span.to !== old.to) [this.#span, this.#settling] = [null, null];
    this.#scene = scene;
    this.#draw();
  }

  readonly #repaint = (): void => {
    this.#colors = null;
    this.#redraw();
  };

  #drag(x: number): void {
    if (!this.#scene) return;
    const span = this.#span ?? this.#scene.span;
    this.#follow(pulled(span, 'days', -x / this.#groundOf(span).unit, this.#scene.limits));
  }

  /** The days stay under the fingers: these may also move side by side. */
  #spread({ isFirst, factor, x, by }: Pinch): void {
    if (!this.#scene) return;
    const { limits } = this.#scene;
    if (isFirst || !this.#met) this.#met = this.#span ?? this.#scene.span;
    const { from, to } = this.#met;
    const { unit, first } = this.#groundOf(this.#met);
    const at = Math.max(from, Math.min(to, from + x / unit - first));
    const span = spread(this.#met, factor, at, MAX_SHOWN, limits);
    this.#follow(pulled(span, 'days', -by / this.#groundOf(span).unit, limits));
  }

  #follow(span: Span): void {
    [this.#span, this.#settling] = [span, null];
    this.#listener.onSpan(span, false);
    this.#redraw();
  }

  #groundOf({ from, to }: Span) {
    return groundOf(this.#canvas.clientWidth, this.#canvas.clientHeight, to - from);
  }

  #onPinch({ isFirst, factor }: Pinch): void {
    if (isFirst) this.#hasPinched = false;
    if (this.#hasPinched || (factor < PINCHED && factor > 1 / PINCHED)) return;
    // One step for each gesture, or the distance runs away.
    this.#hasPinched = true;
    this.#listener.onRadius(factor > 1 ? -1 : 1);
  }

  /** A button touched while the days still glide, to another view for instance, finds them where they were going. */
  readonly #onButton = ({ target }: Event): void => {
    if (this.#span && (target as Element).closest('a, button')) this.#finish(settled(this.#span, 'days'));
  };

  #end(): void {
    if (!this.#span) return;
    const { matches: isStill } = matchMedia('(prefers-reduced-motion: reduce)');
    this.#settling = { from: this.#span, to: settled(this.#span, 'days'), since: isStill ? 0 : performance.now() };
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

  /** After the fingers: goes to whole days, then the page follows. */
  #settle(now: number): void {
    if (!this.#settling || !this.#scene) return;
    const { from, to, since } = this.#settling;
    const part = Math.min(1, Math.max(0, now - since) / SETTLE_MS);
    const mix = (a: number, b: number) => a + (b - a) * (1 - (1 - part) ** 3);
    this.#span = { from: mix(from.from, to.from), to: mix(from.to, to.to) };
    if (part < 1) {
      this.#redraw();
      return;
    }
    this.#finish(to);
  }

  #finish(to: Span): void {
    const { span } = this.#scene!;
    this.#settling = null;
    this.#span = to.from === span.from && to.to === span.to ? null : to;
    this.#listener.onSpan(to, true);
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
    drawHorizon(this.#brush, this.#scene, this.#span ?? this.#scene.span);
  }
}
