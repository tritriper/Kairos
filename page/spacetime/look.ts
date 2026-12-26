import type { OpportunityType } from '../../shared/vocabulary.ts';

export type Shape = 'circle' | 'diamond' | 'triangle' | 'square' | 'drop';

/** Colour and shape always go together, for those who see colours differently. The colours are in `spacetime.css`. */
export const LOOKS: Record<OpportunityType, { shape: Shape; color: Color }> = {
  event: { shape: 'circle', color: 'event' },
  market: { shape: 'drop', color: 'event' },
  race: { shape: 'diamond', color: 'race' },
  walk: { shape: 'triangle', color: 'walk' },
  nature: { shape: 'circle', color: 'walk' },
  museum: { shape: 'square', color: 'other' },
  sleep: { shape: 'drop', color: 'other' },
  service: { shape: 'circle', color: 'other' },
};

export type Color = 'event' | 'race' | 'walk' | 'other';

/** The outline of a shape around a centre, as an SVG path that a canvas reads too. */
export function outline(shape: Shape, x: number, y: number, r: number): string {
  const line = (...points: [number, number][]) => `M${points.map(([dx, dy]) => `${x + dx * r} ${y + dy * r}`).join('L')}Z`;
  switch (shape) {
    case 'circle': return `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
    case 'diamond': return line([0, -1.25], [1.25, 0], [0, 1.25], [-1.25, 0]);
    case 'triangle': return line([0, -1.15], [1.1, 0.8], [-1.1, 0.8]);
    case 'drop': return line([-1.1, -0.8], [1.1, -0.8], [0, 1.15]);
    case 'square': return line([-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]);
  }
}
