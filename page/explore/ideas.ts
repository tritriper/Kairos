import type { Opportunity } from '../../shared/opportunity.ts';
import type { Tag } from '../../shared/vocabulary.ts';
import { WALK_LENGTHS, walkLength } from '../../shared/walk-length.ts';
import { hasHour } from './days.ts';
import { compare, linkOf, timeConflict, trace, type Trace } from './duplicates.ts';
import { sameMuseums } from './museums.ts';

/** What the screens show: an opportunity, once, whatever the number of sites that announce it. */
export type Idea = Opportunity & {
  /** The same event as other sources give it. */
  others?: Opportunity[];
  /** Identifiers of the ideas that may be the same event. */
  maybe?: string[];
};

/** What stays where it is, whatever the day: never compared by its dates. */
const FIXED = new Set<Opportunity['type']>(['walk', 'museum']);
const isFixed = ({ type }: Opportunity) => FIXED.has(type);
/** Details that only make sense together: they come from one source. */
const DISTANCE = ['Distance (km)', 'Distance annoncée'];
const DURATION = ['Durée annoncée', 'À savoir sur la durée'];

/** The identifiers under which an idea may have been kept. */
export const idsOf = (idea: Pick<Idea, 'id' | 'others'>) => [idea.id, ...(idea.others ?? []).map((other) => other.id)];

/** Whether a source gives this idea, alone or with others. */
export const isFrom = (idea: Idea, sourceId: string) => [idea, ...(idea.others ?? [])].some((o) => o.source.id === sourceId);

/** Every page to read about an idea: where each source talks of it, then the official ones, each once. */
export function linksOf(idea: Idea) {
  const all = [idea, ...(idea.others ?? [])];
  const seen = new Set<string>();
  const sources = all.map((o) => ({ ...o.source, conflict: timeConflict(idea, o) })).filter(({ url, conflict }) => {
    const isKnown = seen.has(linkOf(url));
    seen.add(linkOf(url));
    // Two readings of one page: the second one only when it says something else.
    return !isKnown || conflict !== null;
  });
  const official = all.flatMap(({ officialUrl }) => {
    if (!officialUrl || seen.has(linkOf(officialUrl))) return [];
    seen.add(linkOf(officialUrl));
    return [officialUrl];
  });
  return { sources, official };
}

/** Ideas by the identifier of any of their sources: the one that speaks may change from one fetch to the next. */
export const byAnyId = (all: Idea[]) => new Map(all.flatMap((idea) => idsOf(idea).map((id) => [id, idea])));

/** A public holiday repeated for each town, in files imported before `holidays.ts`: about the day, not something to do. */
const isHoliday = ({ type, name }: Opportunity) => type === 'service' && name.startsWith('Férié : ');

/** Puts together what several sources say of the same event. The rest is given back as it is, in the same order. */
export function toIdeas(given: Opportunity[]): Idea[] {
  const all = given.filter((o) => !isHoliday(o));
  const traces = all.flatMap((o) => (isFixed(o) ? [] : (trace(o) ?? [])));
  const traceOf = new Map(traces.map((one) => [one.opportunity.id, one]));
  const isOwnLink = ownLinks(traces);
  const groups = new Map(all.map((o) => [o.id, [o]]));
  const fixed = Map.groupBy(all.filter(isFixed), ({ type }) => type);
  for (const group of [...samePages(fixed.get('walk') ?? []), ...sameMuseums(fixed.get('museum') ?? [])]) {
    for (const o of group) groups.set(o.id, group);
  }
  const doubts: [string, string][] = [];
  for (const [a, b, verdict] of pairs(traces, isOwnLink)) {
    const [groupA, groupB] = [groups.get(a)!, groups.get(b)!];
    if (groupA === groupB) continue;
    // A vague sheet may look like two events that are not the same, such as a matinee and an evening.
    const isClear = groupA.every((o) => groupB.every((other) => compare(traceOf.get(o.id)!, traceOf.get(other.id)!, isOwnLink) !== 'different'));
    if (verdict === 'maybe' || !isClear) {
      doubts.push([a, b]);
      continue;
    }
    const together = [...groupA, ...groupB];
    for (const o of together) groups.set(o.id, together);
  }

  const ideas = new Map([...new Set(groups.values())].map((group) => [group, combine(group)]));
  const maybe = new Map<string, Set<string>>();
  for (const [a, b] of doubts) {
    const [idA, idB] = [ideas.get(groups.get(a)!)!.id, ideas.get(groups.get(b)!)!.id];
    if (idA === idB) continue;
    for (const [one, other] of [[idA, idB], [idB, idA]] as const) maybe.set(one, (maybe.get(one) ?? new Set()).add(other));
  }
  return [...ideas.values()].map((idea) => (maybe.has(idea.id) ? { ...idea, maybe: [...maybe.get(idea.id)!] } : idea));
}

