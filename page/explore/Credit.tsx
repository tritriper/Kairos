import { useMemo } from 'react';
import { isFrom, type Idea } from './ideas.ts';

/** The words that Eventfinda asks for, on every page that shows its events. Nothing without them. */
export function Credit({ ideas }: { ideas: Idea[] }) {
  const isNeeded = useMemo(() => ideas.some((idea) => isFrom(idea, 'eventfinda')), [ideas]);
  return isNeeded && (
    <p className="credit"><a href="https://www.eventfinda.co.nz" target="_blank" rel="noreferrer">Powered by Eventfinda</a></p>
  );
}
