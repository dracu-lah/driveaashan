/** Every colour choice of the cast. The values themselves live in `palette.ts`. */
import type { ModelColour } from '../kit.ts';

export const CAST = {
  uniform: 'white',
  uniformLower: 'blue',
  satchel: 'red',
  khaki: 'dog',
  glove: 'white',
  hiVis: 'yellow',
  warn: 'red',
  warnStripe: 'white',
  indicator: 'yellow',
  steel: 'silver',
  dark: 'dark',
  water: 'shirtSky',
  wet: 'tyre',
  soil: 'soil',
  stone: 'concrete',
  leaf: 'leaf',
  leafDry: 'straw',
} satisfies Record<string, ModelColour>;
