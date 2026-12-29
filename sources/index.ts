import aucklandEvents from './auckland-events/source.ts';
import centralOtago from './central-otago/source.ts';
import docCampsites from './doc-campsites/source.ts';
import docWalks from './doc-walks/source.ts';
import eventfinda from './eventfinda/source.ts';
import farmersMarkets from './farmers-markets/source.ts';
import marlboroughWine from './marlborough-wine/source.ts';
import nzClubs from './nz-clubs/source.ts';
import opportunityFile from './opportunity-file/source.ts';
import osmMuseums from './osm-museums/source.ts';
import rasShows from './ras-shows/source.ts';
import rotorua from './rotorua/source.ts';
import runningLife from './running-life/source.ts';
import type { Source } from './source.ts';
import southland from './southland/source.ts';
import wanaka from './wanaka/source.ts';
import wellingtonEvents from './wellington-events/source.ts';

/** Every source, in the order of the *Sources* page. */
export const sources: Source[] = [
  docCampsites, docWalks, osmMuseums, runningLife, nzClubs, eventfinda, rasShows, farmersMarkets, southland, wanaka, centralOtago,
  marlboroughWine, aucklandEvents, rotorua, wellingtonEvents, opportunityFile,
];
