/** Geometry of the radar, in pixels. Axis 0 points up, the others follow clockwise. */
export interface Radar {
  /** Centre. */
  x: number;
  y: number;
  /** Distance of level 5 from the centre. */
  radius: number;
  axes: number;
}

/** Level 1 is not at the centre, where the axes would be too close to tell apart. */
const FIRST_LEVEL = 28;
/** A finger may land a little outside, or on the very centre, which belongs to no axis. */
export const REACH = 12;

const angle = (radar: Radar, axis: number) => (axis * 2 * Math.PI) / radar.axes - Math.PI / 2;
const distanceOf = (radar: Radar, level: number) => FIRST_LEVEL + ((level - 1) * (radar.radius - FIRST_LEVEL)) / 4;

/** Point on an axis, at a distance from the centre. */
export function pointAt(radar: Radar, axis: number, distance: number): [number, number] {
  const a = angle(radar, axis);
  return [radar.x + Math.cos(a) * distance, radar.y + Math.sin(a) * distance];
}

export const levelPoint = (radar: Radar, axis: number, level: number) => pointAt(radar, axis, distanceOf(radar, level));

/** The axis whose sector was touched, or null outside the radar. */
export function axisAt(radar: Radar, x: number, y: number): number | null {
  const [dx, dy] = [x - radar.x, y - radar.y];
  const reach = Math.hypot(dx, dy);
  if (reach < REACH || reach > radar.radius + REACH) return null;
  const turn = (Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI);
  return (Math.round(turn * radar.axes) + radar.axes) % radar.axes;
}

/** The level nearest to the finger along one axis, wherever the finger went. */
export function levelAt(radar: Radar, axis: number, x: number, y: number): number {
  const a = angle(radar, axis);
  const along = (x - radar.x) * Math.cos(a) + (y - radar.y) * Math.sin(a);
  const level = Math.round(1 + (4 * (along - FIRST_LEVEL)) / (radar.radius - FIRST_LEVEL));
  return Math.max(1, Math.min(5, level));
}
