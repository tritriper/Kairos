import type { OpportunityType } from '../../shared/vocabulary.ts';
import { LOOKS, outline } from './look.ts';

/** The mark of a type, as drawn in the space-time views. */
export function TypeIcon({ type }: { type: OpportunityType }) {
  const { shape, color } = LOOKS[type];
  return (
    <svg className={`type-icon ${color}`} viewBox="0 0 14 14" aria-hidden="true"><path d={outline(shape, 7, 7, 5)} /></svg>
  );
}
