/** The only time zone Kairos shows. */
export const NZ_ZONE = 'Pacific/Auckland';

const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: NZ_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Turns an instant into New Zealand wall-clock time, `YYYY-MM-DDTHH:MM`. */
export function toNzLocal(instant: Date | number | string): string {
  // A string without an offset would silently be read in the server's own time zone.
  if (typeof instant === 'string' && !/(Z|[+-]\d\d:?\d\d)$/.test(instant)) {
    throw new Error(`Not an instant, the offset is missing: ${instant}`);
  }
  const parts = Object.fromEntries(format.formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
