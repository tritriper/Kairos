import { toNzLocal } from '../../shared/nz-time.ts';
import { minuteOf } from './days.ts';

const DAY_MS = 86_400_000;
const J2000 = Date.UTC(2000, 0, 1, 12);
const OBLIQUITY = 23.439;
/** Height of the centre of the sun, in degrees, when its top edge touches the horizon. */
const HORIZON = -0.833;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

const known = new Map<string, { rise: number; set: number }>();

/** Sunrise and sunset in minutes since midnight, New Zealand time, within a few minutes (flat horizon). */
export function sunTimes(day: string, lat: number, lon: number): { rise: number; set: number } {
  // A quarter of a degree is one minute of sun: close enough, and hundreds of walks share the work.
  const [cellLat, cellLon] = [lat, lon].map((value) => Math.round(value * 4) / 4) as [number, number];
  const key = `${day} ${cellLat} ${cellLon}`;
  let times = known.get(key);
  if (!times) {
    times = compute(day, cellLat, cellLon);
    known.set(key, times);
  }
  return times;
}

/** « Approximate Solar Coordinates » of the US Naval Observatory. */
function compute(day: string, lat: number, lon: number) {
  // Midnight UTC is close to noon in New Zealand, on the same day.
  const midnight = Date.parse(day);
  const d = (midnight - J2000) / DAY_MS;
  const anomaly = rad(357.529 + 0.98560028 * d);
  const mean = 280.459 + 0.98564736 * d;
  const longitude = rad(mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly));
  const ascension = deg(Math.atan2(Math.cos(rad(OBLIQUITY)) * Math.sin(longitude), Math.cos(longitude)));
  const declination = Math.asin(Math.sin(rad(OBLIQUITY)) * Math.sin(longitude));
  const lead = ((((mean - ascension) % 360) + 540) % 360) - 180;
  const east = lon < 0 ? lon + 360 : lon;
  const noon = 720 - 4 * east - 4 * lead;
  const half =
    4 *
    deg(
      Math.acos(
        (Math.sin(rad(HORIZON)) - Math.sin(rad(lat)) * Math.sin(declination)) /
          (Math.cos(rad(lat)) * Math.cos(declination)),
      ),
    );
  const local = (minutes: number) => minuteOf(toNzLocal(midnight + minutes * 60_000));
  return { rise: local(noon - half), set: local(noon + half) };
}
