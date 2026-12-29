import L from 'leaflet';
import type { Tile, Track } from '../../shared/map.ts';
import type { PlaceName } from '../../shared/place-name.ts';
import { idsOf, type Idea } from '../explore/ideas.ts';
import type { Point } from '../explore/select.ts';
import { groupClose, type Group } from './groups.ts';
import { placeLabels, type Box } from './labels.ts';
import { decodeLine } from './track.ts';

/** The relief exists between these zooms; beyond, it is stretched. */
const RELIEF_ZOOMS = { minNativeZoom: 5, maxNativeZoom: 11 };
const MAX_ZOOM = 14;
/** From this zoom, a track is more than a scribble. */
const TRACK_ZOOM = 9;
const NAME_ZOOM = 9;
/** Width shown around an opportunity without a track, in metres. */
const SURROUNDINGS = 20_000;
const COUNTRY = L.latLngBounds([-47.3, 166.4], [-34.4, 178.6]);

/** Points closer than this, in pixels, become one with a number. */
const GAP = 30;
/** Room of a point, and of the finger that touches it. */
const TOUCH = 40;
const LABEL_HEIGHT = 15;
const MAX_LABEL = 24;
/** A second touch within this time zooms, and chooses nothing. */
const DOUBLE_TOUCH_MS = 260;

/** Which names choose their room first. */
const RANKS = ['first', 'City', 'Town', 'Village', 'Suburb', 'Locality'];
const FIRST_NAMES = new Set(['Auckland', 'Wellington', 'Christchurch', 'Dunedin', 'Queenstown']);
/** From which zoom each kind of place has its name on the map. */
const KIND_ZOOMS: Record<string, number> = { City: 5, Town: 8, Village: 10, Suburb: 12, Locality: 12 };

export interface Pin {
  opportunity: Idea;
  /** Only at some dates: drawn full. */
  isDated: boolean;
  /** Not possible in the range: drawn pale. */
  isLater: boolean;
}

export interface Scene {
  /** Best first. */
  pins: Pin[];
  /** The place around which to look, and how far. Null: the whole country. */
  area: (Point & { radius: number }) | null;
  chosen: { ids: Set<string>; point: Point | null };
  places: PlaceName[];
  tiles: Tile[];
  tracks: Track[];
}

export interface Listener {
  /** `isKey`: with the keyboard, which has to follow to what opens. */
  onPins: (ids: string[], isKey: boolean) => void;
  onPoint: (point: Point) => void;
  /** The map no longer shows the area as it did at first. */
  onMove: (isAway: boolean) => void;
}

export interface Camera {
  center: L.LatLng;
  zoom: number;
}

/** East of 180°, the Chatham Islands follow the rest of the country instead of being at the other end of the world. */
const toLatLng = ({ lat, lon }: Point) => L.latLng(lat, lon < 0 ? lon + 360 : lon);
const toPoint = ({ lat, lng }: L.LatLng): Point => ({ lat, lon: lng > 180 ? lng - 360 : lng });

class Relief extends L.GridLayer {
  readonly #images: Map<string, string>;

  constructor(tiles: Tile[]) {
    super({ ...RELIEF_ZOOMS, maxZoom: MAX_ZOOM, noWrap: true, className: 'relief' });
    this.#images = new Map(tiles);
  }

  override createTile({ x, y, z }: L.Coords): HTMLElement {
    const image = this.#images.get(`${z}/${x}/${y}`);
    // Nothing but sea.
    if (!image) return document.createElement('div');
    const tile = document.createElement('img');
    tile.alt = '';
    tile.src = `data:image/webp;base64,${image}`;
    return tile;
  }
}

/** Everything that touches Leaflet: draws a scene, and says what is touched. */
export class Drawing {
  readonly #map: L.Map;
  readonly #listener: Listener;
  readonly #area = L.layerGroup();
  readonly #lines = L.layerGroup();
  readonly #marks = L.layerGroup();
  readonly #resize: ResizeObserver;
  #relief: L.GridLayer | null = null;
  #tracks = new Map<string, L.LatLngExpression[][]>();
  #scene: Scene | null = null;
  #groups: { zoom: number; groups: Group<Pin>[] } | null = null;
  #home: Camera | null = null;
  #touch: ReturnType<typeof setTimeout> | undefined;
  #isZooming = false;
  #isGone = false;

