import type { SourceView } from '../shared/api.ts';

/** What « Tout activer » turns on: whatever can be fetched now, but not a site that must agree first. */
export const toEnable = (sources: SourceView[]) =>
  sources.filter(({ everyHours, enabled, unlocked, askFirst }) => everyHours !== null && !enabled && unlocked && !askFirst);

/** What it leaves to the maintainer, one by one. */
export const leftOut = (sources: SourceView[]) => sources.filter(({ enabled, askFirst }) => !enabled && askFirst);
