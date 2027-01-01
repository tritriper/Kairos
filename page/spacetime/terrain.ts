import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, ColorManagement, DirectionalLight, DoubleSide, Group, LinearSRGBColorSpace,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, Scene, Shape, ShapeGeometry, Vector2, WebGLRenderer, type WebGLRendererParameters,
} from 'three';
import type { Model } from '../../shared/map.ts';
import { vertexOf, type Position, type Projection, type Size } from './model.ts';

const LIGHT = { sea: '#a6dcec', shelves: ['#d3f1f2', '#bde7ef'], cliff: '#c79a5c', ground: ['#4fb3d6', '#a3c86c', '#69a65c', '#c3c76f', '#dcb865', '#ab9887', '#ffffff'], ambient: 0.6, sun: 0.56 };
const DARK = { sea: '#0c2a3b', shelves: ['#184a5c', '#113a4c'], cliff: '#4b4438', ground: ['#1d7496', '#3f7358', '#2c5f55', '#5b7a5c', '#7d7a59', '#6d7182', '#dfeaf2'], ambient: 0.5, sun: 0.6 };
/** Depth of the slice under the coast. */
const CLIFF = -0.75;
const DISTANCE = 400;

// The colours of the design system are meant to be shown as they are.
ColorManagement.enabled = false;

/** The country folded like paper, lit from the west. */
export class Country {
  readonly scene = new Scene();
  readonly #ground = new Group();
  readonly #ambient = new AmbientLight(0xffffff);
  readonly #sun = new DirectionalLight(0xffffff);
  readonly #land: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #cliff: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #shelves: Mesh<ShapeGeometry, MeshBasicMaterial>[];
  readonly #faces: number[];

