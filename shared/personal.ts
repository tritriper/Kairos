/** Something a person keeps, on the phone and on the server. */
export interface Dated {
  /** ISO instant with milliseconds: they compare as text. */
  changedAt: string;
}

/** Takes from the other copy what changed later there. Gives back the same object when there is nothing to take. */
export function merge<T extends Dated>(mine: Record<string, T>, other: Record<string, T>): Record<string, T> {
  const newer = Object.entries(other).filter(([id, entry]) => !mine[id] || entry.changedAt > mine[id].changedAt);
  return newer.length === 0 ? mine : { ...mine, ...Object.fromEntries(newer) };
}

/** When a change happens: always later than the one it replaces, even when the clock went back, or when it was read 1 ms earlier (ADR 0023). */
export function changeAfter(old: Dated | undefined): string {
  return new Date(Math.max(Date.now(), old ? Date.parse(old.changedAt) + 2 : 0)).toISOString();
}

/** Reads a saved instant. A damaged or missing one gives way to any other. */
export const readChangedAt = (saved: unknown) => new Date(Date.parse(String(saved)) || 0).toISOString();
