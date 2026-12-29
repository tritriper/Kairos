import type { Opportunity } from '../../shared/opportunity.ts';

/** An invented opportunity, for tests. The part of the identifier before « : » is its source. */
export function opportunity(id: string, part: Partial<Opportunity> = {}): Opportunity {
  const source = id.includes(':') ? id.split(':')[0]! : 'example';
  return {
    id, type: 'event', tags: [], name: id, summary: null, time: { kind: 'always' }, confirmed: true,
    place: { name: 'Taupō', lat: -38.69, lon: 176.07, exact: true, island: 'north' },
    closedUntil: null, minutes: null, price: { kind: 'unknown' }, interest: null, details: {}, officialUrl: null,
    source: {
      id: source, site: source, url: `https://${source}.example/${encodeURIComponent(id)}`,
      readAt: '2030-01-01T00:00:00Z', expiresAt: '2030-12-31T00:00:00Z',
    },
    ...part,
  };
}
