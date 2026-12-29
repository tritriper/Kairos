/**
 * Whether a page of Kairos comes before this one, from what the router keeps in `history.state`.
 * Not its `location.key`: a redirection changes it, even on the first page.
 */
export function hasPageBefore(state: unknown): boolean {
  const { idx } = (state ?? {}) as { idx?: unknown };
  return typeof idx === 'number' && idx > 0;
}
