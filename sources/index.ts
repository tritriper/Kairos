import aucklandEvents from './auckland-events/source.ts';
import docCampsites from './doc-campsites/source.ts';
import opportunityFile from './opportunity-file/source.ts';
import rasShows from './ras-shows/source.ts';
import type { Source } from './source.ts';
import southland from './southland/source.ts';

/** Every source, in the order of the *Sources* page. */
export const sources: Source[] = [docCampsites, rasShows, southland, aucklandEvents, opportunityFile];
