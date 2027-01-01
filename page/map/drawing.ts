import type { Feature, MultiLineString, Point as GeoPoint } from 'geojson';
import {
  addProtocol, LngLat, LngLatBounds, Map as Canvas, Marker, MercatorCoordinate, setWorkerUrl, type GeoJSONSource,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { PMTiles, Protocol } from 'pmtiles';
import type { Model, Tile, Track } from '../../shared/map.ts';
import type { PlaceName } from '../../shared/place-name.ts';
import type { OpportunityType } from '../../shared/vocabulary.ts';
import { idsOf, type Idea } from '../explore/ideas.ts';
import type { Point } from '../explore/select.ts';
import { LOOKS, outline } from '../spacetime/look.ts';
import type { Folded } from './folded.ts';
import { groupClose, type Group } from './groups.ts';
import type { Viewpoint } from './map-store.ts';
import { FOOT, TILT, TILTED } from './rise.ts';
import type { StreetsSource } from './streets.ts';
import { mapStyle, RELIEF_UNDER_STREETS, SOURCES } from './style.ts';
import { TimeLayer, type TimeScene } from './time-layer.ts';
import { decodeLine } from './track.ts';

setWorkerUrl(workerUrl);

const MIN_ZOOM = 4;
const MAX_ZOOM = 18;
/** In degrees. Further down, the horizon would take half of the screen. */
const MAX_PITCH = 60;
/** In degrees: less is a finger that trembled. */
const TURNED = 1;
const NAME_ZOOM = 8;
/** How far to show around an opportunity without a track, in kilometres: with the streets, and with only the relief. */
const SURROUNDINGS = { streets: 1, relief: 10 };
const COUNTRY = new LngLatBounds([166.4, -47.3], [178.6, -34.4]);
/** One turn of the world, in pixels, at zoom 0. */
const WORLD = 512;

/** Points closer than this, in pixels, become one with a number. */
const GAP = 30;
/** Room of a point, and of the finger that touches it. */
const TOUCH = 40;
const TILT_MS = 700;
/** How much further the tilted map looks at the whole country, in zooms: its south would be under the screen. */
const STEP_BACK = 0.7;
/** And how far to the right, in pixels: the scale of the time stands at the left. */
const ASIDE = 24;
/** A mouse that moved more than this between down and up was moving the map. */
const STILL = 4;
/** A second touch within this time zooms, and chooses nothing. */
const DOUBLE_TOUCH_MS = 260;

/** Without the streets: which names choose their room first, and from which zoom each kind of place has its own. */
const FIRST_NAMES = new Set(['Auckland', 'Wellington', 'Christchurch', 'Dunedin', 'Queenstown']);
const KINDS = ['City', 'Town', 'Village', 'Suburb', 'Locality'];
const KIND_ZOOMS: Record<string, number> = { City: 4, Town: 7, Village: 9, Suburb: 11, Locality: 11 };

/** The size of the invisible image that keeps the names away from the points. */
const ROOM = 10;
/** Nothing but sea: one transparent pixel. */
const NO_IMAGE = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='), (one) => one.charCodeAt(0),
);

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
  /** The place to open on, and how far around. Null: the whole country. */
  area: (Point & { radius: number }) | null;
  /** What to show first instead of the area. Null: the area. */
  spread: Point[] | null;
  chosen: { ids: Set<string>; point: Point | null };
  places: PlaceName[];
  tiles: Tile[];
  tracks: Track[];
  /** The country as a folded model, seen from afar. Null: the relief of the tiles does it. */
  model: Model | null;
  /** Null: the server has none. */
  streets: StreetsSource | null;
  /** The streets cannot be read now: the relief and the names of the page do what they can. */
  areStreetsMissing: boolean;
}

export interface Listener {
  /** `isKey`: with the keyboard, which has to follow to what opens. `at`: when it stands on the tilted map, in days since today began. */
  onPins: (ids: string[], isKey: boolean, at: number | null) => void;
  onPoint: (point: Point) => void;
  /** The map no longer shows the area as it did at first. */
  onMove: (isAway: boolean) => void;
  /** With the button or with two fingers. */
  onTilt: (isTilted: boolean) => void;
}

interface Camera {
  center: LngLat;
  zoom: number;
  /** In degrees. */
  bearing: number;
  pitch: number;
}

