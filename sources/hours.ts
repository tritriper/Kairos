/** `HH:MM`, New Zealand wall-clock. */
export interface Hours {
  from: string;
  to: string | null;
}

const HOUR = String.raw`(\d{1,2})(?:[.:](\d\d))?\s?([ap]m)`;
const HOURS = new RegExp(
  String.raw`^(?:from:?|starting:?|daily)?\s*${HOUR}(?:\s*(?:-|–|to)\s*${HOUR})?(?:\s+(?:daily|nightly|each \w+day))?$`,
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

function clock(hour: string, minute = '00', half: string): string {
  const hours = (Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  return `${String(hours).padStart(2, '0')}:${minute}`;
}
