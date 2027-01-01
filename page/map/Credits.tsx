import { useEffect, useRef } from 'react';
import { Credit } from '../explore/Credit.tsx';
import type { Idea } from '../explore/ideas.ts';
import { IconButton } from '../Icon.tsx';
import { areCreditsOpen, creditsStore } from './map-store.ts';

/** As the guidelines of OpenStreetMap allow: seen for this long, or until the map is touched. */
const SEEN_MS = 5000;

/** Who the map comes from: written at first, then behind an « i ». The words of Eventfinda stay, as it asks. */
export function Credits({ hasStreets, ideas }: { hasStreets: boolean; ideas: Idea[] }) {
  const box = useRef<HTMLDivElement>(null);
  const closed = creditsStore.use();
  const all = hasStreets ? 'streets' : 'relief';
  const isOpen = areCreditsOpen(closed, hasStreets);
  useEffect(() => {
    if (!isOpen) return;
    const close = () => creditsStore.set(all);
    const onTouch = ({ target }: Event) => {
      if (!box.current!.contains(target as Node)) close();
    };
    const timer = closed === 'asked' ? undefined : setTimeout(() => {
      // Someone is on the link with the keyboard.
      if (!box.current!.contains(document.activeElement)) close();
    }, SEEN_MS);
    document.addEventListener('pointerdown', onTouch, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', onTouch, true);
    };
  }, [all, closed, isOpen]);
  return (
    <div className="credits" ref={box}>
      <IconButton icon="info" label="D’où vient la carte" aria-expanded={isOpen} onClick={() => creditsStore.set(isOpen ? all : 'asked')} />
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
