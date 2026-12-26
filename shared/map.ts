/** One image of the relief: its address « zoom/x/y » in the usual web map grid, and a WebP image in base64. */
export type Tile = [address: string, image: string];

export interface Track {
  /** Identifier of the opportunity it belongs to. */
  id: string;
  /** One or several lines, each an encoded polyline of latitude, longitude (5 decimals) and altitude (metres). */
  lines: string[];
}

/** What the server has for the map. Null dates: nothing imported yet. */
export interface MapSummary {
  importedAt: string | null;
  tiles: number;
  tracks: number;
}