  constructor(element: HTMLElement, listener: Listener) {
    this.#listener = listener;
    this.#map = L.map(element, {
      zoomControl: false,
      attributionControl: false,
      // The images are already here: nothing to wait for.
      fadeAnimation: false,
      minZoom: 5,
      maxZoom: MAX_ZOOM,
      // The area fills the screen better than with whole zooms.
      zoomSnap: 0.25,
      maxBounds: [[-54, 158], [-29, 190]],
      maxBoundsViscosity: 1,
    }).fitBounds(COUNTRY);
    for (const layer of [this.#area, this.#lines, this.#marks]) layer.addTo(this.#map);
    this.#map.on('zoomanim', () => {
      this.#isZooming = true;
    });
    this.#map.on('zoomend', () => {
      this.#isZooming = false;
    });
    this.#map.on('moveend', () => {
      if (this.#isGone) return;
      this.#draw();
      this.#listener.onMove(this.#isAway());
    });
    this.#map.on('click', ({ latlng }) => {
      clearTimeout(this.#touch);
      this.#touch = setTimeout(() => this.#listener.onPoint(toPoint(latlng)), DOUBLE_TOUCH_MS);
    });
    this.#map.on('dblclick', () => clearTimeout(this.#touch));
    this.#resize = new ResizeObserver(() => {
      const wasAway = this.#isAway();
      this.#map.invalidateSize({ pan: false });
      if (!wasAway) this.goHome();
    });
    this.#resize.observe(element);
  }

  remove(): void {
    this.#isGone = true;
    clearTimeout(this.#touch);
    this.#resize.disconnect();
    // Leaflet still moves a removed map at the end of a zoom, and fails.
    if (this.#isZooming) this.#map.once('moveend', () => setTimeout(() => this.#map.remove()));
    else this.#map.remove();
  }

  get camera(): Camera {
    return { center: this.#map.getCenter(), zoom: this.#map.getZoom() };
  }

  set camera({ center, zoom }: Camera) {
    this.#map.setView(center, zoom, { animate: false });
  }

  show(scene: Scene): void {
    const old = this.#scene;
    this.#scene = scene;
    if (scene.tiles !== old?.tiles) this.#setRelief(scene.tiles);
    if (scene.tracks !== old?.tracks) {
      this.#tracks = new Map(scene.tracks.map(({ id, lines }) => [id, lines.map(decodeLine)]));
    }
    if (scene.pins !== old?.pins) this.#groups = null;
    this.#draw();
  }

  /** Shows the whole area. */
  goHome(): void {
    const area = this.#scene?.area;
    this.#map.fitBounds(area ? toLatLng(area).toBounds(area.radius * 2000) : COUNTRY, { animate: false, padding: [6, 6] });
    this.#home = this.camera;
    this.#listener.onMove(false);
  }

  /** Shows one opportunity closely: its track, or its surroundings. `covered`: height of what hides the bottom of the map. */
  goTo(id: string, covered: number): void {
    const pin = this.#scene?.pins.find(({ opportunity }) => opportunity.id === id);
    if (!pin) return;
    const track = this.#trackOf(pin.opportunity);
    const at = toLatLng(pin.opportunity.place);
    this.#map.fitBounds(track ? L.latLngBounds(track.flat() as L.LatLngTuple[]).extend(at) : at.toBounds(SURROUNDINGS), {
      animate: false, maxZoom: 13, paddingTopLeft: [40, 40], paddingBottomRight: [40, 40 + covered],
    });
  }

  /** Moves the map just enough to see what is chosen above what hides its bottom. */
  reveal(covered: number): void {
    const { pins, chosen } = this.#scene!;
    const place = chosen.point ?? pins.find(({ opportunity }) => chosen.ids.has(opportunity.id))?.opportunity.place;
    if (!place) return;
    const hidden = this.#map.latLngToContainerPoint(toLatLng(place)).y - (this.#map.getSize().y - covered - TOUCH);
    if (hidden > 0) this.#map.panBy([0, hidden]);
  }

  /** The track may have come with another source of the same walk. */
  #trackOf(idea: Idea): L.LatLngExpression[][] | undefined {
    return idsOf(idea).map((id) => this.#tracks.get(id)).find((track) => track !== undefined);
  }

  #isAway(): boolean {
    if (!this.#home) return false;
    const { center, zoom } = this.#home;
    const [from, to] = [center, this.#map.getCenter()].map((one) => this.#map.project(one, zoom));
    return this.#map.getZoom() !== zoom || from!.distanceTo(to!) > TOUCH;
  }

  #setRelief(tiles: Tile[]): void {
    this.#relief?.remove();
    this.#relief = null;
    if (tiles.length === 0) return;
    this.#relief = new Relief(tiles).addTo(this.#map);
  }

  #draw(): void {
    if (!this.#scene) return;
    this.#drawArea(this.#scene);
    this.#drawLines(this.#scene);
    this.#drawMarks(this.#scene);
  }

  #drawArea({ area, chosen }: Scene): void {
    this.#area.clearLayers();
    if (area) {
      const at = toLatLng(area);
      L.circle(at, { radius: area.radius * 1000, className: 'radius', interactive: false }).addTo(this.#area);
      this.#put(at, 14, span('center'), this.#area);
    }
    if (chosen.point) this.#put(toLatLng(chosen.point), 20, span('point'), this.#area);
  }

  #drawLines({ pins, chosen }: Scene): void {
    this.#lines.clearLayers();
    const zoom = this.#map.getZoom();
    const view = this.#map.getBounds().pad(0.2);
    for (const { opportunity } of pins) {
      const track = this.#trackOf(opportunity);
      const isChosen = chosen.ids.has(opportunity.id);
      if (!track || (zoom < TRACK_ZOOM && !(isChosen && chosen.ids.size === 1))) continue;
      const line = L.polyline(track, { className: isChosen ? 'track chosen' : 'track', interactive: false });
      if (!line.getBounds().isValid() || !view.intersects(line.getBounds())) continue;
      line.addTo(this.#lines);
      if (isChosen) line.bringToFront();
    }
  }

  #drawMarks({ pins, area, chosen, places }: Scene): void {
    this.#marks.clearLayers();
    const zoom = this.#map.getZoom();
    const pixel = (point: Point) => this.#map.project(toLatLng(point), zoom);
    if (this.#groups?.zoom !== zoom) {
      const items = pins.map((pin) => ({ item: pin, at: pixel(pin.opportunity.place) }));
      this.#groups = { zoom, groups: groupClose(items, GAP) };
    }
    const { min, max } = this.#map.getPixelBounds();
    const isInView = ({ x, y }: { x: number; y: number }) => x > min!.x && x < max!.x && y > min!.y && y < max!.y;

    const dots: Box[] = [];
    if (area) dots.push(square(pixel(area), 14));
    const towns: { place: PlaceName; at: L.Point; rank: string }[] = [];
    for (const place of places) {
      if (place.isFormer || place.name.length > MAX_LABEL || zoom < (KIND_ZOOMS[place.kind] ?? Infinity)) continue;
      const at = pixel(place);
      if (!isInView(at)) continue;
      towns.push({ place, at, rank: FIRST_NAMES.has(place.name) ? 'first' : place.kind });
    }
    towns.sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank));
    const labels = towns.map(({ place, at }) => label(place.name, 'town', at, 0));

    for (const group of this.#groups.groups) {
      if (!isInView(group)) continue;
      const count = group.items.length;
      const ids = group.items.map((pin) => pin.opportunity.id);
      const isChosen = ids.some((id) => chosen.ids.has(id));
      const size = count === 1 ? 13 : count < 100 ? 24 : 30;
      const dot = span(['pin', group.items.some((pin) => pin.isDated) && 'dated', count > 1 && 'many', group.items.every((pin) => pin.isLater) && 'later', isChosen && 'chosen']);
      if (count > 1) dot.textContent = String(count);
      const best = group.items[0]!.opportunity.name;
      const marker = this.#put(this.#map.unproject([group.x, group.y], zoom), TOUCH, dot, this.#marks, {
        // Moving the map draws the points again: the one with the focus would lose it.
        interactive: true, keyboard: true, autoPanOnFocus: false, zIndexOffset: isChosen ? 1000 : 0,
      });
      marker.on('click', () => this.#listener.onPins(ids, false));
      const button = marker.getElement()!;
      button.setAttribute('aria-label', count === 1 ? best : `${count} idées, dont ${best}`);
      button.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        this.#listener.onPins(ids, true);
      });
      dots.push(square(group, size));
      if (count === 1 && zoom >= NAME_ZOOM) labels.push(label(best, 'name', group, size / 2 + 3));
    }
    for (const { item, at } of placeLabels(labels, dots)) {
      const text = span(item.kind);
      text.textContent = item.text;
      this.#put(this.#map.unproject([at.x, at.y], zoom), 0, text, this.#marks);
    }
  }

  /** Puts an element of the page at a position, in a square of `size` pixels around it. */
  #put(at: L.LatLng, size: number, html: HTMLElement, layer: L.LayerGroup, options: L.MarkerOptions = {}): L.Marker {
    const icon = L.divIcon({ html, className: 'mark', iconSize: [size, size] });
    return L.marker(at, { icon, interactive: false, keyboard: false, ...options }).addTo(layer);
  }
}

