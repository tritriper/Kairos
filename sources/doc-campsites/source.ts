import { defineSource, plainText } from '../source.ts';

/** A feature of the DOC_Campsites layer: only what we use. */
export interface Campsite {
  geometry: { coordinates: [number, number] } | null;
  properties: {
    assetId: number;
    name: string;
    place: string | null;
    region: string | null;
    introduction: string | null;
    campsiteCategory: string | null;
    numberOfPoweredSites: number | null;
    numberOfUnpoweredSites: number | null;
    bookable: string | null;
    free: string | null;
    facilities: string | null;
    access: string | null;
    dogsAllowed: string | null;
    staticLink: string;
  };
}

const LAYER = 'https://services1.arcgis.com/3JjYDyG3oajxU6HO/ArcGIS/rest/services/DOC_Campsites/FeatureServer/0/query';
const PAGE_SIZE = 1000;

export default defineSource<Campsite>({
  id: 'doc-campsites',
  name: 'Department of Conservation',
  site: 'https://www.doc.govt.nz',
  gives: 'Les campings du DOC, dans les parcs et les réserves de tout le pays.',
  status: 'automatic',
  terms: [
    {
      quote: 'This work is licensed under Creative Commons Licensing.',
      url: 'https://www.doc.govt.nz/our-work/maps-and-data/terms-and-conditions/',
    },
    {
      quote:
        'All maps or reports that are derived from the data or information must acknowledge the Crown copyright.',
      url: 'https://www.doc.govt.nz/our-work/maps-and-data/terms-and-conditions/',
    },
  ],
  everyHours: 24 * 7,
  validDays: 30,

  async *read({ fetch, limit }) {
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
      const response = await fetch(`${LAYER}?${query}`);
      const page = await response.json();
      // ArcGIS answers 200 with an `error` object when the query fails.
      if (!Array.isArray(page.features)) throw new Error(page.error?.message ?? 'Réponse sans campings.');
      yield* page.features;
      if (page.features.length < size) return;
    }
  },

  map({ geometry, properties: p }) {
    const details: Record<string, string | number | boolean> = {};
    const add = (label: string, value: string | number | null) => {
      if (value) details[label] = value;
    };
    add('Catégorie', p.campsiteCategory);
    add('Emplacements sans électricité', p.numberOfUnpoweredSites);
    add('Emplacements avec électricité', p.numberOfPoweredSites);
    add('Accès', p.access);
    add('Équipements', plainText(p.facilities));
    add('Chiens', plainText(p.dogsAllowed));
    if (p.bookable) details['Réservable'] = p.bookable === 'Yes';

    const [lon = NaN, lat = NaN] = geometry?.coordinates ?? [];
    const isVanAccessible = /campervan|caravan/i.test(p.access ?? '');
    return {
      key: String(p.assetId),
      type: 'sleep',
      tags: isVanAccessible ? ['campsite', 'van-site'] : ['campsite'],
      name: p.name,
      summary: plainText(p.introduction),
      place: { name: p.place ?? p.region ?? p.name, lat, lon, exact: true },
      time: { kind: 'always' },
      price: p.free === 'Yes' ? { kind: 'free' } : { kind: 'unknown' },
      details,
      url: p.staticLink,
    };
  },
});