/** East of 180°, the Chatham Islands follow the rest of the country instead of being at the other end of the world. */
const toLngLat = ({ lat, lon }: Point) => new LngLat(lon < 0 ? lon + 360 : lon, lat);
const toPoint = ({ lat, lng }: LngLat): Point => ({ lat, lon: lng > 180 ? lng - 360 : lng });

/** Position in pixels in the whole world, at a zoom. */
function pixel(at: LngLat, zoom: number) {
  const { x, y } = MercatorCoordinate.fromLngLat(at);
  const size = WORLD * 2 ** zoom;
  return { x: x * size, y: y * size };
}

const streetsProtocol = new Protocol();
addProtocol('pmtiles', streetsProtocol.tile);

let relief = new Map<string, string>();
let reliefTiles: Tile[] | null = null;
addProtocol('relief', async ({ url }) => {
  const image = relief.get(url.slice('relief://'.length));
  return { data: image ? Uint8Array.from(atob(image), (one) => one.charCodeAt(0)).buffer : NO_IMAGE.slice().buffer };
});

/** The letters are drawn once and kept: the font must be there before, with the macrons of Māori names. */
const fontReady = document.fonts.load('700 12px "Overpass Variable"', 'aāĀ').catch(() => undefined);

/** Everything that touches the map library: draws a scene, and says what is touched. */
export class Drawing {
  readonly #map: Canvas;
  readonly #listener: Listener;
  readonly #resize: ResizeObserver;
  readonly #scheme = matchMedia('(prefers-color-scheme: dark)');
  #areaMarks: Marker[] = [];
  #marks: Marker[] = [];
  #tracks = new Map<string, [number, number][][]>();
  #scene: Scene | null = null;
  #groups: { zoom: number; groups: Group<Pin>[] } | null = null;
  #folded: Folded | null = null;
  readonly #time: TimeLayer;
  /** What the time shows, and the ground leaves to it. */
  #timed = new Set<string>();
  #isTilted = false;
  #home: { center: LngLat; zoom: number; isCountry: boolean } | null = null;
  /** As the map was once it had shown the home: it may not go as far as asked. */
  #arrived: Camera | null = null;
  /** On its way home. Stopped before 1, it did not arrive. */
  #going: { part: number } | null = null;
  /** The viewpoint asked, and how far the map could follow it. */
  #opened: { asked: Viewpoint; got: Camera } | null = null;
  #touch: ReturnType<typeof setTimeout> | undefined;
  /** The style has its sources: they can be filled. */
  #isStyled = false;
  #isGone = false;

