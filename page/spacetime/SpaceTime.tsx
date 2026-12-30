import './spacetime.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { PlaceName } from '../../shared/place-name.ts';
import { kept } from '../data.tsx';
import { RADIUSES, type View } from '../explore/address.ts';
import { dayOf, daysBetween, daysOf, type Range } from '../explore/days.ts';
import type { Idea } from '../explore/ideas.ts';
import type { InterestKey } from '../explore/families.ts';
import type { Interests } from '../explore/interests.ts';
import { select, type Area, type Point, type Selection } from '../explore/select.ts';
import { dayText } from '../explore/texts.ts';
import { IconButton } from '../Icon.tsx';
import { areaKey, choose, chosenStore } from '../map/map-store.ts';
import { Sheet } from '../map/Sheet.tsx';
import { shownOnMap } from '../map/shown.ts';
import { useIsMaintainer } from '../person.ts';
import { daysAround, happenings, MAX_SHOWN, movedTo, weekFrom } from './days.ts';
import type { Scene } from './scene.ts';
import { Stage, type Listener } from './stage.ts';
import { Strip } from './Strip.tsx';

const NO_PLACES: PlaceName[] = [];

interface Props {
  kind: Scene['kind'];
  all: Idea[];
  selection: Selection;
  view: View;
  center: Point | null;
  now: string;
  range: Range;
  interests: Interests;
  liked: Set<InterestKey>;
  onChange: (part: Partial<View>, options?: { replace: boolean }) => void;
}

/** The same opportunities as the list, by day and by distance (Horizon), or on a model of the country (Relief). */
export function SpaceTime({ kind, all, selection, view, center, now, range, interests, liked, onChange }: Props) {
  const chosen = chosenStore.use();
  const { items: models, failure } = kept.model.use();
  const runsSources = useIsMaintainer();
  const [isAway, setIsAway] = useState(false);
  const [isBroken, setIsBroken] = useState(false);
  const today = dayOf(now);
  const { radius } = view;
  const area = useMemo((): Area => center && { lat: center.lat, lon: center.lon, radius }, [center, radius]);
  const key = areaKey(view, center);
  const first = dayOf(range.start);

  const wide = useMemo(() => daysAround(range, today), [range, today]);
  const events = useMemo(() => {
    const some = all.filter(({ time }) => time.kind === 'dated' || time.kind === 'recurring');
    const around = select(some, { area, range: wide, interests, liked, isToday: false });
    return happenings(selection.dated, around.dated, range, wide);
  }, [all, area, wide, interests, liked, selection, range]);
  const days = useMemo(() => daysOf(wide), [wide]);
  const counts = useMemo(() => {
    const found = days.map(() => 0);
    for (const { from, to } of events) {
      for (let index = daysBetween(days[0]!, from); index <= daysBetween(days[0]!, to); index += 1) found[index]! += 1;
    }
    return found;
  }, [days, events]);

  const asked = daysOf(range);
  const model = models?.[0] ?? null;
  const scene = useMemo((): Scene => ({
    kind, happenings: events, area, model,
    areaKey: key,
    days: daysOf(range).slice(0, MAX_SHOWN),
    firstDay: days[0]!,
    lastDay: days.at(-1)!,
    always: [
      ...[...selection.always, ...selection.sleep].map((found) => ({ found, isLater: false })),
      ...selection.tomorrow.map((found) => ({ found, isLater: true })),
    ],
    chosen: new Set(chosen.ids),
  }), [kind, events, area, key, model, range, days, selection, chosen.ids]);

  const goTo = (day: string) => onChange({ moment: movedTo(day, view.moment, now) }, { replace: true });
  const listener: Listener = {
    onTouch(touch) {
      if (touch && 'day' in touch) onChange({ display: 'relief', moment: movedTo(touch.day, view.moment, now) });
      else choose(touch ?? {});
    },
    onDay: goTo,
    onRadius(step) {
      const next = step > 0 ? RADIUSES.find((km) => km > radius) : RADIUSES.findLast((km) => km < radius);
      if (area && next) onChange({ radius: next }, { replace: true });
    },
    onAway: setIsAway,
    onFailure: () => setIsBroken(true),
  };
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });

  const below = useRef<HTMLCanvasElement>(null);
  const above = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(null);
  useEffect(() => {
    const one = new Stage(below.current!, above.current!, {
      onTouch: (touch) => latest.current.onTouch(touch),
      onDay: (day) => latest.current.onDay(day),
      onRadius: (step) => latest.current.onRadius(step),
      onAway: (away) => latest.current.onAway(away),
      onFailure: () => latest.current.onFailure(),
    });
    stage.current = one;
    return () => one.remove();
  }, []);
  useEffect(() => stage.current!.show(scene), [scene]);

  const places = kept.places.use().items ?? NO_PLACES;
  const shown = useMemo(() => shownOnMap(selection, undefined, { center: area, range, now }), [selection, area, range, now]);
  const isHorizon = kind === 'horizon';
  return (
    <>
      <p className="hint legend">
        {asked.length > MAX_SHOWN && `Les ${MAX_SHOWN} premiers jours. `}
        {isHorizon ? `${area ? 'Plus haut : plus loin' : 'Plus haut : plus au nord'}. Contour vide : toujours là.`
          : `Le chiffre est le jour, plein pour ${dayText(first)}`}
        {isHorizon && asked.length === 1 && (
          <button className="link" onClick={() => onChange({ moment: weekFrom(range, now) })}>Voir 7 jours</button>
        )}
      </p>
      {!isHorizon && !model && (
        <p className="notice">
          {models === null ? failure ? 'La maquette n’est pas arrivée jusqu’ici.' : 'La maquette arrive…' : 'Pas encore de maquette.'}
          {models && runsSources && <Link className="link" to="/sources">Importer la carte</Link>}
        </p>
      )}
      {!isHorizon && isBroken && <p className="notice">La maquette ne s’affiche pas sur ce téléphone. Les repères restent justes.</p>}
      <section className="stage" aria-label={isHorizon ? 'Horizon' : 'Relief'}>
        <div>
          <canvas ref={below} className="below" hidden={isHorizon} />
          <canvas ref={above} role="img" aria-label="Les mêmes idées que dans la liste, par jour et par distance." />
          {!isHorizon && isAway && <IconButton icon="recenter" label="Recentrer" className="boxed" onClick={() => stage.current!.goHome()} />}
        </div>
        <Sheet
          chosen={{ ...chosen, point: null }} shown={shown} center={area} now={now} range={range} places={places}
          onSpot={(spot) => onChange({ spot, panel: null })}
          onClose={() => choose({})}
        />
      </section>
      <Strip days={days} counts={counts} first={first} shown={asked.length} onDay={goTo} />
    </>
  );
}
