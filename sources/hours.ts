/** `HH:MM`, New Zealand wall-clock. */
export interface Hours {
  from: string;
  to: string | null;
}

/** One date of an event, as an opportunity holds it. */
export type Slot = { start: string; end: string | null };

const DAY_MS = 86_400_000;
const HOUR = String.raw`(\d{1,2})(?:[.:](\d\d))?\s?([ap]m)`;
const HOURS = new RegExp(
  String.raw`^(?:from:?|starting:?|daily)?\s*${HOUR}(?:\s*(?:-|–|to)\s*${HOUR}|\s*(?:-|–|to|till|until)\s*late)?(?:\s+(?:daily|nightly|each \w+day))?$`,
  'i',
);

/** Reads a text that gives hours and nothing else; null for any other, which might say more. */
export function hoursInText(text: string | null): Hours | null {
  const found = HOURS.exec(text ?? '');
  if (!found) return null;
  const from = clock(found[1]!, found[2], found[3]!);
  const to = found[4] ? clock(found[4], found[5], found[6]!) : null;
  return { from, to };
}

/** A day with its hours, when they are known. An end before the start is on the next day. */
export function slotOn(day: string, hours: Hours | null): Slot {
  if (!hours) return { start: day, end: day };
  const { from, to } = hours;
  const lastDay = to && to < from ? new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10) : day;
  return { start: `${day}T${from}`, end: to && `${lastDay}T${to}` };
}

function clock(hour: string, minute = '00', half: string): string {
  const hours = (Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  return `${String(hours).padStart(2, '0')}:${minute}`;
}
