import { useEffect, useRef } from 'react';
import { Credit } from '../explore/Credit.tsx';
import type { Idea } from '../explore/ideas.ts';
import { IconButton } from '../Icon.tsx';
import { createStore } from '../store.ts';

/** As the guidelines of OpenStreetMap allow: seen for this long, or until the map is touched. */
const SEEN_MS = 5000;

/** What was closed, to show what was never seen yet, such as the streets that arrive later. `asked`: opened by hand. */
const closedStore = createStore<'relief' | 'streets' | 'asked' | null>(null);

/** Who the map comes from: written at first, then behind an « i ». The words of Eventfinda stay, as it asks. */
export function Credits({ hasStreets, ideas }: { hasStreets: boolean; ideas: Idea[] }) {
  const box = useRef<HTMLDivElement>(null);
  const closed = closedStore.use();
  const all = hasStreets ? 'streets' : 'relief';
  const isOpen = closed === 'asked' || closed === null || (closed === 'relief' && hasStreets);
  useEffect(() => {
    if (!isOpen) return;
    const close = () => closedStore.set(all);
    const onTouch = ({ target }: Event) => {
      if (!box.current!.contains(target as Node)) close();
    };
    const timer = closed === 'asked' ? undefined : setTimeout(close, SEEN_MS);
    document.addEventListener('pointerdown', onTouch, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onTouch, true);
    };
  }, [all, closed, isOpen]);
  return (
    <div className="credits" ref={box}>
      <IconButton icon="info" label="D’où vient la carte" aria-expanded={isOpen} onClick={() => closedStore.set(isOpen ? all : 'asked')} />
      <div>
        {isOpen && (
          <p>
            {hasStreets && <><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>, </>}
            relief LINZ, tracés DOC
          </p>
        )}
        <Credit ideas={ideas} />
      </div>
    </div>
  );
}
