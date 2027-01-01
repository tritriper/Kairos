import type { CustomLayerInterface, CustomRenderMethodInput, Map as Canvas } from 'maplibre-gl';
import { Camera, Matrix4, Vector3, type WebGLRenderer } from 'three';
import type { Model } from '../../shared/map.ts';
import { toWebMap, WEB_ORIGIN, WEB_UNIT } from '../spacetime/model.ts';
import { Country, rendererFor } from '../spacetime/terrain.ts';
import { foldedHeight, foldedOpacity } from './style.ts';

/** The folded model of the country, as the ground of the map seen from afar. Closer, it leaves its place to the streets. */
export class Folded implements CustomLayerInterface {
  readonly id = 'folded';
  readonly type = 'custom';
  readonly #country: Country;
  readonly #camera = new Camera();
  /** From the units of the model to the whole world of the web maps, 1 wide, where the south is down. */
  readonly #toWorld = new Matrix4()
    .makeTranslation(WEB_ORIGIN[0], WEB_ORIGIN[1], 0)
    .scale(new Vector3(WEB_UNIT, -WEB_UNIT, WEB_UNIT));
  #map: Canvas | null = null;
  /** Shares the canvas of the map. Kept from one style to the next. */
  #renderer: WebGLRenderer | null = null;

  constructor(model: Model) {
    this.#country = new Country(model, toWebMap);
  }

  paint(isDark: boolean): void {
    this.#country.paint(isDark);
  }

  onAdd(map: Canvas, gl: WebGL2RenderingContext): void {
    this.#map = map;
    if (this.#renderer) return;
    this.#renderer = rendererFor({ canvas: map.getCanvas(), context: gl });
    this.#renderer.autoClear = false;
    this.#renderer.shadowMap.needsUpdate = true;
  }

  render(gl: WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput): void {
    const zoom = this.#map!.getZoom();
    const opacity = foldedOpacity(zoom);
    if (opacity === 0) return;
    const renderer = this.#renderer!;
    this.#country.opacity = opacity;
    const height = foldedHeight(zoom);
    if (height !== this.#country.height) {
      this.#country.height = height;
      renderer.shadowMap.needsUpdate = true;
    }
    this.#camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix).multiply(this.#toWorld);
    // Each of the two libraries believes that it is alone.
    renderer.resetState();
    gl.depthRange(0, 1);
    renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    // The depths of the layers below mean nothing here, and those of the model nothing above.
    renderer.clearDepth();
    renderer.render(this.#country.scene, this.#camera);
    renderer.clearDepth();
  }

  /** Before the map itself. */
  remove(): void {
    this.#country.remove();
    this.#renderer?.dispose();
  }
}