  /** Throws when the browser cannot draw a map. */
  constructor(element: HTMLElement, listener: Listener) {
    this.#listener = listener;
    this.#map = new Canvas({
      container: element,
      attributionControl: false,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      bounds: COUNTRY,
      maxBounds: [[156, -54], [192, -29]],
      maxPitch: MAX_PITCH,
      // Done below, to keep the area on the screen.
      trackResize: false,
      fadeDuration: 150,
      locale: { 'Map.Title': 'Carte' },
    });
    this.#time = new TimeLayer(this.#map);
    // A tile that did not come is not a fault of the page: `areStreetsMissing` says it.
    this.#map.on('error', () => undefined);
    // Asked by what a previous style was still drawing.
    this.#map.setMissingStyleImageResolver(() => this.#addRoom());
    this.#map.on('style.load', () => this.#fillStyle());
    // A phone that sleeps may take the drawing back. The library loads the style again once it has it.
    this.#map.on('webglcontextlost', () => {
      this.#isStyled = false;
    });
    this.#map.on('moveend', () => {
      if (this.#going?.part === 1) this.#arrived = this.#camera;
      this.#going = null;
      this.#drawMarks();
      this.#listener.onMove(this.#isAway());
    });
    this.#map.on('pitch', () => this.#followTilt());
    this.#map.on('click', ({ lngLat, point }) => {
      clearTimeout(this.#touch);
      const ids = this.#time.at(point);
      if (ids) {
        this.#listener.onPins(ids, false, this.#time.timeOf(ids));
        return;
      }
      this.#touch = setTimeout(() => this.#listener.onPoint(toPoint(lngLat)), DOUBLE_TOUCH_MS);
    });
    // On a touch screen, the second touch says nothing else.
    this.#map.on('zoomstart', () => clearTimeout(this.#touch));
    this.#map.on('dblclick', () => clearTimeout(this.#touch));
    this.#scheme.addEventListener('change', this.#setStyle);
    this.#resize = new ResizeObserver(() => {
      const wasAway = this.#isAway();
      this.#map.resize();
      if (!wasAway) this.goHome();
    });
    this.#resize.observe(element);
  }

  remove(): void {
    this.#isGone = true;
    clearTimeout(this.#touch);
    this.#scheme.removeEventListener('change', this.#setStyle);
    this.#resize.disconnect();
    this.#folded?.remove();
    this.#map.remove();
  }

  focus(): void {
    this.#map.getCanvas().focus({ preventScroll: true });
  }

  /** As it was given when nobody moved the map since, even if the map could not go that far. */
  get viewpoint(): Viewpoint | 'area' | 'tilted area' {
    if (!this.#isAway()) return this.#isTilted ? 'tilted area' : 'area';
    if (this.#opened && !this.#hasLeft(this.#opened.got)) return this.#opened.asked;
    const { center, ...camera } = this.#camera;
    return { center: toPoint(center), ...camera };
  }

  set viewpoint(asked: Viewpoint) {
    this.#map.jumpTo({ ...asked, center: toLngLat(asked.center) });
    this.#opened = { asked, got: this.#camera };
  }

  get #camera(): Camera {
    return { center: this.#map.getCenter(), zoom: this.#map.getZoom(), bearing: this.#map.getBearing(), pitch: this.#map.getPitch() };
  }

  /** What happens, over its place on the tilted map. Null: flat, the marks on the ground say it. */
  showTime(scene: TimeScene | null): void {
    const old = this.#timed;
    this.#timed = scene?.ids ?? new Set();
    this.#time.show(scene);
    if (old !== this.#timed) this.#drawMarks();
  }

  /** Lays the map down for the time to rise over it, or straightens it up. What was in the middle stays at its foot. */
  tilt(isTilted: boolean): void {
    const { clientWidth, clientHeight } = this.#map.getContainer();
    this.#map.stop();
    if (!this.#isAway()) this.#lookHome(isTilted, TILT_MS);
    else if (isTilted) this.#map.easeTo({ center: this.#map.getCenter(), pitch: TILT, offset: this.#foot, duration: TILT_MS });
    else this.#map.easeTo({ center: this.#map.unproject([clientWidth / 2, clientHeight * FOOT]), pitch: 0, bearing: 0, duration: TILT_MS });
  }

  #lookHome(isTilted: boolean, duration: number): void {
    const { center, zoom, isCountry } = this.#home!;
    const going = { part: 1 };
    this.#going = going;
    const [x, y] = this.#foot;
    this.#map.easeTo({
      center, bearing: 0, duration,
      easing: (part) => {
        going.part = part;
        return part * part * (3 - 2 * part);
      },
      ...(isTilted ? { zoom: isCountry ? Math.max(MIN_ZOOM, zoom - STEP_BACK) : zoom, pitch: TILT, offset: [isCountry ? x + ASIDE : x, y] } : { zoom, pitch: 0 }),
    });
  }

  /** From the middle of the screen. */
  get #foot(): [number, number] {
    return [0, this.#map.getContainer().clientHeight * (FOOT - 0.5)];
  }

  #followTilt(): void {
    const isTilted = this.#map.getPitch() >= TILTED;
    if (isTilted === this.#isTilted) return;
    this.#isTilted = isTilted;
    this.#map.getContainer().classList.toggle('tilted', isTilted);
    this.#listener.onTilt(isTilted);
  }

  show(scene: Scene): void {
    const old = this.#scene;
    this.#scene = scene;
    if (scene.tiles !== reliefTiles) {
      reliefTiles = scene.tiles;
      relief = new Map(scene.tiles);
      // The sea stands where the images were missing.
      if (this.#isStyled) this.#map.refreshTiles('relief');
    }
    if (scene.tracks !== old?.tracks) {
      this.#tracks = new Map(scene.tracks.map(({ id, lines }) => [id, lines.map((line) => decodeLine(line).map(([lat, lon]) => {
        const { lng } = toLngLat({ lat, lon });
        return [lng, lat];
      }))]));
    }
    if (scene.model && scene.model !== old?.model) void this.#fold(scene.model);
    if (scene.pins !== old?.pins) this.#groups = null;
    // Back after a cut, the library would remember what failed: start afresh.
    const areBack = old?.areStreetsMissing && !scene.areStreetsMissing;
    if (!old || scene.streets !== old.streets || areBack) {
      if (scene.streets) streetsProtocol.add(new PMTiles(scene.streets));
      void this.#setStyle();
    } else if (scene.areStreetsMissing !== old.areStreetsMissing) this.#showWhatIsMissing();
    if (scene.places !== old?.places) this.#fillTowns();
    if (scene.pins !== old?.pins || scene.tracks !== old.tracks || scene.chosen !== old.chosen) this.#fillTracks();
    if (scene.area !== old?.area || scene.chosen !== old?.chosen) this.#drawArea();
    this.#drawMarks();
  }

  /** Shows the whole area, or everything that is spread over the country, tilted or not. */
  goHome({ isSmooth = false, isTilted = this.#isTilted } = {}): void {
    const { area, spread } = this.#scene ?? {};
    this.#map.stop();
    const bounds = new LngLatBounds();
    for (const point of spread ?? []) bounds.extend(around(point, SURROUNDINGS.relief));
    if (bounds.isEmpty()) bounds.extend(area && !spread ? around(area, area.radius) : COUNTRY);
    const fit = (bottom: number) => this.#map.cameraForBounds(bounds, { bearing: 0, padding: { left: 6, top: 6, right: 6, bottom } });
    // The buttons would hide the southernmost ones, unless the screen is too small to leave them room.
    const roomy = spread ? fit(60) : undefined;
    const camera = roomy?.zoom !== undefined && roomy.zoom >= MIN_ZOOM ? roomy : fit(6);
    // No room yet to draw in.
    if (!camera?.center || camera.zoom === undefined) return;
    this.#home = { center: LngLat.convert(camera.center), zoom: Math.max(MIN_ZOOM, camera.zoom), isCountry: !area || spread !== null };
    this.#lookHome(isTilted, isSmooth ? 500 : 0);
    this.#listener.onMove(false);
  }

  /** Shows one opportunity closely: its track, or its surroundings. `covered`: height of what hides the bottom of the map. */
  goTo(id: string, covered: number): void {
    if (!this.#scene) return;
    const { pins, streets, areStreetsMissing } = this.#scene;
    const pin = pins.find(({ opportunity }) => opportunity.id === id);
    if (!pin) return;
    const surroundings = SURROUNDINGS[streets && !areStreetsMissing ? 'streets' : 'relief'];
    const track = this.#trackOf(pin.opportunity);
    const bounds = around(pin.opportunity.place, track ? 0 : surroundings);
    for (const point of track?.flat() ?? []) bounds.extend(point);
    this.#map.fitBounds(bounds, { animate: false, maxZoom: 15, padding: { left: 40, top: 40, right: 40, bottom: 40 + covered } });
  }

  /** Moves the map just enough to see what is chosen above what hides its bottom. */
  reveal(covered: number): void {
    const { pins, chosen } = this.#scene!;
    // One evening in sight is enough.
    const mark = this.#time.marksOf(chosen.ids).toSorted((a, b) => a.y - b.y).find(({ y }) => y > 0);
    const place = chosen.point ?? pins.find(({ opportunity }) => chosen.ids.has(opportunity.id))?.opportunity.place;
    if (!mark && !place) return;
    const { clientWidth, clientHeight } = this.#map.getContainer();
    const { x, y } = mark ?? this.#map.project(toLngLat(place!));
    // Out of the screen, it was left there: the map stays where the person looks.
    if (x < 0 || x > clientWidth || y > clientHeight) return;
    const hidden = y - (clientHeight - covered - TOUCH);
    if (hidden > 0) this.#map.panBy([0, hidden]);
  }

  /** The track may have come with another source of the same walk. */
  #trackOf(idea: Idea): [number, number][][] | undefined {
    return idsOf(idea).map((id) => this.#tracks.get(id)).find((track) => track !== undefined);
  }

  #isAway(): boolean {
    if (!this.#arrived) return false;
    const { pitch } = this.#camera;
    // Tilted with two fingers, it still shows the same.
    return this.#hasLeft(this.#isTilted ? { ...this.#arrived, pitch } : this.#arrived);
  }

  #hasLeft({ center, zoom, bearing, pitch }: Camera): boolean {
    const now = this.#camera;
    if (Math.abs(now.bearing - bearing) > TURNED || Math.abs(now.pitch - pitch) > TURNED) return true;
    const [from, to] = [pixel(center, zoom), pixel(now.center, zoom)];
    return Math.abs(now.zoom - zoom) > 0.01 || Math.hypot(from.x - to.x, from.y - to.y) > STILL;
  }

  readonly #setStyle = async (): Promise<void> => {
    this.#isStyled = false;
    await fontReady;
    if (this.#isGone) return;
    this.#time.repaint();
    const streets = this.#scene?.streets;
    this.#map.setStyle(
      mapStyle({ isDark: this.#scheme.matches, streets: streets ? `pmtiles://${streets.getKey()}/{z}/{x}/{y}` : null }), { diff: false },
    );
  };

  /** A new style starts empty. */
  #fillStyle(): void {
    this.#isStyled = true;
    this.#addRoom();
    this.#addFolded();
    this.#map.addLayer(this.#time);
    if (!this.#scene) return;
    this.#showWhatIsMissing();
    this.#fillTowns();
    this.#fillTracks();
    this.#drawArea();
    this.#drawMarks();
  }

  async #fold(model: Model): Promise<void> {
    try {
      const { Folded: Loaded } = await import('./folded.ts');
      if (this.#isGone || this.#scene?.model !== model) return;
      if (this.#folded && this.#map.getLayer(this.#folded.id)) this.#map.removeLayer(this.#folded.id);
      this.#folded?.remove();
      this.#folded = new Loaded(model);
      if (this.#isStyled) this.#addFolded();
    } catch {
      // Without it, the relief of the tiles stays.
    }
  }

  /** Over the ground and the streets, under what Kairos draws and the names. */
  #addFolded(): void {
    if (!this.#folded) return;
    this.#folded.paint(this.#scheme.matches);
    this.#map.addLayer(this.#folded, 'tracks');
  }

  #addRoom(): void {
    if (!this.#map.hasImage('room')) this.#map.addImage('room', { width: ROOM, height: ROOM, data: new Uint8Array(ROOM * ROOM * 4) });
  }

  #fill(source: (typeof SOURCES)[number], features: Feature[]): void {
    if (this.#isStyled) this.#map.getSource<GeoJSONSource>(source)!.setData({ type: 'FeatureCollection', features });
  }

  #showWhatIsMissing(): void {
    if (!this.#isStyled || !this.#scene?.streets) return;
    const isMissing = this.#scene.areStreetsMissing;
    this.#map.setPaintProperty('relief', 'raster-opacity', isMissing ? 1 : RELIEF_UNDER_STREETS);
    this.#map.setLayoutProperty('towns', 'visibility', isMissing ? 'visible' : 'none');
  }

  #fillTowns(): void {
    const places = this.#scene?.places ?? [];
    this.#fill('towns', places.filter(({ kind, isFormer }) => !isFormer && kind in KIND_ZOOMS).map((place) => dot(toLngLat(place), {
      name: place.name, zoom: KIND_ZOOMS[place.kind], rank: FIRST_NAMES.has(place.name) ? -1 : KINDS.indexOf(place.kind),
    })));
  }

  #fillTracks(): void {
    const { pins, chosen } = this.#scene!;
    this.#fill('tracks', pins.flatMap(({ opportunity }): Feature<MultiLineString>[] => {
      const lines = this.#trackOf(opportunity);
      if (!lines) return [];
      const isChosen = chosen.ids.has(opportunity.id);
      return [{ type: 'Feature', properties: { isChosen }, geometry: { type: 'MultiLineString', coordinates: lines } }];
    }));
  }

  #drawArea(): void {
    const { area, chosen } = this.#scene!;
    for (const mark of this.#areaMarks) mark.remove();
    this.#areaMarks = [];
    if (area) this.#areaMarks.push(this.#put(toLngLat(area), span('center')));
    if (chosen.point) this.#areaMarks.push(this.#put(toLngLat(chosen.point), span('point')));
  }

  #drawMarks(): void {
    if (!this.#scene) return;
    const { pins, area, chosen } = this.#scene;
    for (const mark of this.#marks) mark.remove();
    this.#marks = [];
    const zoom = this.#map.getZoom();
    const isInView = this.#inView(zoom);
    const rooms: Feature[] = area ? [room(toLngLat(area), 14)] : [];
    const names: Feature[] = [];
    for (const [rank, group] of this.#groupPins(pins, zoom).entries()) {
      if (!isInView(group)) continue;
      const count = group.items.length;
      const ids = group.items.map((pin) => pin.opportunity.id);
      const isChosen = ids.some((id) => chosen.ids.has(id));
      const pin = span(['pin', group.items.some((one) => one.isDated) && 'dated', count > 1 && 'many', group.items.every((one) => one.isLater) && 'later', isChosen && 'chosen']);
      if (count > 1) pin.textContent = String(count);
      else pin.append(sign(group.items[0]!.opportunity.type));
      const { name: best, place } = group.items[0]!.opportunity;
      const at = toLngLat(place);
      this.#marks.push(this.#put(at, this.#button(pin, count === 1 ? best : `${count} idées, dont ${best}`, ids), isChosen ? 2 : 1));
      rooms.push(room(at, count === 1 ? 13 : count < 100 ? 24 : 30));
      if (count === 1 && zoom >= NAME_ZOOM && !this.#isTilted) names.push(dot(at, { name: best, rank }));
    }
    this.#fill('room', rooms);
    this.#fill('names', names);
  }

  /** Flat, the groups stay the same wherever the map moves. Tilted, what is far is closer together. */
  #groupPins(pins: Pin[], zoom: number): Group<Pin>[] {
    if (this.#map.getPitch() > TURNED) {
      const bounds = this.#map.getBounds();
      const items = pins.flatMap((pin) => {
        const at = toLngLat(pin.opportunity.place);
        return !this.#timed.has(pin.opportunity.id) && bounds.contains(at) ? [{ item: pin, at: this.#map.project(at) }] : [];
      });
      return groupClose(items, GAP);
    }
    if (this.#groups?.zoom !== zoom) {
      this.#groups = { zoom, groups: groupClose(pins.map((pin) => ({ item: pin, at: pixel(toLngLat(pin.opportunity.place), zoom) })), GAP) };
    }
    return this.#groups.groups;
  }

  /** Whether a group can be seen. */
  #inView(zoom: number): (at: { x: number; y: number }) => boolean {
    if (this.#map.getPitch() > TURNED) {
      const { clientWidth, clientHeight } = this.#map.getContainer();
      return ({ x, y }) => x > 0 && x < clientWidth && y > 0 && y < clientHeight;
    }
    const bounds = this.#map.getBounds();
    const [min, max] = [pixel(bounds.getNorthWest(), zoom), pixel(bounds.getSouthEast(), zoom)];
    return ({ x, y }) => x > min.x && x < max.x && y > min.y && y < max.y;
  }

  #button(pin: HTMLElement, label: string, ids: string[]): HTMLElement {
    const button = document.createElement('button');
    button.className = 'touch';
    button.setAttribute('aria-label', label);
    button.append(pin);
    let down = { x: 0, y: 0 };
    button.addEventListener('pointerdown', ({ clientX, clientY }) => {
      down = { x: clientX, y: clientY };
    });
    // The map would take it for a touch beside the points.
    for (const name of ['click', 'dblclick'] as const) button.addEventListener(name, (event) => event.stopPropagation());
    button.addEventListener('click', ({ detail, clientX, clientY }) => {
      const isKey = detail === 0;
      if (!isKey && Math.hypot(clientX - down.x, clientY - down.y) > STILL) return;
      const { left, top } = this.#map.getContainer().getBoundingClientRect();
      // The time stands in front of the ground.
      const timed = isKey ? null : this.#time.at({ x: clientX - left, y: clientY - top });
      this.#listener.onPins(timed ?? ids, isKey, timed && this.#time.timeOf(timed));
    });
    return button;
  }

  /** Puts an element of the page at a position, above those of a lower rank. */
  #put(at: LngLat, inside: HTMLElement, rank = 0): Marker {
    const element = document.createElement('div');
    element.className = 'mark';
    element.style.zIndex = String(rank);
    element.append(inside);
    return new Marker({ element }).setLngLat(at).addTo(this.#map);
  }
}

function span(names: string | (string | false)[]): HTMLElement {
  const one = document.createElement('span');
  one.className = [names].flat().filter(Boolean).join(' ');
  return one;
}

/** The sign of a type, as in the legend. */
function sign(type: OpportunityType): SVGElement {
  const { shape, color } = LOOKS[type];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', color);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', outline(shape, 10, 10, 6));
  svg.append(path);
  return svg;
}

const dot = ({ lng, lat }: LngLat, properties: Record<string, unknown>): Feature<GeoPoint> =>
  ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lng, lat] } });
/** `size` in pixels. */
const room = (at: LngLat, size: number) => dot(at, { size: size / ROOM });

const KM_PER_DEGREE = 111.32;

/** The square around a point, `km` away on each side. */
function around(point: Point, km: number): LngLatBounds {
  const { lng, lat } = toLngLat(point);
  const north = km / KM_PER_DEGREE;
  const east = north / Math.cos((lat * Math.PI) / 180);
  return new LngLatBounds([lng - east, lat - north], [lng + east, lat + north]);
}
