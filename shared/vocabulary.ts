/** What an opportunity is. One per opportunity; the list shows them as switches. */
export const TYPES = {
  event: 'Événement',
  market: 'Marché',
  race: 'Course',
  walk: 'Rando',
  museum: 'Musée',
  sleep: 'Dormir',
  nature: 'Nature',
  service: 'Pratique',
} as const;

/** Finer interests, weighed on the radar. Add one when a source needs it; never rename one in use. */
export const TAGS = {
  festival: 'Festival',
  concert: 'Concert',
  electronic: 'Musique électronique',
  'light-art': 'Arts visuels et lumière',
  theatre: 'Spectacle',
  exhibition: 'Expo',
  film: 'Cinéma',
  community: 'Événement local',
  heritage: 'Patrimoine',
  workshop: 'Atelier',
  family: 'Famille',
  'food-drink': 'Manger et boire',
  'spectator-sport': 'Sport à regarder',
  'official-race': 'Course officielle',
  'social-run': 'Course sociale',
  trail: 'Trail',
  'short-walk': 'Petite balade',
  'day-walk': 'Rando à la journée',
  'multi-day-walk': 'Rando sur plusieurs jours',
  campsite: 'Camping',
  hut: 'Hutte',
  hostel: 'Auberge',
  'van-site': 'Aire pour van',
  beach: 'Plage',
  'hot-spring': 'Source chaude',
  'night-sky': 'Ciel étoilé',
  wildlife: 'Faune',
} as const;

export type OpportunityType = keyof typeof TYPES;
export type Tag = keyof typeof TAGS;