/** A walk is the same when it has the same page, whatever its name and position. */
function samePages(all: Opportunity[]): Opportunity[][] {
  const byPage = Map.groupBy(all, (o) => linkOf(o.source.url));
  // Twice in one source: the page speaks of several things.
  return [...byPage.values()].filter((group) => group.length > 1 && new Set(group.map((o) => o.source.id)).size === group.length);
}

/** The sure ones first, so that a doubt never takes the place of a certainty. */
function pairs(traces: Trace[], isOwnLink: (link: string) => boolean): [string, string, 'same' | 'maybe'][] {
  // One national source has thousands of events, never compared with each other.
  const bySource = [...Map.groupBy(traces.map((one, rank) => ({ one, rank })), ({ one }) => one.opportunity.source.id).values()];
  const found: { a: number; b: number; verdict: 'same' | 'maybe' }[] = [];
  for (const [index, group] of bySource.entries()) {
    const others = bySource.slice(index + 1).flat();
    for (const x of group) {
      for (const y of others) {
        // In the order of the list: the verdict may depend on which one comes first.
        const [a, b] = x.rank < y.rank ? [x, y] : [y, x];
        const verdict = compare(a.one, b.one, isOwnLink);
        if (verdict !== 'different') found.push({ a: a.rank, b: b.rank, verdict });
      }
    }
  }
  const idAt = (rank: number) => traces[rank]!.opportunity.id;
  return found
    .toSorted((x, y) => Number(x.verdict === 'maybe') - Number(y.verdict === 'maybe') || x.a - y.a || x.b - y.b)
    .map(({ a, b, verdict }) => [idAt(a), idAt(b), verdict]);
}

/** A link that one source gives to several events is the page of a venue or an organiser. */
function ownLinks(traces: Trace[]): (link: string) => boolean {
  const users = new Map<string, string>();
  const common = new Set<string>();
  for (const { opportunity: { id, source }, links } of traces) {
    for (const link of new Set(links)) {
      const key = `${source.id} ${link}`;
      if (users.has(key) && users.get(key) !== id) common.add(link);
      users.set(key, id);
    }
  }
  return (link) => !common.has(link);
}

/** What the first source that knows it says. */
const known = <T>(from: Opportunity[], read: (o: Opportunity) => T | null) => from.map(read).find((value) => value !== null) ?? null;

/** One sheet from several: the most reliable source speaks, the others fill in what it does not say, except about the time. */
function combine(group: Opportunity[]): Idea {
  if (group.length === 1) return group[0]!;
  if (isFixed(group[0]!)) return combineFixed(group);
  const [first, ...others] = group.toSorted((a, b) => trust(b, group) - trust(a, group) || (a.id < b.id ? -1 : 1));
  const all = [first!, ...others];
  return {
    ...first!,
    tags: [...new Set(all.flatMap((o) => o.tags))],
    // Without an exact position, « Town hall, Oamaru » still says more than « Oamaru ».
    place: (all.find((o) => o.place.exact) ?? all.find((o) => o.place.name.includes(',')) ?? first!).place,
    summary: known(all, (o) => o.summary),
    minutes: known(all, (o) => o.minutes),
    interest: known(all, (o) => o.interest),
    closedUntil: known(all, (o) => o.closedUntil),
    officialUrl: known(all, (o) => o.officialUrl),
    price: (all.find((o) => o.price.kind !== 'unknown') ?? first!).price,
    details: { ...Object.assign({}, ...others.toReversed().map(({ details: { Date: _date, Horaires: _hours, ...rest } }) => rest)), ...first!.details },
    others,
  };
}

