import type { Notebook } from '../../shared/notebook.ts';
import { TYPES } from '../../shared/vocabulary.ts';
import { addDays, dayOf, lastMinuteOf } from './days.ts';
import type { Idea } from './ideas.ts';
import { mapsUrl } from './links.ts';
import { entryOf, favouritesOf, keptIds } from './notebook.ts';
import { lookUp } from './select.ts';
import { dayText, durationText, hoursText, priceText, slotText, warningTexts } from './texts.ts';

const DATES = 5;

/**
 * The favourites as a table for Google My Maps. CSV and not KML: it is the only kind of file that My Maps can use
 * to update a layer, and « Identifiant » is what tells it which places it already has.
 */
export function favouritesCsv(notebook: Notebook, all: Idea[], now: string): string {
  // The file is kept: what is too long for the rest of today does not matter.
  const tomorrow = addDays(dayOf(now), 1);
  const wholeDay = { start: `${tomorrow}T00:00`, end: `${tomorrow}T23:59` };
  const rows = favouritesOf(notebook, all).map((o) => {
    const { done, note } = entryOf(notebook, o)!;
    const checks = warningTexts(lookUp(o, null, wholeDay, now), { firstDay: dayOf(now), isOneDay: false });
    return {
      Nom: o.name,
      Latitude: o.place.lat,
      Longitude: o.place.lon,
      Type: TYPES[o.type],
      Lieu: o.place.name,
      Quand: whenText(o, now),
      Durée: o.minutes ? durationText(o.minutes) : '',
      Prix: priceText(o.price) ?? '',
      Note: note,
      Fait: done ? 'oui' : 'non',
      'À vérifier': [...checks, ...(o.place.exact ? [] : ['position approximative'])].join(', '),
      Site: o.officialUrl ?? o.source.url,
      Itinéraire: mapsUrl(o),
      // Not `o.id`: the source that speaks may change at each fetch. This one only changes when a source joins or leaves.
      Identifiant: keptIds(notebook, o).toSorted()[0]!,
    };
  });
  return [Object.keys(rows[0] ?? {}), ...rows.map((row) => Object.values(row))]
    .map((cells) => cells.map(cell).join(','))
    .join('\r\n');
}

/** One line per place, whatever the note contains. */
const cell = (value: string | number) => `"${String(value).trim().replace(/\s*\n\s*/g, ' / ').replaceAll('"', '""')}"`;

function whenText({ time }: Idea, now: string): string {
  if (time.kind === 'recurring') return time.hours ? hoursText(time.hours) : '';
  if (time.kind !== 'dated') return '';
  const slots = time.slots.filter((slot) => lastMinuteOf(slot) >= now).toSorted((a, b) => (a.start < b.start ? -1 : 1));
  if (slots.length === 0) return 'terminé';
  const dates = slots.slice(0, DATES).map((slot) => {
    const hours = slotText(slot, dayOf(slot.start));
    return dayText(slot.start, now) + (hours ? `, ${hours}` : '');
  });
  return [...dates, ...(slots.length > DATES ? [`${slots.length - DATES} de plus`] : [])].join(' ; ');
}
