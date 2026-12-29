import { useEffect } from 'react';
import { createStore } from '../store.ts';
import type { Point } from './select.ts';

/** `outside`: found, but not in New Zealand. */
export type Here = 'searching' | 'refused' | 'unavailable' | 'outside' | Point;

const FRESH_MS = 5 * 60_000;
const here = createStore<Here>('searching');
let askedAt = 0;

/** Position of the phone, asked again when the page comes back after a while. */
export function useHere(isNeeded: boolean): Here {
  useEffect(() => {
    if (!isNeeded) return;
    const ask = () => {
      if (document.visibilityState === 'visible' && Date.now() - askedAt > FRESH_MS) locate();
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
  }, [isNeeded]);
  return here.use();
}

/** Asks for the position now. */
export function locate(isPrecise = false): void {
  askedAt = Date.now();
  if (typeof here.get() === 'string') here.set('searching');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => here.set(isInNewZealand(coords) ? { lat: coords.latitude, lon: coords.longitude } : 'outside'),
    (error) => {
      if (error.code === error.PERMISSION_DENIED) here.set('refused');
      // Without network, only the satellites know: slower, so tried second.
      else if (!isPrecise) locate(true);
      // An older position is kept: better than nothing.
      else if (typeof here.get() === 'string') here.set('unavailable');
    },
    { enableHighAccuracy: isPrecise, timeout: isPrecise ? 40_000 : 8_000, maximumAge: FRESH_MS },
  );
}

const isInNewZealand = ({ latitude, longitude }: GeolocationCoordinates) =>
  latitude > -48 && latitude < -34 && (longitude > 166 || longitude < -175);