const pick = (labels: string[], o: Opportunity) => Object.fromEntries(labels.map((label) => [label, o.details[label]]));

/** An amount says more than « paid ». When one says free and the other paid, better to expect to pay. */
const surestPrice = (prices: Opportunity['price'][]) =>
  prices.find((price) => price.kind === 'paid' && (price.min ?? price.max) !== null)
  ?? prices.find(({ kind }) => kind === 'paid')
  ?? prices.find(({ kind }) => kind === 'free')
  ?? prices[0]!;

/** The length of a walk goes with the duration shown. */
function lengthOf(timed: Opportunity, measured: Opportunity, all: Opportunity[]): Tag[] {
  const own = [timed, ...all].map((o) => o.tags.filter((tag) => WALK_LENGTHS.has(tag))).find((tags) => tags.length > 0) ?? [];
  // Hours on foot do not tell that there is a hut to sleep in.
  if (timed.type !== 'walk' || !timed.minutes || own.includes('multi-day-walk')) return own;
  const km = measured.details['Distance (km)'];
  return [walkLength(typeof km === 'number' ? km : null, timed.minutes)!];
}

/**
 * The last one read speaks: a closure or a new length must not wait for the next import. For what a person
 * rated by hand, their words and their duration stay. See ADR 0020.
 */
function combineFixed(group: Opportunity[]): Idea {
  const [first, ...others] = group.toSorted((a, b) => (a.source.readAt > b.source.readAt ? -1 : 1));
  const all = [first!, ...others];
  const rated = all.filter((o) => o.interest?.basis === 'rated');
  const timed = [...rated, ...all].find((o) => o.minutes !== null) ?? all.find((o) => DURATION.some((label) => label in o.details)) ?? first!;
  const measured = all.find((o) => DISTANCE.some((label) => label in o.details)) ?? first!;
  const details = { ...Object.assign({}, ...all.toReversed().map((o) => o.details)), ...pick(DISTANCE, measured), ...pick(DURATION, timed) };
  const isRecurring = first!.time.kind === 'recurring';
  return {
    ...first!,
    // The usual name of a museum is the short one: « Te Papa ».
    name: first!.type === 'museum' ? all.map((o) => o.name).reduce((a, b) => (b.length < a.length ? b : a)) : first!.name,
    time: (isRecurring && all.find(({ time }) => time.kind === 'recurring' && time.hours !== null) || first!).time,
    tags: [...lengthOf(timed, measured, all), ...new Set(all.flatMap((o) => o.tags.filter((tag) => !WALK_LENGTHS.has(tag))))],
    place: {
      ...(all.find((o) => o.place.exact) ?? first!).place,
      name: (all.find((o) => o.place.name.includes(',')) ?? first!).place.name,
    },
    summary: known([...rated, ...all], (o) => o.summary),
    interest: known([...rated, ...all], (o) => o.interest),
    minutes: timed.minutes,
    closedUntil: known(all, (o) => o.closedUntil),
    officialUrl: known(all, (o) => o.officialUrl),
    price: surestPrice(all.map((o) => o.price)),
    details: Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined)) as Opportunity['details'],
    others,
  };
}

/** A weekly rhythm first, or its other weeks would be lost; then the official site, sure dates, known hours, the exact place. */
function trust(o: Opportunity, group: Opportunity[]): number {
  const isOfficial = group.some((other) => other !== o && other.officialUrl !== null && linkOf(other.officialUrl) === linkOf(o.source.url));
  const { time } = o;
  const hasHours = time.kind === 'dated' ? time.slots.every((slot) => hasHour(slot.start)) : true;
  const flags = [time.kind === 'recurring', isOfficial, o.confirmed, hasHours, o.place.exact, o.summary !== null];
  return flags.reduce((sum, flag) => sum * 2 + Number(flag), 0);
}
