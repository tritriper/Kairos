import type { ReadContext } from './source.ts';

/** The most that the layers we read give in one answer. */
const PAGE_SIZE = 1000;

/** Yields every feature of an ArcGIS layer as GeoJSON, with positions in latitude and longitude. */
export async function* readLayer<T>(layer: string, { fetch, limit }: Pick<ReadContext, 'fetch' | 'limit'>): AsyncGenerator<T> {
  const size = limit ?? PAGE_SIZE;
  for (let offset = 0; ; offset += size) {
    const query = new URLSearchParams({
      where: '1=1',
      outFields: '*',
      outSR: '4326',
      orderByFields: 'OBJECTID',
      resultOffset: String(offset),
      resultRecordCount: String(size),
      f: 'geojson',
    });
    const page = await (await fetch(`${layer}/query?${query}`)).json();
    // ArcGIS answers 200 with an `error` object when the query fails.
    if (!Array.isArray(page.features)) throw new Error(page.error?.message ?? 'Réponse sans éléments.');
    yield* page.features;
    if (page.features.length < size) return;
  }
}
