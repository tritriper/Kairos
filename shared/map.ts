/** One image of the relief: its address « zoom/x/y » in the usual web map grid, and a WebP image in base64. */
export type Tile = [address: string, image: string];

export interface Track {
  /** Identifier of the opportunity it belongs to. */
  id: string;
  /** One or several lines, each an encoded polyline of latitude, longitude (5 decimals) and altitude (metres). */
  lines: string[];
}

/**
 * The country as a small folded model, under the map seen from afar. One unit is 10 km, from the origin of `toModel` in
 * `page/spacetime/model.ts`; heights are exaggerated.
 */
export interface Model {
  /** x (east), y (north), z (up), one after the other. The first ones follow the coasts. */
  vertices: number[];
  /** Three vertices, then the kind of ground: 0 lake, 1 plain, 2 rainforest, 3 hill, 4 tussock, 5 rock, 6 snow. */
  faces: number[];
  /** First vertex of each coast, and the one after its last. */
  coasts: [from: number, to: number][];
  /** Shallow water, from the coast outwards: outlines as x, y, one after the other. */
  shelves: number[][][];
}

/** What the server has for the map. Null dates: nothing imported yet. */
export interface MapSummary {
  importedAt: string | null;
  tiles: number;
  tracks: number;
  hasModel: boolean;
}
