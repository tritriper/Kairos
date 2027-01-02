import './spacetime.css';
import { useEffect, useMemo, useRef } from 'react';
import type { PlaceName } from '../../shared/place-name.ts';
import { kept } from '../data.tsx';
import { RADIUSES, type View } from '../explore/address.ts';
import { dayOf, type Range } from '../explore/days.ts';
import type { InterestKey } from '../explore/families.ts';
import type { Idea } from '../explore/ideas.ts';
import type { Interests } from '../explore/interests.ts';
import type { Area, Point, Selection } from '../explore/select.ts';
import { settled, slidMoment } from '../explore/slider.ts';
import { choose, chosenStore, slidStore } from '../map/map-store.ts';
import { Sheet } from '../map/Sheet.tsx';
import { shownOnMap } from '../map/shown.ts';
import { daysIn } from '../map/timed.ts';
import { MAX_SHOWN, movedTo, weekFrom } from './days.ts';
import type { Scene } from './scene.ts';
import { Stage, type Listener } from './stage.ts';
import { useHappenings } from './use-happenings.ts';

const NO_PLACES: PlaceName[] = [];

interface Props {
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

/** The same opportunities as the list, by day and by distance. */
export function Horizon({ all, selection, view, center, now, range, interests, liked, onChange }: Props) {
  const chosen = chosenStore.use();
  const { radius } = view;
  const area = useMemo((): Area => center && { lat: center.lat, lon: center.lon, radius }, [center, radius]);
  const today = dayOf(now);
  const { events, wide } = useHappenings({ all, selection, area, range, today, interests, liked });

  const period = useMemo(() => daysIn(range, today), [range, today]);
  const count = period.to - period.from;
  const scene = useMemo((): Scene => ({
    happenings: events, area, today,
    span: { from: period.from, to: Math.min(period.to, period.from + MAX_SHOWN) },
    limits: { first: daysIn(wide, today).from, last: daysIn(wide, today).to },
    always: [
      ...[...selection.always, ...selection.sleep].map((found) => ({ found, isLater: false })),
      ...selection.tomorrow.map((found) => ({ found, isLater: true })),
    ],
    chosen: new Set(chosen.ids),
  }), [events, area, today, period, wide, selection, chosen.ids]);

  const listener: Listener = {
    onTouch(touch) {
      if (touch && 'day' in touch) onChange({ display: 'map', onlyFavourites: false, moment: movedTo(touch.day, view.moment, now) });
      else choose(touch ?? {});
    },
    onSpan(shown, isDone) {
      const { from, to } = settled(shown, 'days');
      // A period longer than what is shown keeps its length, unless the fingers change it.
      const next = { from, to: to - from === scene.span.to - scene.span.from ? from + count : to };
      const isSame = next.from === period.from && next.to === period.to;
      const old = slidStore.get();
      if (isSame) slidStore.set(null);
      else if (next.from !== old?.from || next.to !== old.to) slidStore.set(next);
      if (isDone && !isSame) onChange({ moment: slidMoment(next, period, view.moment, now) }, { replace: true });
    },
    onRadius(step) {
      const next = step > 0 ? RADIUSES.find((km) => km > radius) : RADIUSES.findLast((km) => km < radius);
      if (area && next) onChange({ radius: next }, { replace: true });
    },
  };
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });

  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(null);
  useEffect(() => {
    const one = new Stage(canvas.current!, {
      onTouch: (touch) => latest.current.onTouch(touch),
      onSpan: (span, isDone) => latest.current.onSpan(span, isDone),
      onRadius: (step) => latest.current.onRadius(step),
    });
    stage.current = one;
    return () => one.remove();
  }, []);
  useEffect(() => stage.current!.show(scene), [scene]);
  // The address has caught up with the fingers, or other dates were chosen.
  const known = useRef(period);
  useEffect(() => {
    if (known.current.from === period.from && known.current.to === period.to) return;
    known.current = period;
    slidStore.set(null);
  }, [period]);
  useEffect(() => () => slidStore.set(null), []);

  const places = kept.places.use().items ?? NO_PLACES;
  const shown = useMemo(() => shownOnMap(selection, [], { center: area, range, now }), [selection, area, range, now]);
  return (
    <>
      <p className="hint legend">
        {count > MAX_SHOWN && `Les ${MAX_SHOWN} premiers jours. `}
        {area ? 'Plus haut : plus loin' : 'Plus haut : plus au nord'}. Contour vide : toujours là.
        {count === 1 && <button className="link" onClick={() => onChange({ moment: weekFrom(range, now) })}>Voir 7 jours</button>}
      </p>
      <section className="stage" aria-label="Horizon">
        <div><canvas ref={canvas} role="img" aria-label="Les mêmes idées que dans la liste, par jour et par distance." /></div>
        <Sheet
          chosen={{ ...chosen, point: null }} shown={shown} center={area} now={now} range={range} places={places}
          onSpot={(spot) => onChange({ spot, panel: null })}
          onClose={() => choose({})}
        />
      </section>
    </>
  );
}