function span(names: string | (string | false)[]): HTMLElement {
  const one = document.createElement('span');
  one.className = [names].flat().filter(Boolean).join(' ');
  return one;
}

const square = ({ x, y }: { x: number; y: number }, size: number): Box =>
  ({ x: x - size / 2, y: y - size / 2, width: size, height: size });

const pen = document.createElement('canvas').getContext('2d')!;

/** A name beside, above or below a position, at `gap` pixels from it. */
function label(name: string, kind: string, { x, y }: { x: number; y: number }, gap: number) {
  const text = name.length > MAX_LABEL ? `${name.slice(0, MAX_LABEL - 1).trimEnd()}…` : name;
  pen.font = `${kind === 'name' ? 600 : 800} 12px 'Overpass Variable', sans-serif`;
  const width = Math.ceil(pen.measureText(text).width) + 2;
  const [middle, center] = [y - LABEL_HEIGHT / 2, x - width / 2];
  const beside = [{ x: x + gap, y: middle }, { x: x - gap - width, y: middle }];
  const around = [16, 24].flatMap((far) => [{ x: center, y: y - LABEL_HEIGHT - far }, { x: center, y: y + far }]);
  const corners = gap > 0 ? beside : [{ x: center, y: middle }, ...around];
  return { item: { text, kind }, width, height: LABEL_HEIGHT, corners };
}
