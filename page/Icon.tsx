/** Drawn here, in a 24 by 24 square: they work without network and follow the colour of the text. */
const PATHS = {
  back: 'M20 12H4.5M11 5.5 4.5 12l6.5 6.5',
  next: 'm9 5.5 6.5 6.5L9 18.5',
  close: 'M6 6l12 12M18 6 6 18',
  locate: 'M12 5.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13ZM12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M12 11.9v.2',
  // Not a bookmark: on the page of one opportunity, it would look like « keep this one ».
  notebook: 'M6.5 3.5H19v17H6.5ZM4 8h5M4 12h5M4 16h5M12.5 8.5h3.5M12.5 12h3.5',
  settings: 'M10 5.2 10.2 2.6h3.6L14 5.2l1.4.6 2-1.7 2.5 2.5-1.7 2 .6 1.4 2.6.2v3.6l-2.6.2-.6 1.4 1.7 2-2.5 2.5-2-1.7-1.4.6-.2 2.6h-3.6L10 18.8l-1.4-.6-2 1.7-2.5-2.5 1.7-2L5.2 14l-2.6-.2v-3.6l2.6-.2.6-1.4-1.7-2 2.5-2.5 2 1.7ZM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6Z',
  sources: 'M4.5 6c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3-3.4 3-7.5 3-7.5-1.3-7.5-3ZM4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3',
  people: 'M9 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7ZM2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M15.5 4.8a3.4 3.4 0 0 1 0 6.4M18 14.9c2.1.8 3.5 2.6 3.5 5.1',
  list: 'M9 6h11.5M9 12h11.5M9 18h11.5M4 6h.5M4 12h.5M4 18h.5',
  horizon: 'M2 16.5h20M6.5 16.5a5.5 5.5 0 0 1 11 0M12 7V4M5.3 9.8 3.4 7.9M18.7 9.8l1.9-1.9M6.5 20.5h11',
  relief: 'M2 19.5 9 6l4.5 8.5M11.5 19.5 16.5 10 22 19.5ZM2 19.5h9.5',
  map: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20',
} as const;

export type IconName = keyof typeof PATHS;

/** Always beside a text, or in something that has an `aria-label`. */
export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
