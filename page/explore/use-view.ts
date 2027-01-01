import { useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams, type NavigateOptions } from 'react-router';
import { useNow } from '../use-now.ts';
import { changeView, readView, writeView, type Panel, type View } from './address.ts';
import type { Range } from './days.ts';
import { useHere, type Here } from './here.ts';
import { rangeOf } from './moment.ts';
import type { Point } from './select.ts';

interface Current {
  view: View;
  change: (part: Partial<View>, options?: { replace: boolean }) => void;
  /** Opens a panel, or closes the one that is open with null. « Back » closes it too, and never opens it again. */
  open: (panel: Panel | null) => void;
  here: Here;
  /** Null when the position is not known, or for the whole country. */
  center: Point | null;
  now: string;
  range: Range;
}

/** The place and the range of the address, resolved with the position and the time of the phone. */
export function useView(): Current {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => readView(params), [params]);
  const { spot, moment } = view;
  const here = useHere(spot === 'here');
  const spotPoint = spot === 'here' ? here : spot;
  const isOpenedHere = useLocation().state?.isPanel === true;
  const navigate = useNavigate();
  // The address is ahead of the page while it draws: two changes in a row must both count.
  const change = (part: Partial<View>, options?: NavigateOptions) =>
    setParams(writeView(changeView(readView(new URLSearchParams(window.location.search)), part)), { preventScrollReset: true, ...options });
  return {
    view,
    change,
    open(panel) {
      if (panel === null && isOpenedHere) void navigate(-1);
      else if (panel === null) change({ panel }, { replace: true });
      // One panel in place of another is still one step.
      else change({ panel }, { replace: view.panel !== null, state: { isPanel: view.panel === null || isOpenedHere } });
    },
    here,
    center: typeof spotPoint === 'string' ? null : spotPoint,
    now,
    range: useMemo(() => rangeOf(moment, now), [moment, now]),
  };
}
