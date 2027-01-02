import type { ComponentProps } from 'react';

/** Drawn here, in a 24 by 24 square: they work without network and follow the colour of the text. */
const PATHS = {
  back: 'M20 12H4.5M11 5.5 4.5 12l6.5 6.5',
  next: 'm9 5.5 6.5 6.5L9 18.5',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13ZM15.2 15.2 20.5 20.5',
  // A clock over the tilted map.
  time: 'M12 2.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11ZM12 5v3.2l2.2 1.3M6.3 14.5 2.5 21h19l-3.8-6.5M12 13.5v4',
  info: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 1 1 0-17ZM12 11v5.5M12 7.6v.2',
  locate: 'M12 5.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13ZM12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M12 11.9v.2',
  // Not a bookmark: on the page of one opportunity, it would look like « keep this one ».
  notebook: 'M6.5 3.5H19v17H6.5ZM4 8h5M4 12h5M4 16h5M12.5 8.5h3.5M12.5 12h3.5',
  settings: 'M10 5.2 10.2 2.6h3.6L14 5.2l1.4.6 2-1.7 2.5 2.5-1.7 2 .6 1.4 2.6.2v3.6l-2.6.2-.6 1.4 1.7 2-2.5 2.5-2-1.7-1.4.6-.2 2.6h-3.6L10 18.8l-1.4-.6-2 1.7-2.5-2.5 1.7-2L5.2 14l-2.6-.2v-3.6l2.6-.2.6-1.4-1.7-2 2.5-2.5 2 1.7ZM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6Z',
  sources: 'M4.5 6c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3-3.4 3-7.5 3-7.5-1.3-7.5-3ZM4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3',
  people: 'M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7ZM2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M15.5 4.8a3.4 3.4 0 0 1 0 6.4M18 14.9c2.1.8 3.5 2.6 3.5 5.1',
  list: 'M9 6h11.5M9 12h11.5M9 18h11.5M4 6h.5M4 12h.5M4 18h.5',
  horizon: 'M2 16.5h20M6.5 16.5a5.5 5.5 0 0 1 11 0M12 7V4M5.3 9.8 3.4 7.9M18.7 9.8l1.9-1.9M6.5 20.5h11',
  map: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20',
  star: 'm12 3.2 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z',
  check: 'm4.5 12.5 5 5L19.5 7',
  note: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19ZM13.5 7l3.5 3.5',
  navigate: 'M20.5 3.5 13 20.5l-2.3-7.2-7.2-2.3Z',
  compass: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18ZM15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3Z',
  external: 'M10 5H5v14h14v-5M13.5 4H20v6.5M20 4l-9.5 9.5',
  calendar: 'M4 5.5h16V20H4ZM4 10h16M8 3v4M16 3v4',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4v5h-5',
  recenter: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 11.9v.2',
  leave: 'M13 4H5v16h8M10 12h10.5M16.5 8l4 4-4 4',
  copy: 'M9 9h11v11H9ZM6 15H4V4h11v2',
  add: 'M12 5v14M5 12h14',
  key: 'M8 11.5a4 4 0 1 1 0 8a4 4 0 1 1 0-8ZM10.9 12.6 19.5 4M15.5 8l3 3',
  // A shield: who runs the site.
  admin: 'M12 3.2 19 5.8v5.4c0 4.4-2.9 7.9-7 9.6-4.1-1.7-7-5.2-7-9.6V5.8ZM8.8 11.8l2.3 2.3 4.2-4.4',
  ban: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 1 1 0-17ZM6 6l12 12',
  power: 'M12 3v8M7.5 6.2a7.5 7.5 0 1 0 9 0',
  try: 'M7 4.5 19 12 7 19.5Z',
  pause: 'M7 5h3v14H7ZM14 5h3v14h-3Z',
  import: 'M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 15v5h15v-5',
  export: 'M12 4v11.5M7.5 11l4.5 4.5 4.5-4.5M4.5 15v5h15v-5',
  trash: 'M4 6.5h16M9 6.5V4h6v2.5M6 6.5 7 20h10l1-13.5M10 10.5v5.5M14 10.5v5.5',
} as const;

export type IconName = keyof typeof PATHS;

/** Without a `label`: beside a text, or in something that has one. */
export function Icon({ name, label }: { name: IconName; label?: string }) {
  const meaning = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return <svg className={`icon icon-${name}`} viewBox="0 0 24 24" {...meaning}><path d={PATHS[name]} /></svg>;
}

interface ButtonProps extends Omit<ComponentProps<'button'>, 'children' | 'aria-label' | 'title'> {
  icon: IconName;
  /** What it does, for those who do not see it, and under a mouse. */
  label: string;
}

/** A button that is only an icon. For a sign that everybody knows: any other keeps its name in words, but for the time on the map, which has to stay discreet. */
export function IconButton({ icon, label, className = '', ...rest }: ButtonProps) {
  return <button className={`icon-button ${className}`} aria-label={label} title={label} {...rest}><Icon name={icon} /></button>;
}