  /** `place`: where a position of the model goes, when what shows it has another projection. */
  constructor(model: Model, place = (position: Position): Position => position) {
    this.#sun.position.set(-110, -25, 95);
    this.#sun.castShadow = true;
    Object.assign(this.#sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 320 });
    this.#sun.shadow.mapSize.set(2048, 2048);
    this.#sun.shadow.bias = -0.0012;
    this.#sun.shadow.normalBias = 0.04;

    const vertices = Array.from({ length: model.vertices.length / 3 }, (_, index) => place(vertexOf(model, index)));
    this.#faces = model.faces;
    const count = model.faces.length / 4;
    const land = geometry(Array.from({ length: count }, (_, face) => [0, 1, 2].flatMap((corner) => vertices[model.faces[face * 4 + corner]!]!)).flat());
    land.setAttribute('color', new BufferAttribute(new Float32Array(count * 9), 3));
    this.#land = new Mesh(land, new MeshLambertMaterial({ vertexColors: true }));
    this.#land.castShadow = true;
    this.#land.receiveShadow = true;

    const cliff = model.coasts.flatMap(([from, to]) => Array.from({ length: to - from }, (_, index) => {
      const [a, b] = [vertices[from + index]!, vertices[index + 1 < to - from ? from + index + 1 : from]!];
      const [below, belowNext] = [[a[0], a[1], CLIFF], [b[0], b[1], CLIFF]];
      return [a, below, b, b, below, belowNext].flat();
    })).flat();
    this.#cliff = new Mesh(geometry(cliff), new MeshLambertMaterial({ side: DoubleSide }));
    this.#shelves = model.shelves.map((outlines, index) => {
      const shapes = outlines.map((flat) => new Shape(Array.from({ length: flat.length / 2 }, (_, point) => {
        const [x, y] = place([flat[point * 2]!, flat[point * 2 + 1]!, 0]);
        return new Vector2(x, y);
      })));
      const shelf = new Mesh(new ShapeGeometry(shapes), new MeshBasicMaterial());
      shelf.position.z = CLIFF + 0.03 - 0.06 * index;
      return shelf;
    });
    this.#ground.add(...this.#meshes);
    // From the top down: once the model fades, what it hides must stay hidden.
    for (const [order, mesh] of this.#meshes.entries()) mesh.renderOrder = order;
    this.scene.add(this.#ambient, this.#sun, this.#ground);
  }

  get #meshes() {
    return [this.#land, this.#cliff, ...this.#shelves];
  }

  paint(isDark: boolean): void {
    const look = isDark ? DARK : LIGHT;
    this.#cliff.material.color.set(look.cliff);
    for (const [index, shelf] of this.#shelves.entries()) shelf.material.color.set(look.shelves[index % 2]!);
    this.#ambient.intensity = look.ambient * Math.PI;
    this.#sun.intensity = look.sun * Math.PI;
    const colors = this.#land.geometry.getAttribute('color') as BufferAttribute;
    const kinds = look.ground.map((color) => new Color(color));
    for (let face = 0; face < this.#faces.length / 4; face += 1) {
      const kind = this.#faces[face * 4 + 3]!;
      // Each facet a little lighter or darker, or the relief looks painted. Not the lakes.
      const shade = kind === 0 ? 1 : 1 + (((face * 7919) % 97) / 97 - 0.5) * 0.11;
      const { r, g, b } = kinds[kind]!;
      for (let corner = 0; corner < 3; corner += 1) colors.setXYZ(face * 3 + corner, r * shade, g * shade, b * shade);
    }
    colors.needsUpdate = true;
  }

  /** From 0, invisible, to 1. */
  set opacity(opacity: number) {
    const transparent = opacity < 1;
    for (const { material } of this.#meshes) {
      // three.js fixes « opaque » in the program it builds: without another one, the model would never fade.
      if (material.transparent !== transparent) material.needsUpdate = true;
      Object.assign(material, { opacity, transparent });
    }
  }

  /** How high the mountains stand and how deep the cliffs go, 1 as in the model. */
  get height(): number {
    return this.#ground.scale.z;
  }

  set height(height: number) {
    this.#ground.scale.z = height;
  }

  remove(): void {
    for (const { geometry: shape, material } of this.#meshes) {
      shape.dispose();
      material.dispose();
    }
    this.#sun.dispose();
  }
}

/** A renderer for the model. It never moves, only the camera: `shadowMap.needsUpdate` when its colours or its place change. */
export function rendererFor(parameters: WebGLRendererParameters): WebGLRenderer {
  const renderer = new WebGLRenderer(parameters);
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  return renderer;
}

/** The model alone, seen by *Relief*. */
export class Terrain {
  readonly #renderer: WebGLRenderer;
  readonly #country: Country;
  readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 1, 900);
  #size = '';

  /** Throws when the phone has no WebGL. */
  constructor(canvas: HTMLCanvasElement, model: Model) {
    this.#renderer = rendererFor({ canvas, antialias: true });
    this.#country = new Country(model);
    this.#camera.up.set(0, 0, 1);
  }

  paint(isDark: boolean): void {
    this.#country.scene.background = new Color((isDark ? DARK : LIGHT).sea);
    this.#country.paint(isDark);
    this.#renderer.shadowMap.needsUpdate = true;
  }

  /** Same projection as the marks drawn over it. */
  render({ width, height }: Size, { middle, camera: { turn, tilt, at: [x, y, z], scale } }: Projection): void {
    const ratio = Math.min(2, devicePixelRatio);
    if (this.#size !== `${width} ${height} ${ratio}`) {
      this.#renderer.setPixelRatio(ratio);
      this.#renderer.setSize(width, height, false);
      this.#size = `${width} ${height} ${ratio}`;
    }
    this.#camera.left = -middle.x / scale;
    this.#camera.right = (width - middle.x) / scale;
    this.#camera.top = middle.y / scale;
    this.#camera.bottom = (middle.y - height) / scale;
    const flat = Math.cos(tilt) * DISTANCE;
    this.#camera.position.set(x - Math.sin(turn) * flat, y - Math.cos(turn) * flat, z + Math.sin(tilt) * DISTANCE);
    this.#camera.lookAt(x, y, z);
    this.#camera.updateProjectionMatrix();
    this.#renderer.render(this.#country.scene, this.#camera);
  }

  remove(): void {
    this.#country.remove();
    this.#renderer.dispose();
  }
}

function geometry(positions: number[]): BufferGeometry {
  const one = new BufferGeometry();
  one.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  one.computeVertexNormals();
  return one;
}
