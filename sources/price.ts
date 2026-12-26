import type { Draft } from '../shared/opportunity.ts';

/**
 * Price read in the words of an organiser. The amounts win over `isMarkedFree`, a box that some tick for a paid
 * event. In a sentence, « free » may be for children only: it counts when it is alone.
 */
export function priceInText(text: string | null, isMarkedFree = false): NonNullable<Draft['price']> {
  const amounts = [...(text ?? '').matchAll(/\$\s?([\d,]+(?:\.\d+)?)(?:[-–]([\d,]+(?:\.\d+)?))?/g)]
    .map(([, from, to]) => [from, to].map((amount) => Number(amount?.replaceAll(',', '') ?? 0)))
    // « $50-2 adults » is no range.
    .flatMap(([from = 0, to = 0]) => (to > from ? [from, to] : [from]))
    .filter((amount) => amount > 0);
  if (amounts.length > 0) {
    // « $200+ » gives no maximum, « $30+bf » only adds a booking fee.
    const isOpen = /\$\s?[\d,.]+\+(?!\s?\w)/.test(text ?? '');
    return { kind: 'paid', min: Math.min(...amounts), max: isOpen ? null : Math.max(...amounts) };
  }
  const isFree = isMarkedFree || /^(free|complimentary)( entry| admission)?$/i.test(text ?? '');
  return { kind: isFree ? 'free' : 'unknown' };
}
