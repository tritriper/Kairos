/** A town, suburb, locality or island of the official list. */
export interface PlaceName {
  name: string;
  /** LINZ feature type: City, Town, Suburb… */
  kind: string;
  /** No longer in use. Good for a search, never to win over a current name. */
  isFormer: boolean;
  /** Councils it belongs to, such as « Tasman District ». */
  districts: string[];
  lat: number;
  lon: number;
}

/** Without case, accents, macrons or punctuation; « Mt » and « St » in full. */
export function simplify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\p{M}'’‘]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^mt /, 'mount ')
    .replace(/^st /, 'saint ');
}
