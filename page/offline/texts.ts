import { toNzLocal } from '../../shared/nz-time.ts';
import type { Opportunity } from '../../shared/opportunity.ts';
import { dayText, hourText } from '../explore/texts.ts';

const OLD_MS = 24 * 3_600_000;

/** « jeu. 11 févr. à 15 h 05 », in New Zealand time, from an instant. */
export function instantText(instant: string, now: string): string {
  const local = toNzLocal(instant);
  return `${dayText(local, now)} à ${hourText(local)}`;
}

/** The three things to know at a glance: « Prêt hors ligne, stockage protégé, données du jeu. 11 févr. à 15 h ». */
export function statusText(
  { isReady, isProtected, checkedAt }: { isReady: boolean; isProtected: boolean | null; checkedAt: string | null },
  now: string,
): string {
  return [
    isReady ? 'Prêt hors ligne' : 'Pas encore prêt hors ligne',
    isProtected !== null && (isProtected ? 'stockage protégé' : 'stockage non protégé'),
    checkedAt && `données du ${instantText(checkedAt, now)}`,
  ].filter(Boolean).join(', ');
}

/** Whether the server has not confirmed the copy for a day. */
export const isOld = (checkedAt: string | null, instant = Date.now()) =>
  checkedAt === null || instant - Date.parse(checkedAt) > OLD_MS;

/** « 316 Mo ». */
export const sizeText = (bytes: number) => `${Math.round(bytes / 1e6).toLocaleString('fr')} Mo`;

/** The day of OpenStreetMap that a version of the streets comes from: it starts with « 20310211 ». */
export const streetsDay = (version: string) => version.replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3');

export interface SiteSummary {
  name: string;
  count: number;
  /** The last time the server read it, as an instant. */
  readAt: string;
  /** Even its freshest item should have been read again since. */
  isExpired: boolean;
}

/** What the copy holds, site by site: what is out of date first, then the biggest. */
export function sites(all: Opportunity[], instant = new Date().toISOString()): SiteSummary[] {
  const bySite = Object.entries(Object.groupBy(all, (o) => o.source.site)) as [string, Opportunity[]][];
  return bySite
    .map(([name, items]) => ({
      name,
      count: items.length,
      readAt: latest(items.map((o) => o.source.readAt)),
      isExpired: latest(items.map((o) => o.source.expiresAt)) < instant,
    }))
    .toSorted((a, b) => Number(b.isExpired) - Number(a.isExpired) || b.count - a.count || a.name.localeCompare(b.name, 'fr'));
}

// `toISOString` on both sides: an offset would break the comparison of texts.
const latest = (instants: string[]) => new Date(Math.max(...instants.map(Date.parse))).toISOString();
